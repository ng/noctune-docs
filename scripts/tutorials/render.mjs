import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { withStagedOutput } from './staged-output.mjs'
import { validateStory } from './narrate.mjs'
import { sceneAppAudio, validateAppAudio } from './app-audio.mjs'

const run = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'pipe' })
const probe = (file) =>
  JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], {
      encoding: 'utf8',
    }),
  )
const escape = (text) =>
  String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export function sourcePath(root, relative) {
  if (!relative || path.isAbsolute(relative))
    throw Error('Media paths must be relative to their configured root')
  const resolved = path.resolve(root, relative)
  if (!resolved.startsWith(path.resolve(root) + path.sep))
    throw Error('Media path escapes source root')
  const real = fs.realpathSync(resolved)
  if (!real.startsWith(fs.realpathSync(root) + path.sep))
    throw Error('Media symlink escapes source root')
  return real
}
export function validateTimeline(story) {
  validateStory(story)
  // Optional polish: the address shown in the browser frame, a crossfade between
  // scenes (seconds, 0 or 0.2–0.6), and a cover frame time for social uploads.
  if (
    story.address !== undefined &&
    (typeof story.address !== 'string' || !/^[a-z0-9.-]{3,40}$/.test(story.address))
  )
    throw Error('Address must be a 3–40 character hostname')
  // Optional browser tab title; when set the frame grows a tab strip and shows
  // the extension icon in the toolbar, so the page reads as a site in a browser.
  if (
    story.tab !== undefined &&
    (typeof story.tab !== 'string' || !story.tab.trim() || story.tab.length > 40)
  )
    throw Error('Tab must contain 1–40 characters')
  // Optional `frame: "window"` for desktop-app footage that already carries its own
  // title bars: a plain window shadow instead of the browser chrome, sized to the
  // footage's aspect, and the scene label reads WINDOWS instead of WEB.
  if (story.frame !== undefined && story.frame !== 'window')
    throw Error('Frame must be "window" when set')
  // Optional `panes` with the window frame: one to three [x, y, width, height]
  // rectangles in source pixels, one per app window in the take. Each is cropped
  // out and set as its own rounded window with a gap between, so the desktop
  // behind the windows' corners and seams never shows.
  if (
    story.panes !== undefined &&
    (story.frame !== 'window' ||
      !Array.isArray(story.panes) ||
      !story.panes.length ||
      story.panes.length > 3 ||
      story.panes.some(
        (pane) =>
          !Array.isArray(pane) ||
          pane.length !== 4 ||
          pane.some((n) => !Number.isInteger(n) || n < 0) ||
          pane[2] < 16 ||
          pane[3] < 16,
      ))
  )
    throw Error('Panes need the window frame and one to three [x, y, width, height] rectangles')
  const validTransition = (value) =>
    value === undefined || value === 0 || (Number.isFinite(value) && value >= 0.2 && value <= 0.6)
  if (!validTransition(story.transition)) throw Error('Transition must be 0 or 0.2–0.6 seconds')
  let at = 0
  for (const scene of story.scenes) {
    if (
      !Number.isFinite(scene.duration) ||
      scene.duration <= 0 ||
      !Number.isFinite(scene.at) ||
      Math.abs(scene.at - at) > 0.001 ||
      !Number.isFinite(scene.speechSeconds) ||
      scene.speechSeconds <= 0 ||
      scene.speechSeconds > scene.duration
    )
      throw Error(`Invalid timing: ${scene.id}`)
    if (
      !Array.isArray(scene.headline) ||
      !scene.headline.length ||
      scene.headline.length > 3 ||
      scene.headline.some((line) => typeof line !== 'string' || line.length > 36)
    )
      throw Error(`Headline needs 1–3 short lines: ${scene.id}`)
    if (!validTransition(scene.transition) || (scene.transition && scene === story.scenes[0]))
      throw Error(`Invalid transition: ${scene.id}`)
    if (scene.brandCard !== undefined) {
      if (
        scene.source ||
        scene.instructionCard !== undefined ||
        !Array.isArray(scene.brandCard) ||
        scene.brandCard.length > 2 ||
        scene.brandCard.some((line) => typeof line !== 'string' || !line.trim() || line.length > 60)
      )
        throw Error(`Invalid brand card: ${scene.id}`)
    } else if (scene.instructionCard !== undefined) {
      if (
        scene.source ||
        !Array.isArray(scene.instructionCard) ||
        !scene.instructionCard.length ||
        scene.instructionCard.length > 4 ||
        scene.instructionCard.some(
          (line) => typeof line !== 'string' || !line.trim() || line.length > 50,
        )
      )
        throw Error(`Invalid instruction card: ${scene.id}`)
      if (
        scene.instructionStyle !== undefined &&
        !['checklist', 'sequence', 'evidence'].includes(scene.instructionStyle)
      )
        throw Error(`Invalid instruction style: ${scene.id}`)
      if (scene.instructionStyle === 'evidence' && scene.instructionCard.length > 3)
        throw Error(`Evidence card supports at most three rows: ${scene.id}`)
      if (
        scene.instructionTitle !== undefined &&
        (typeof scene.instructionTitle !== 'string' || scene.instructionTitle.length > 40)
      )
        throw Error(`Invalid instruction title: ${scene.id}`)
      if (
        scene.instructionLabels !== undefined &&
        (!Array.isArray(scene.instructionLabels) ||
          scene.instructionLabels.length !== scene.instructionCard.length ||
          scene.instructionLabels.some((label) => typeof label !== 'string' || label.length > 30))
      )
        throw Error(`Invalid instruction labels: ${scene.id}`)
    } else if (!scene.source) throw Error(`Missing media: ${scene.id}`)
    if (!scene.audio) throw Error(`Missing audio: ${scene.id}`)
    validateAppAudio(scene)
    at += scene.duration
  }
  if (!Number.isFinite(story.duration) || Math.abs(story.duration - at) > 0.001)
    throw Error('Timeline total does not match scenes')
  if (story.cover !== undefined && !(story.cover >= 0 && story.cover < story.duration))
    throw Error('Cover time must fall inside the video')
}
// Join rendered scenes. Without transitions the segments are copied end to end.
// A crossfade holds the outgoing scene's last frame for the fade, so every scene
// still starts on its narration and the total length is unchanged.
function joinSegments(segments, scenes, story, work, video) {
  const fades = scenes.map((scene, i) => (i ? (scene.transition ?? story.transition ?? 0) : 0))
  if (fades.every((fade) => !fade)) {
    const list = path.join(work, 'concat.txt')
    fs.writeFileSync(
      list,
      segments.map((file) => `file '${file.replaceAll("'", "'\\''")}'`).join('\n'),
    )
    run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', video])
    return
  }
  const filters = segments.map(
    (_, i) =>
      `[${i}:v]settb=AVTB,setpts=PTS-STARTPTS${fades[i + 1] ? `,tpad=stop_mode=clone:stop_duration=${fades[i + 1]}` : ''}[s${i}]`,
  )
  let joined = 's0',
    at = 0
  for (let i = 1; i < segments.length; i++) {
    at += scenes[i - 1].duration
    filters.push(
      fades[i]
        ? `[${joined}][s${i}]xfade=transition=fade:duration=${fades[i]}:offset=${at.toFixed(4)}[j${i}]`
        : `[${joined}][s${i}]concat=n=2:v=1:a=0[j${i}]`,
    )
    joined = `j${i}`
  }
  filters.push(
    `[${joined}]format=yuv420p[v]`,
    `${segments.map((_, i) => `[${i}:a]`).join('')}concat=n=${segments.length}:v=0:a=1[a]`,
  )
  run([
    ...segments.flatMap((file) => ['-i', file]),
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-r',
    '30',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ac',
    '2',
    '-ar',
    '48000',
    '-t',
    String(story.duration),
    '-movflags',
    '+faststart',
    video,
  ])
}
// A full-frame title card for the opening and closing lines: the logo, the
// scene headline, and up to two short lines, with a slow push-in. Drawn at twice
// the output size so the zoom stays smooth.
// The browser chrome around a web capture: back/forward, the address bar and, when
// the story names a tab, a tab strip above and the noctune extension icon at the
// right of the toolbar (where a click opens the side panel).
// The extension's own toolbar icon: the owl mark, as Chrome shows it.
let extensionIconData = null
function extensionIcon() {
  extensionIconData ??= fs
    .readFileSync(
      fileURLToPath(new URL('../../public/noctune-extension-icon.png', import.meta.url)),
    )
    .toString('base64')
  return extensionIconData
}

