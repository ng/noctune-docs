import { chromium } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

// Dental charts (early preview) social squares and flyer. Every product image
// is a part of the real UI, captured at twice the pixel density by the dental
// marketing-source tests (capture/dental-authenticated.spec.ts) and recorded
// with its hash under `dentalSocial` in marketing/source/manifest.json. The
// layout, type and copy around them are drawn here; the product pixels are not
// touched. Usage: node scripts/marketing/render-dental-social.mjs [OUT_DIR] [--pdf]
// --pdf also writes each flyer as a one-page PDF (not kept in the repository).

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const source = path.join(root, 'marketing/source')
const args = process.argv.slice(2)
const pdf = args.includes('--pdf')
const output = path.resolve(
  root,
  args.find((arg) => !arg.startsWith('--')) ?? 'marketing/exports/dental',
)
const manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'))
const social = manifest.dentalSocial
if (!social?.sha256)
  throw new Error('No dentalSocial sources recorded in marketing/source/manifest.json')

const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
const uri = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`

const shots = {}
const dims = {}
const texts = {}
for (const [name, expected] of Object.entries(social.sha256)) {
  const file = path.join(source, 'dental/social', name)
  const bytes = fs.readFileSync(file)
  if (hash(bytes) !== expected) {
    throw new Error(`Source changed: dental/social/${name}. Verify it and update its provenance.`)
  }
  const key = name.replace(/\.(png|txt)$/, '')
  if (name.endsWith('.txt')) {
    texts[key] = bytes.toString('utf8').trim()
    continue
  }
  shots[key] = uri(file, 'image/png')
  const meta = await sharp(bytes).metadata()
  dims[key] = { width: meta.width, height: meta.height }
}

/**
 * A part of a source, as a box that keeps its proportions: `crop` is
 * [x, y, width, height] as fractions of the source. `width` is the box's CSS
 * width; by default it fills its column. Sources are at twice the CSS size.
 */
function shot(name, { crop = [0, 0, 1, 1], width, height } = {}) {
  if (!shots[name]) throw new Error(`No dental social source: ${name}`)
  const [x, y, w, h] = crop
  const { width: pw, height: ph } = dims[name]
  const aspect = (pw * w) / (ph * h)
  const size = height
    ? `height:${height}px;width:${Math.round(height * aspect)}px`
    : width === 'native'
      ? `width:${Math.round((pw * w) / 2)}px;max-width:100%`
      : width
        ? `width:${width}px`
        : 'width:100%'
  width === 'native'
    ? `width:${Math.round((pw * w) / 2)}px;max-width:100%`
    : width
      ? `width:${width}px`
      : 'width:100%'
  return `<div class="card crop" style="${size};aspect-ratio:${aspect.toFixed(4)}"><img src="${shots[name]}" alt="" style="width:${(100 / w).toFixed(3)}%;left:${((-x / w) * 100).toFixed(3)}%;top:${((-y / h) * 100).toFixed(3)}%"></div>`
}

const logo = uri(path.join(source, 'logo-horizontal.png'), 'image/png')
const fontDir = path.join(root, 'marketing/fonts/roboto')
const fonts = [400, 500, 700, 900]
  .map(
    (weight) =>
      `@font-face{font-family:Roboto;font-weight:${weight};font-style:normal;src:url(${uri(
        path.join(fontDir, `roboto-latin-${weight}-normal.woff2`),
        'font/woff2',
      )}) format('woff2')}`,
  )
  .join('')

const TEAL = '#2a7f78'
const DARK = '#1a5c57'
const INK = '#2c3033'
const MUTED = '#5f6b72'

const base = `${fonts}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Roboto,sans-serif;color:${INK};-webkit-font-smoothing:antialiased}
.page{position:relative;overflow:hidden;background:linear-gradient(180deg,#dff0ed 0%,#f2f8f7 38%,#ffffff 72%)}
.logo{display:block;height:44px;width:auto;align-self:flex-start}
.chip{display:inline-flex;align-items:center;gap:10px;height:40px;padding:0 18px 0 14px;border-radius:20px;
  background:rgba(42,127,120,.12);border:1px solid rgba(42,127,120,.28);color:${DARK};
  font-weight:700;font-size:18px;letter-spacing:.02em}
.chip i{width:10px;height:10px;border-radius:50%;background:${TEAL};box-shadow:0 0 0 4px rgba(42,127,120,.18)}
.chip.new{background:${TEAL};border-color:${TEAL};color:#fff}
.chip.new i{background:#fff;box-shadow:0 0 0 4px rgba(255,255,255,.25)}
h1{font-weight:900;letter-spacing:-.025em;line-height:1.02}
.sub{color:${MUTED};line-height:1.38}
.card{background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(0,0,0,.08),0 18px 48px rgba(26,92,87,.12);overflow:hidden}
.crop{position:relative}
.crop img{position:absolute;display:block;max-width:none}
.cta{font-weight:700;color:${DARK}}
.fine{color:${MUTED}}
`

/** One square post, 1080 CSS pixels a side (2160 rendered) */
function square({ headline, sub, cards, chip, cta }) {
  return `<!doctype html><html><head><style>${base}
.page{width:1080px;height:1080px;padding:64px 64px 0;display:flex;flex-direction:column}
h1{font-size:68px;margin-top:20px}
.sub{font-size:26px;margin-top:16px;max-width:930px}
.stack{margin-top:34px;display:flex;flex-direction:column;align-items:center;gap:18px}
.foot{position:absolute;left:64px;right:64px;bottom:50px;display:flex;justify-content:space-between;align-items:baseline}
.foot .cta{font-size:30px}.foot .fine{font-size:17px}
</style></head><body><div class="page">
<img class="logo" src="${logo}" alt="">
<div style="margin-top:40px"><span class="chip ${chip === 'New' ? 'new' : ''}"><i></i>${chip}</span></div>
<h1>${headline}</h1>
<p class="sub">${sub}</p>
<div class="stack">${cards.join('')}</div>
<div class="foot"><span class="cta">${cta}</span><span class="fine">Sample patient and dictation, not a real record.</span></div>
</div></body></html>`
}

/** The flyer: 1200 CSS pixels wide (2400 rendered), as tall as its content */
function flyer({ chip, cta, ctaLine }) {
  return `<!doctype html><html><head><style>${base}
.page{width:1200px;padding:64px 72px 56px}
.top{display:flex;justify-content:space-between;align-items:center}
h1{font-size:84px;margin-top:28px}
.sub{font-size:28px;margin-top:22px;max-width:980px}
.grid{display:grid;grid-template-columns:640px 1fr;gap:40px;margin-top:48px;align-items:start}
.say{background:#fff;border:1px solid #d3e5e1;border-radius:16px;padding:26px 28px;
  box-shadow:0 1px 3px rgba(0,0,0,.08),0 18px 48px rgba(26,92,87,.12)}
.label{font-size:14px;font-weight:700;letter-spacing:.12em;color:${DARK};text-transform:uppercase}
.quote{font-size:21px;line-height:1.5;margin-top:10px;font-style:italic;color:${INK}}
.lands{margin-top:22px}
.lands .line{margin-top:12px;padding:10px 14px;background:#e6f2ef;border:1px solid #c6ddd8;border-radius:10px}
.lands .line .card{background:transparent;box-shadow:none;border-radius:0}
.lands .line img{mix-blend-mode:multiply}
.cap{font-size:18px;line-height:1.45;color:${MUTED};margin-top:12px}
.note{font-size:16px;color:${MUTED};margin-top:6px}
.points{margin-top:34px;display:flex;flex-direction:column;gap:26px}
.point b{display:block;font-size:24px;font-weight:700;line-height:1.25}
.point span{display:block;font-size:19px;line-height:1.45;color:${MUTED};margin-top:6px}
h2{font-size:40px;font-weight:900;letter-spacing:-.015em;margin-top:64px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:30px;align-items:start}
.wide{margin-top:26px}
.row p,.wide p{font-size:18px;line-height:1.45;color:${MUTED};margin-top:12px}
.band{margin-top:56px;background:${DARK};color:#fff;border-radius:16px;padding:34px 40px;display:flex;
  justify-content:space-between;align-items:center;gap:32px}
.band b{display:block;font-size:38px;font-weight:900}
.band span{display:block;font-size:20px;margin-top:6px;opacity:.9}
.pill{background:#fff;color:${DARK};font-weight:700;font-size:26px;border-radius:999px;padding:16px 34px;white-space:nowrap}
.fine{font-size:15px;margin-top:22px}
</style></head><body><div class="page">
<div class="top"><img class="logo" src="${logo}" alt=""><span class="chip ${chip === 'New' ? 'new' : ''}"><i></i>${chip}</span></div>
<h1>You say the teeth.<br>noctune charts them.</h1>
<p class="sub">Dictate the dental exam the way you already do. From the same recording as the SOAP note,
noctune drafts the chart: every tooth on its own line, in the abbreviations you'd write yourself.
Dogs and cats.</p>
<div class="grid">
  <div>${shot('dog-callouts')}
    <div style="margin-top:28px">${shot('dog-review-banner')}</div>
    <p class="cap">Anything unclear waits at the top of the chart, with the reason. Jump to any flagged tooth from the list.</p></div>
  <div>
    <div class="say">
      <div class="label">What was said about 108</div>
      <p class="quote">${texts['dog-quote-108']}</p>
      <div class="lands"><div class="label">What lands on the chart</div>
        <p class="note">Everything said about 108 during the exam, on one line.</p>
        <div class="line">${shot('dog-line-108', { crop: [0.03, 0.22, 0.94, 0.62] })}</div></div>
    </div>
    <div class="points">
      <div class="point"><b>One recording, both documents.</b><span>The dictation that writes the SOAP note also drafts the chart. No second pass.</span></div>
      <div class="point"><b>Triadan numbers and AVDC codes.</b><span>CI, GI, PD, TR2, T/FX/CCF, XSS. Point at any code to read it in words.</span></div>
      <div class="point"><b>Flagged, not guessed.</b><span>A tooth number it couldn't hear is marked for review. Play back that moment, then mark it Correct or Incorrect.</span></div>
      <div class="point"><b>You confirm it.</b><span>It stays a draft until you do. Then download it, or attach it to the discharge email.</span></div>
    </div>
  </div>
</div>
<h2>More than the picture.</h2>
<div class="row">
  <div>${shot('dog-tooth-editor', { crop: [0.018, 0.012, 0.982, 0.2] })}
    <p>Open a tooth beside the chart and hear the moment it was dictated.</p></div>
  <div>${shot('cat-located', { crop: [0, 0, 0.75, 1] })}
    <p>A finding on one part of a tooth gets a side view with the spot marked.</p></div>
</div>
<div class="wide">${shot('dog-tooth-notes')}
  <p>Longer findings become tooth notes under the chart. Nothing is cut off.</p></div>
<div class="band"><div><b>${cta}</b><span>${ctaLine}</span></div><div class="pill">noctune.ai</div></div>
<p class="fine">${chip === 'New' ? '' : 'Early preview. '}Sample patients and dictations read by synthetic voices, not real records. You're the doctor: noctune drafts the chart, you review and confirm it.</p>
</div></body></html>`
}

const squares = [
  {
    name: 'dog',
    headline: 'You say the teeth.<br>noctune charts them.',
    sub: 'The recording that writes your SOAP note also drafts the dental chart: every tooth on its own line.',
    cards: () => [shot('dog-callouts', { crop: [0, 0, 1, 0.5] })],
  },
  {
    name: 'cat',
    headline: 'Resorption,<br>staged and charted.',
    sub: 'Feline charts too: TR stages, extractions and crown amputations, in AVDC codes.',
    cards: () => [shot('cat-callouts', { height: 512 })],
  },
  {
    name: 'review',
    headline: 'Not sure?<br>It asks.',
    sub: "A tooth number it couldn't hear is flagged, not guessed. Play it back, then mark it Correct or Incorrect.",
    cards: () => [
      shot('dog-review-banner'),
      shot('dog-tooth-editor', { crop: [0.018, 0.012, 0.982, 0.104], width: 'native' }),
    ],
  },
]

const variants = [
  { key: 'preview', chip: 'In preview', cta: 'In preview · noctune.ai' },
  { key: 'try-now', chip: 'New', cta: 'Try it now · noctune.ai' },
]

fs.mkdirSync(output, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({
  deviceScaleFactor: 2,
  viewport: { width: 1080, height: 1080 },
})
const written = []

async function render(html, file, width, height) {
  await page.setViewportSize({ width, height: height ?? 1000 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  const target = path.join(output, file)
  await page.locator('.page').screenshot({ path: target, animations: 'disabled' })
  written.push({ file, sha256: hash(fs.readFileSync(target)) })
  if (pdf && file.includes('flyer')) {
    const box = await page.locator('.page').boundingBox()
    await page.pdf({
      path: target.replace(/\.png$/, '.pdf'),
      width: `${Math.ceil(box.width)}px`,
      height: `${Math.ceil(box.height) + 1}px`,
      printBackground: true,
      pageRanges: '1',
    })
  }
}

for (const variant of variants) {
  for (const post of squares) {
    const html = square({ ...post, cards: post.cards(), chip: variant.chip, cta: variant.cta })
    await render(html, `noctune-dental-social-${post.name}-${variant.key}.png`, 1080, 1080)
  }
  await render(
    flyer({
      chip: variant.chip === 'New' ? 'New' : 'In preview',
      cta: variant.key === 'preview' ? 'In preview now.' : 'Try it now.',
      ctaLine:
        'Pick the Dental Procedure template when you start the encounter. The chart comes with it.',
    }),
    `noctune-dental-flyer-${variant.key}.png`,
    1200,
  )
}
await browser.close()
fs.writeFileSync(
  path.join(output, 'manifest.json'),
  JSON.stringify(
    { version: 1, sources: social.sha256, coreCommit: social.coreCommit, exports: written },
    null,
    2,
  ) + '\n',
)
console.log(`Rendered ${written.length} dental marketing images: ${output}`)