function windowFrame(box, radius = 6) {
  return `<defs><filter id="window-shadow" x="-15%" y="-15%" width="130%" height="145%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#153D38" flood-opacity="0.16"/></filter></defs>
          <rect x="${box.x - 1}" y="${box.y - 1}" width="${box.w + 2}" height="${box.h + 2}" rx="${radius}" fill="#FFFFFF" stroke="#CDD9D5" stroke-width="1" filter="url(#window-shadow)"/>`
}

const PANE_GAP = 28,
  PANE_RADIUS = 10
// Scales the panes together so the row fits the box, then centres the row.
// Sizes are even so the crops scale cleanly into yuv420p.
export function layoutPanes(panes, box) {
  const even = (n) => Math.max(2, Math.round(n / 2) * 2)
  const width = panes.reduce((sum, pane) => sum + pane[2], 0)
  const scale = Math.min(
    (box.w - PANE_GAP * (panes.length - 1)) / width,
    box.h / Math.max(...panes.map((pane) => pane[3])),
  )
  const sized = panes.map((pane) => ({
    crop: pane,
    w: even(pane[2] * scale),
    h: even(pane[3] * scale),
  }))
  const row = sized.reduce((sum, pane) => sum + pane.w, 0) + PANE_GAP * (panes.length - 1)
  let x = box.x + Math.round((box.w - row) / 2)
  return sized.map((pane) => {
    const placed = { ...pane, x, y: box.y + Math.round((box.h - pane.h) / 2) }
    x += pane.w + PANE_GAP
    return placed
  })
}

function browserFrame(box, story) {
  const tab = story.tab ? 42 : 0
  const top = box.y - 54 - tab
  const strip = story.tab
    ? `<path d="M${box.x + 14} ${box.y - 54}v-26a8 8 0 0 1 8 -8h${Math.min(300, story.tab.length * 10 + 56)}a8 8 0 0 1 8 8v26z" fill="#FFFFFF" stroke="#D8E2DE"/>
          <circle cx="${box.x + 38}" cy="${box.y - 71}" r="6" fill="#2A7F78"/>
          <text x="${box.x + 54}" y="${box.y - 65}" font-size="16" fill="#2C3033">${escape(story.tab)}</text>
          <path d="M${box.x} ${box.y - 54}h${box.w}" stroke="#D5DFDB"/>
          <path d="M${box.x + box.w - 94} ${box.y - 34}h6v-4a3 3 0 0 1 6 0v4h6v6h-4a3 3 0 0 0 0 6h4v6h-18z" fill="#8A9B96"/>
          <rect x="${box.x + box.w - 57}" y="${box.y - 45}" width="34" height="34" rx="7" fill="#FFFFFF" stroke="#132D2B" stroke-width="1"/>
          <image href="data:image/png;base64,${extensionIcon()}" x="${box.x + box.w - 54}" y="${box.y - 42}" width="28" height="28"/>`
    : ''
  return `<defs><filter id="browser-shadow" x="-15%" y="-15%" width="130%" height="145%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#153D38" flood-opacity="0.14"/></filter></defs>
          <rect x="${box.x - 2}" y="${top}" width="${box.w + 4}" height="${box.y + box.h + 2 - top}" rx="16" fill="#EEF2F1" stroke="#CDD9D5" stroke-width="2" filter="url(#browser-shadow)"/>
          ${strip}
          <path d="M${box.x + 27} ${box.y - 36}l-8 8 8 8m20-16 8 8-8 8" fill="none" stroke="#788983" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="${box.x + 240}" y="${box.y - 44}" width="${box.w - 480}" height="33" rx="8" fill="#FFFFFF" stroke="#D8E2DE"/>
          <text x="${box.x + box.w / 2}" y="${box.y - 21}" text-anchor="middle" font-size="18" fill="#52655D">${escape(story.address || 'app.noctune.ai')}</text>
          <path d="M${box.x} ${box.y - 1}h${box.w}" stroke="#D5DFDB"/>`
}

async function brandSegment(scene, story, logo, card, audio, segment) {
  const lines = scene.headline
    .map(
      (line, i) =>
        `<text x="1920" y="${1150 + i * 150}" text-anchor="middle" font-size="124" font-weight="700">${escape(line)}</text>`,
    )
    .join('')
  const below = 1150 + scene.headline.length * 150 + 30
  const notes = scene.brandCard
    .map(
      (line, i) =>
        `<text x="1920" y="${below + i * 76}" text-anchor="middle" font-size="54" fill="#4D6963">${escape(line)}</text>`,
    )
    .join('')
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="2160"><rect width="100%" height="100%" fill="#F3F8F2"/><ellipse cx="3360" cy="1300" rx="1380" ry="1760" fill="#CDE7DF"/><ellipse cx="300" cy="2300" rx="900" ry="620" fill="#E1EFE9"/><g font-family="Arial" fill="#132D2B"><image href="data:image/png;base64,${logo}" x="1468" y="560" width="904" height="240" preserveAspectRatio="xMidYMid meet"/><rect x="1872" y="900" width="96" height="8" rx="4" fill="#11736F"/>${lines}${notes}</g></svg>`,
    ),
  )
    .png()
    .toFile(card)
  const frames = Math.round(scene.duration * 30)
  run([
    '-loop',
    '1',
    '-framerate',
    '30',
    '-i',
    card,
    '-i',
    audio,
    '-filter_complex',
    // zoompan rounds its crop origin to whole input pixels each frame, which
    // shows as a shake on a slow zoom. Zooming an 8K upscale down to 4K and
    // then to 1080p keeps that rounding under a quarter of an output pixel.
    `[0:v]scale=7680:4320:flags=lanczos,zoompan=z='1+0.035*on/${frames}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=3840x2160:fps=30,scale=1920:1080:flags=lanczos,format=yuv420p[v];[1:a]apad,aresample=48000[a]`,
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-t',
    String(scene.duration),
    '-r',
    '30',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ac',
    '2',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    segment,
  ])
}
export async function render(timelineDir, output, roots) {
  const story = JSON.parse(fs.readFileSync(path.join(timelineDir, 'timeline.json')))
  validateTimeline(story)
  // Use the existing horizontal owl + wordmark asset; tint only this render copy.
  const logo = (
    await sharp(fileURLToPath(new URL('../../public/noctune-logo-horizontal.png', import.meta.url)))
      .linear([0, 0, 0], [19, 45, 43])
      .png()
      .toBuffer()
  ).toString('base64')
  const inputs = story.scenes.map((scene) => {
    const root = roots[scene.platform]
    if (!root) throw Error(`Missing ${scene.platform} media root`)
    const source = scene.instructionCard || scene.brandCard ? null : sourcePath(root, scene.source)
    const audio = sourcePath(timelineDir, scene.audio)
    const motion = /\.(mp4|mov)$/i.test(source)
    if (source && !motion && !/\.(png|webp|jpg|jpeg)$/i.test(source))
      throw Error('Unsupported visual format')
    const start = scene.start ?? 0
    if (!Number.isFinite(start) || start < 0) throw Error('Invalid source start')
    if (motion && Number(probe(source).format.duration) < start + scene.duration)
      throw Error(
        `Footage too short for narration: ${scene.id}. Supply a longer take or use an explicit still.`,
      )
    if (story.panes && source) {
      const video = probe(source).streams.find((stream) => stream.codec_type === 'video')
      if (story.panes.some(([x, y, w, h]) => !video || x + w > video.width || y + h > video.height))
        throw Error(`Pane outside the footage: ${scene.id}`)
    }
    const measuredAudio = Number(probe(audio).format.duration)
    if (!Number.isFinite(measuredAudio) || Math.abs(measuredAudio - scene.speechSeconds) > 0.1)
      throw Error(`Audio changed since narration: ${scene.id}`)
    // The product's own audio, from the file the page played, where the footage plays it
    let appAudio = null
    if (scene.appAudio) {
      if (!motion) throw Error(`App audio needs recorded footage: ${scene.id}`)
      const file = sourcePath(root, scene.appAudio.source)
      const pieces = sceneAppAudio(scene)
      const length = Number(probe(file).format.duration)
      if (pieces.some((piece) => piece.from + piece.length > length + 0.05))
        throw Error(`App audio runs past its file: ${scene.id}`)
      appAudio = { file, pieces, gain: scene.appAudio.gain ?? 1 }
    }
    return { scene, source, audio, motion, start, appAudio }
  })
  await withStagedOutput(output, async (stage) => {
    const work = path.join(stage, 'work'),
      qa = path.join(stage, 'qa')
    const previous = path.join(stage, 'manifest.json')
    if (fs.existsSync(previous)) {
      for (const scene of JSON.parse(fs.readFileSync(previous)).scenes || []) {
        if (/^[a-z0-9-]+$/.test(scene.id))
          fs.rmSync(path.join(qa, `${scene.id}.png`), { force: true })
      }
    }
    fs.mkdirSync(work, { recursive: true })
    fs.mkdirSync(qa, { recursive: true })
    const segments = []
    for (const [index, { scene, source, audio, motion, start, appAudio }] of inputs.entries()) {
      const phone = scene.platform === 'ios'
      const desktop = !phone && story.frame === 'window'
      const box = phone
        ? { x: 1280, y: 64, w: 380, h: 826 }
        : desktop
          ? { x: 640, y: 128, w: 1200, h: 776 }
          : { x: 610, y: 156, w: 1248, h: 702 }
      const panes =
        desktop && story.panes && !scene.instructionCard && !scene.brandCard
          ? layoutPanes(story.panes, { x: 620, y: 112, w: 1240, h: 800 })
          : null
      const left = 76,
        fontSize = phone ? 60 : 40
      const headline = scene.headline
        .map(
          (line, i) =>
            `<text x="${left}" y="${370 + i * (fontSize + 14)}" font-size="${fontSize}" font-weight="700">${escape(line)}</text>`,
        )
        .join('')
      // Scene progress runs centered along the bottom, between the captioned
      // export's caption box (ends at y 1009) and the footer line, so it never
      // passes behind the app window however many scenes there are.
      const barsLeft = 960 - (story.scenes.length * 55 - 13) / 2
      const bars = story.scenes
        .map(
          (_, i) =>
            `<rect x="${barsLeft + i * 55}" y="1020" width="42" height="4" rx="2" fill="${i <= index ? '#11736F' : '#D2E2DC'}"/>`,
        )
        .join('')
      const frame =
        scene.instructionCard || scene.brandCard
          ? ''
          : phone
            ? `<rect x="${box.x - 8}" y="${box.y - 8}" width="${box.w + 16}" height="${box.h + 16}" rx="42" fill="#153D38"/>`
            : panes
              ? panes.map((pane) => windowFrame(pane, PANE_RADIUS)).join('')
              : desktop
                ? windowFrame(box)
                : browserFrame(box, story)
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="100%" height="100%" fill="#F3F8F2"/><ellipse cx="1680" cy="650" rx="690" ry="880" fill="#CDE7DF"/><g font-family="Arial" fill="#132D2B"><image href="data:image/png;base64,${logo}" x="76" y="56" width="300" height="80" preserveAspectRatio="xMinYMid meet"/><text x="76" y="262" font-size="19" fill="#53716A">${String(index + 1).padStart(2, '0')} / ${phone ? 'iOS' : desktop ? 'WINDOWS' : 'WEB'} ${escape(story.kicker || 'WALKTHROUGH')}</text>${headline}<text x="76" y="786" font-size="20" font-weight="700" fill="#11736F">noctune.ai</text><text x="76" y="820" font-size="20" fill="#4D6963">${escape(story.tagline || 'Your first encounter, step by step.')}</text>${bars}${frame}<text x="960" y="1050" text-anchor="middle" font-size="19" fill="#4D6963">Fictional demo data · ${scene.instructionCard ? 'Instruction card' : motion ? 'Recorded app footage' : 'Static app capture'}${scene.disclosure ? ' · ' + escape(scene.disclosure) : ''}${scene.appAudio ? ' · ' + escape(scene.appAudio.label) : ''}</text></g></svg>`
      const card = path.join(work, `${index}-card.png`)
      const segment = path.join(work, `${index}.mp4`)
      if (scene.brandCard) {
        await brandSegment(scene, story, logo, card, audio, segment)
        run([
          '-ss',
          String(Math.min(1, scene.duration / 2)),
          '-i',
          segment,
          '-frames:v',
          '1',
          path.join(qa, `${scene.id}.png`),
        ])
        segments.push(segment)
        continue
      }
      await sharp(Buffer.from(svg)).png().toFile(card)
      let visualSource = source
      if (scene.instructionCard) {
        visualSource = path.join(work, `${index}-instructions.png`)
        const sequence = scene.instructionStyle === 'sequence'
        // Window stories float the rows on the backdrop, each a white tile with
        // the panes' shadow, instead of setting them on a white card.
        const floating = desktop
        const evidence = scene.instructionStyle === 'evidence'
        const gap = evidence || scene.instructionCard.length > 3 ? 120 : 144
        const lines = scene.instructionCard
          .map((line, i) => {
            const y = 174 + i * gap
            const label = scene.instructionLabels?.[i]
            const icon = sequence
              ? `<text x="108" y="${y + 63}" text-anchor="middle" font-size="28" font-weight="700" fill="#FFFFFF">${i + 1}</text>`
              : `<path d="M96 ${y + 55}l8 8 17-19" fill="none" stroke="#11736F" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
            const connector =
              sequence && i < scene.instructionCard.length - 1
                ? `<path d="M108 ${y + 90}v${gap - 92}m-6-6 6 6 6-6" fill="none" stroke="#78AAA0" stroke-width="2.5"/>`
                : ''
            return `<rect x="48" y="${y}" width="1152" height="112" rx="18" fill="${floating ? '#FFFFFF' : '#F1F7F4'}"${floating ? ' filter="url(#row-shadow)"' : ''}/>${connector}<circle cx="108" cy="${y + 55}" r="28" fill="${sequence ? '#11736F' : '#D8EDE5'}"/>${icon}${label ? `<text x="164" y="${y + 43}" font-size="30" font-weight="700">${escape(label)}</text>` : ''}<text x="164" y="${y + (label ? 80 : 65)}" font-size="30" fill="#4D6963">${escape(line)}</text>`
          })
          .join('')
        const evidenceFlow = evidence
          ? `<g font-size="22" font-weight="700" text-anchor="middle"><rect x="48" y="566" width="330" height="72" rx="16" fill="#FFF1C9"/><text x="213" y="610">Highlighted citation</text><path d="M394 602h64m-8-7 8 7-8 7" fill="none" stroke="#11736F" stroke-width="3"/><rect x="474" y="566" width="330" height="72" rx="16" fill="#D8EDE5"/><text x="639" y="610">Audio seeks</text><text x="850" y="611" font-size="30" fill="#11736F">+</text><rect x="900" y="566" width="300" height="72" rx="16" fill="#D8EDE5"/><text x="1050" y="610">Transcript jumps</text></g>`
          : ''
        await sharp(
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="1248" height="702">${floating ? '<defs><filter id="row-shadow" x="-5%" y="-30%" width="110%" height="180%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#153D38" flood-opacity="0.12"/></filter></defs>' : '<rect width="1248" height="702" rx="24" fill="#FFFFFF"/>'}<g font-family="Arial" fill="#132D2B"><rect x="48" y="46" width="36" height="4" rx="2" fill="#11736F"/><text x="98" y="54" font-size="18" letter-spacing="2" fill="#53716A">${sequence ? 'STEP BY STEP' : 'WORKFLOW CHECKLIST'}</text><text x="48" y="121" font-size="44" font-weight="700">${escape(scene.instructionTitle || 'Keep these steps in mind')}</text>${lines}${evidenceFlow}</g></svg>`,
          ),
        )
          .png()
          .toFile(visualSource)
      }
      // Clip the capture to the inner screen; a rounded bezel alone leaves
      // rectangular video corners protruding over it.
      const roundedScreen = phone && !scene.instructionCard
      const mask = path.join(work, `${index}-screen-mask.png`)
      if (roundedScreen)
        await sharp(
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}"><rect width="100%" height="100%" fill="black"/><rect width="100%" height="100%" rx="34" fill="white"/></svg>`,
          ),
        )
          .removeAlpha()
          .png()
          .toFile(mask)
      const clipping = roundedScreen ? '[screen][3:v]alphamerge[rounded];' : ''
      const overlaySource = roundedScreen ? 'rounded' : 'screen'
      // Window panes: crop each window, scale it, round its corners with its own
      // mask (inputs 3 and on), and lay the panes over the card one by one.
      const paneMasks = []
      for (const [i, pane] of (panes ?? []).entries()) {
        const file = path.join(work, `${index}-pane-${i}-mask.png`)
        await sharp(
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${pane.w}" height="${pane.h}"><rect width="100%" height="100%" fill="black"/><rect width="100%" height="100%" rx="${PANE_RADIUS}" fill="white"/></svg>`,
          ),
        )
          .removeAlpha()
          .png()
          .toFile(file)
        paneMasks.push(file)
      }
      const composite = panes
        ? `[1:v]setpts=PTS-STARTPTS,split=${panes.length}${panes.map((_, i) => `[s${i}]`).join('')};` +
          panes
            .map(
              ({ crop: [x, y, w, h], ...pane }, i) =>
                `[s${i}]crop=${w}:${h}:${x}:${y},scale=${pane.w}:${pane.h}:flags=lanczos,setsar=1[c${i}];[c${i}][${3 + i}:v]alphamerge[p${i}];`,
            )
            .join('') +
          panes
            .map(
              (pane, i) =>
                `[${i ? `o${i - 1}` : '0:v'}][p${i}]overlay=${pane.x}:${pane.y}:shortest=1${i === panes.length - 1 ? ',format=yuv420p[v]' : `[o${i}]`}`,
            )
            .join(';')
        : `[1:v]setpts=PTS-STARTPTS,scale=${box.w}:${box.h}:force_original_aspect_ratio=decrease,pad=${box.w}:${box.h}:(ow-iw)/2:(oh-ih)/2:color=${desktop && scene.instructionCard ? '0xF3F8F200' : '0xF3F8F2'},setsar=1[screen];${clipping}[0:v][${overlaySource}]overlay=${box.x}:${box.y}:shortest=1,format=yuv420p[v]`
      const visual = motion
        ? ['-ss', String(start), '-i', visualSource]
        : ['-loop', '1', '-framerate', '30', '-i', visualSource]
      // App audio pieces follow the masks as inputs; each is cut from the file,
      // delayed to its scene time, and mixed with the narration at full level.
      const firstAppInput = 3 + (roundedScreen ? 1 : 0) + paneMasks.length
      const appInputs = (appAudio?.pieces ?? []).flatMap((piece) => [
        '-ss',
        String(piece.from),
        '-t',
        String(piece.length),
        '-i',
        appAudio.file,
      ])
      const appFilters = (appAudio?.pieces ?? [])
        .map(
          (piece, i) =>
            `;[${firstAppInput + i}:a]aresample=48000,aformat=channel_layouts=mono,volume=${appAudio.gain},adelay=${Math.round(piece.at * 1000)}:all=1[app${i}]`,
        )
        .join('')
      const audioFilter = appAudio
        ? `[2:a]aresample=48000,aformat=channel_layouts=mono,apad[narration]${appFilters};[narration]${appAudio.pieces.map((_, i) => `[app${i}]`).join('')}amix=inputs=${appAudio.pieces.length + 1}:duration=first:normalize=0[a]`
        : '[2:a]apad,aresample=48000[a]'
      run([
        '-loop',
        '1',
        '-framerate',
        '30',
        '-i',
        card,
        ...visual,
        '-i',
        audio,
        ...(roundedScreen ? ['-loop', '1', '-framerate', '30', '-i', mask] : []),
        ...paneMasks.flatMap((file) => ['-loop', '1', '-framerate', '30', '-i', file]),
        ...appInputs,
        '-filter_complex',
        `${composite};${audioFilter}`,
        '-map',
        '[v]',
        '-map',
        '[a]',
        '-t',
        String(scene.duration),
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '20',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ac',
        '2',
        '-ar',
        '48000',
        '-movflags',
        '+faststart',
        segment,
      ])
      run([
        '-ss',
        String(Math.min(1, scene.duration / 2)),
        '-i',
        segment,
        '-frames:v',
        '1',
        path.join(qa, `${scene.id}.png`),
      ])
      segments.push(segment)
    }
    const video = path.join(stage, 'walkthrough-landscape.mp4')
    joinSegments(
      segments,
      inputs.map(({ scene }) => scene),
      story,
      work,
      video,
    )
    run(['-xerror', '-i', video, '-f', 'null', '-'])
    const metadata = probe(video),
      v = metadata.streams.find((s) => s.codec_type === 'video'),
      a = metadata.streams.find((s) => s.codec_type === 'audio')
    if (
      v?.width !== 1920 ||
      v?.height !== 1080 ||
      v?.codec_name !== 'h264' ||
      a?.codec_name !== 'aac' ||
      Math.abs(Number(metadata.format.duration) - story.duration) > 0.25
    )
      throw Error('Video failed delivery checks')
    fs.copyFileSync(path.join(timelineDir, 'narration.srt'), path.join(stage, 'walkthrough.srt'))
    fs.writeFileSync(
      path.join(stage, 'manifest.json'),
      JSON.stringify(
        {
          title: story.title,
          duration: Number(metadata.format.duration),
          width: 1920,
          height: 1080,
          speech: story.speech,
          scenes: inputs.map(({ scene, audio }) => ({
            id: scene.id,
            audioSha256: createHash('sha256').update(fs.readFileSync(audio)).digest('hex'),
            narration: scene.narration,
            at: scene.at,
            duration: scene.duration,
          })),
          // Kept beside `scenes`, which the caption pass compares field for field
          ...(inputs.some((input) => input.appAudio)
            ? {
                appAudio: inputs
                  .filter((input) => input.appAudio)
                  .map(({ scene, appAudio }) => ({
                    scene: scene.id,
                    label: scene.appAudio.label,
                    sha256: createHash('sha256')
                      .update(fs.readFileSync(appAudio.file))
                      .digest('hex'),
                    pieces: appAudio.pieces,
                  })),
              }
            : {}),
          ...(story.cover !== undefined ? { cover: story.cover } : {}),
          fullDecodePassed: true,
          visualReviewPassed: false,
          published: false,
        },
        null,
        2,
      ) + '\n',
    )
    const tiles = await Promise.all(
      story.scenes.map(async (s, i) => ({
        input: await sharp(path.join(qa, `${s.id}.png`))
          .resize(640, 360)
          .toBuffer(),
        left: (i % 2) * 640,
        top: Math.floor(i / 2) * 360,
      })),
    )
    await sharp({
      create: {
        width: 1280,
        height: Math.ceil(tiles.length / 2) * 360,
        channels: 3,
        background: '#F3F8F2',
      },
    })
      .composite(tiles)
      .png()
      .toFile(path.join(qa, 'contact-sheet.png'))
    fs.rmSync(work, { recursive: true, force: true })
  })
}
async function main() {
  const [timelineDir, output, webRoot, iosRoot] = process.argv.slice(2)
  if (!timelineDir || !output || !webRoot)
    throw Error(
      'Usage: node scripts/tutorials/render.mjs NARRATION OUTPUT WEB_MEDIA_ROOT [IOS_MEDIA_ROOT]',
    )
  await render(path.resolve(timelineDir), path.resolve(output), {
    web: path.resolve(webRoot),
    ...(iosRoot ? { ios: path.resolve(iosRoot) } : {}),
  })
  console.log(`Video ready: ${path.resolve(output)}`)
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
