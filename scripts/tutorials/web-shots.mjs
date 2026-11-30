// Web tutorial shots. Each shot opens `path`, waits for `ready`, takes the
// ready-state reference, then performs `act`. `reset` runs against the approved
// capture database before the shot and `restore` after it; `setup` installs page
// fixtures before loading.
import { setTimeout as wait } from 'node:timers/promises'
import { expect } from '@playwright/test'
import { installUploadFixture } from './web-upload-fixture.mjs'
import {
  DENTAL,
  dentalAudioKey,
  dentalRecordingPath,
  serveDentalRecordings,
  usePersonalWorkspace,
} from '../../capture/support/dental-samples.mjs'

export const MOCHI = 'd0c50000-0000-4000-8000-000000000201'
// Mochi's seeded note, and the reserved tutorial version the runner copies from
// it. The tutorial ID must stay outside the seeder's notes: Core's seeder uses
// …309 for Theo's second version.
export const MOCHI_NOTE = 'd0c50000-0000-4000-8000-000000000301'
export const TUTORIAL_NOTE = 'd0c50000-0000-4000-8000-000000000390'
const MOCHI_REPLY = 'd0c50000-0000-4000-8000-000000000501'
const encounter = (id = MOCHI) => `/encounters/${id}`

export async function openDrawer(page) {
  await page.getByRole('button', { name: 'New Encounter', exact: true }).click()
  const patient = page.getByPlaceholder('Search or type a new name...')
  await expect(patient).toBeVisible()
  await patient.click()
  await page.getByRole('option', { name: /Mochi/ }).click()
  await expect(patient).toHaveValue('Mochi')
  // The fictional practice has its own default templates; the tutorials use the
  // general ones noctune includes, so choose them the way a clinician would.
  const templates = page.getByPlaceholder('Select a template')
  for (const [index, name] of [
    [0, 'General SOAP Note'],
    [1, 'General Discharge'],
  ]) {
    const field = templates.nth(index)
    await expect(field).not.toHaveValue('')
    if ((await field.inputValue()) === name) continue
    await field.click()
    await wait(600)
    await page.getByRole('option', { name, exact: true }).click()
    await expect(field).toHaveValue(name)
    await wait(400)
  }
}

async function noteReady(page) {
  await expect(page.getByRole('heading', { name: 'Subjective', exact: true })).toBeVisible({
    timeout: 60000,
  })
  await expect(page.getByText('Accepted', { exact: true })).toHaveCount(0)
  await playerShowsLength(page, MOCHI_LENGTH)
}

// The player signs and loads audio only when it is played or sought
// (`<audio preload="none">` until then), so the element has no duration on
// load. Wait for the length the player shows from the encounter's data; its
// controls row reads the elapsed time then the length, unspaced ("0:004:44").
const MOCHI_LENGTH = /4:44$/
const NON_ZERO_LENGTH = /(?:[1-9]\d*:\d\d|0:(?!00)\d\d)$/

async function playerShowsLength(page, length) {
  const rewind = page.getByRole('button', { name: 'Rewind 10 seconds' })
  await expect(rewind).toBeEnabled({ timeout: 60000 })
  await expect(rewind.locator('xpath=..')).toContainText(length)
}

const uploadDisclosure = 'Demo upload · cloud services simulated'

// Restore the reserved tutorial note and reopen the encounter before a shot
// that edits or completes it, so every take starts from the same draft. Saving
// a section locks it and bumps the revision, so restore those with the text.
export async function resetNote(db) {
  const rows =
    await db`update soap_notes n set rendered_markdown = original.rendered_markdown, discharge_markdown = original.discharge_markdown, edit_metadata = null, section_state = original.section_state, pending_suggestions = original.pending_suggestions, revision = original.revision, is_accepted = original.is_accepted, accepted_at = original.accepted_at, updated_at = original.updated_at from soap_notes original where n.id = ${TUTORIAL_NOTE} and n.transcription_id = ${MOCHI} and original.id = ${MOCHI_NOTE} returning n.id`
  await db`update transcriptions set finished_at = null, finished_by = null, finish_method = null where id = ${MOCHI}`
  return rows.length === 1
}

// Remove templates the reserved capture user created in earlier takes (copies,
// imports, duplicates). Reserved fixture templates keep their d0c5 IDs.
async function resetTemplates(db) {
  await db`delete from soap_templates where id::text not like 'd0c50000-%' and type = 'user' and user_id = (select user_id from soap_templates where id = 'd0c50000-0000-4000-8000-000000000701')`
}

const emailTemplate = (n) => `d0c50000-0000-4000-8000-00000000080${n}`
const postOpBody =
  'Hello,\n\nHow is {{patient.name}} doing today? Please reply with an update on comfort, appetite, and the incision. Contact us promptly for redness, discharge, or worsening pain.'
// The guidance the email-edit shot types and saves; email-insert starts from it.
const postOpAddition = 'Offer soft meals for three days. Questions? Call us at '
const postOpEdited = `${postOpBody}\n\n${postOpAddition}{{practice.phone}}.`

// Restore the seeded email templates with Core PR #837's registered merge
// fields (the seed's greetings use an unregistered `{{client.first_name}}`),
// optionally starting the post-op template from the saved edit.
async function resetEmailTemplates(db, postOp = postOpBody) {
  for (const [id, subject, body] of [
    [
      emailTemplate(1),
      'Welcome to Northstar — care information for {{patient.name}}',
      'Hello,\n\nWelcome to Northstar Veterinary Clinic. We’re glad to care for {{patient.name}}. Reply here whenever you have a follow-up question.\n\n— Dr. Avery Morgan',
    ],
    [
      emailTemplate(2),
      '{{patient.name}} is due for a recheck',
      'Hello,\n\nThis is a reminder to schedule {{patient.name}}’s recommended recheck. Call us or reply to this message if you need help finding a time.',
    ],
    [emailTemplate(3), 'How is {{patient.name}} recovering?', postOp],
    [
      emailTemplate(4),
      'Requested records for {{patient.name}}',
      'Hello,\n\nThe requested records for {{patient.name}} are ready. Let us know if another hospital needs them sent directly.',
    ],
  ])
    // The seed stamps modified_at with the capture date; a saved take leaves today's
    await db`update email_templates set subject = ${subject}, body = ${body}, modified_at = ${SEEDED_AT} where id = ${id}`
}

/** Core's docs capture seeder's default capture time (`DOCS_CAPTURE_NOW`) */
const SEEDED_AT = '2026-07-15T17:00:00.000Z'

// Fictional practice material a clinic might already have: SOAP headings,
// client discharge wording, and reusable home-care education in one paste.
const importSample = `Dental recheck visit

Subjective: Owner's report of eating, chewing, drooling, and any pawing at the mouth since the cleaning.
Objective: Weight, gum color, extraction sites, remaining tartar, and pain on oral exam.
Assessment: Healing of extraction sites and overall oral comfort.
Plan: Pain relief, diet, and when to schedule the next dental check.

Going home today
Thank you for bringing {{patient.name}} in. Offer soft food for the next three days and keep chew toys away until the gums have healed.
Call us if you see bleeding, swelling, refusal to eat, or pawing at the mouth.

Brushing at home
Brush a little each day with a pet toothpaste. Start with the front teeth, keep sessions short, and reward calm behavior.`

// The development import analyzer runs on Bedrock, which needs an AWS login
// the capture machine may not have. This fixture returns the split the product
// proposes for \`importSample\` (SOAP draft + discharge proposal with its
// client-education block). It never creates templates; the shot is labelled.
async function installImportFixture(page) {
  const [soap, discharge] = importSample.split('\n\nGoing home today\n')
  const dischargeContent = `Going home today\n${discharge}`
  const education = dischargeContent.slice(dischargeContent.indexOf('Brushing at home'))
  await page.route('**/api/v1/soap-templates/import/analyze', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const body = route.request().postDataJSON()
    if (body.content !== importSample) throw Error('Unexpected tutorial import content')
    await wait(2500)
    await route.fulfill({
      json: {
        ok: true,
        data: {
          analysisReceipt: 'tutorial-fixture',
          sourceHash: 'tutorial-fixture',
          classification: 'combined',
          confidence: 0.92,
          artifacts: [
            {
              draftId: 'd0c50000-0000-4000-8000-000000000951',
              kind: 'soap',
              name: 'Dental recheck',
              content: soap,
              sourceBlockIds: ['b1'],
              confidence: 0.94,
              rationale: null,
              warnings: [],
            },
            {
              draftId: 'd0c50000-0000-4000-8000-000000000952',
              kind: 'discharge',
              name: 'Dental recheck — going home',
              content: dischargeContent,
              sourceBlockIds: ['b2', 'b3'],
              confidence: 0.9,
              rationale: 'Client-facing home care instructions belong in a discharge template.',
              warnings: [],
            },
          ],
          literatureCandidates: [
            {
              id: 'b3',
              title: 'Brushing at home',
              content: education,
              sourceBlockIds: ['b3'],
              disposition: 'kept_in_discharge',
              warnings: [],
            },
          ],
          unassignedBlocks: [],
          model: { provider: 'fixture', model: 'tutorial', promptVersion: 'fixture' },
        },
      },
    })
  })
}

// Relay (Nest) belongs to the practice wallet in production. The shared seed
// grants it only to the personal wallet, so grant the reserved practice
// fixture the same way the native harness does (stage-draft.mjs, ID …414).
async function grantPracticeRelay(db) {
  await db`insert into entitlements (id, billing_account_id, feature, source, granted_at) select 'd0c50000-0000-4000-8000-000000000414', id, 'relay', 'admin', now() from billing_accounts where practice_id = 'd0c50000-0000-4000-8000-000000000601' on conflict (id) do nothing`
}

// Open the from-route picker and pause on each route so viewers can read it.
async function tourRoutes(page, scope, finalRoute) {
  await scope.getByTestId('from-route-change').click()
  await expect(page.getByTestId('from-route-options')).toBeVisible()
  for (const route of ['nest', 'noreply', 'vet']) {
    await page.getByTestId(`from-route-option-${route}`).hover()
    await wait(2200)
  }
  await page.getByTestId(`from-route-option-${finalRoute}`).getByRole('radio').check()
  await wait(2500)
}

// Full search uses a vector index the disposable capture database lacks. Serve
// the same fixture-backed results as the docs screenshot capture
// (capture/authenticated.spec.ts), for Mochi's two earlier visits.
async function installSearchFixture(page) {
  await page.route('**/api/v1/search?*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    await route.fulfill({
      json: {
        ok: true,
        data: {
          patients: [],
          encounters: [
            {
              id: 'd0c50000-0000-4000-8000-000000000204',
              patientId: 'd0c50000-0000-4000-8000-000000000101',
              patientName: 'Mochi',
              createdAt: '2026-05-14T17:00:00.000Z',
              encounterDate: '2026-05-14T17:00:00.000Z',
              status: 'completed',
              snippet:
                'Annual wellness visit. Jamie reports Mochi is active with a stable appetite on the same dry diet.',
              summary: 'Annual wellness examination with stable weight and mild dental tartar.',
              score: 0.91,
            },
            {
              id: 'd0c50000-0000-4000-8000-000000000205',
              patientId: 'd0c50000-0000-4000-8000-000000000101',
              patientName: 'Mochi',
              createdAt: '2026-03-11T17:00:00.000Z',
              encounterDate: '2026-03-11T17:00:00.000Z',
              status: 'completed',
              snippet:
                'Healthy young adult cat, overdue for vaccine boosters, with an incomplete preventive-care history.',
              summary: 'Healthy new-patient examination with preventive care established.',
              score: 0.86,
            },
          ],
        },
      },
    })
  })
}

// The inbox-address tip appears shortly after Messages loads; dismiss it
// before the ready reference so it never shows in a take.
async function dismissInboxTip(page) {
  await expect(page.getByTestId('conversation-subject')).toBeVisible({ timeout: 60000 })
  const tip = page.getByRole('button', { name: 'Got it', exact: true })
  await tip.waitFor({ timeout: 8000 }).catch(() => {})
  if (await tip.isVisible()) await tip.click()
  await expect(tip).toBeHidden()
}

// Restore the reserved Mochi and Jasper threads to their seeded state: unread,
// unassigned, and in the live inbox. Messages shots read, assign, and archive them.
async function resetInbox(db) {
  await db`update encounter_messages set read_at = null where id in ('d0c50000-0000-4000-8000-000000000501', 'd0c50000-0000-4000-8000-000000000502')`
  await db`update encounter_messages set archived_at = null, assigned_to_user_id = null, assigned_at = null where id in ('d0c50000-0000-4000-8000-000000000501', 'd0c50000-0000-4000-8000-000000000502')`
}

// Hover before clicking so viewers see where the pointer is going.
async function point(locator, ms = 400) {
  await locator.hover()
  await wait(ms)
  await locator.click()
}

// Type a replacement over \`find\` in the markdown editor, as a person would.
async function replaceInEditor(page, find, replacement) {
  const editor = page.locator('#soap-note-markdown-editor')
  await expect(editor).toBeVisible()
  const at = (await editor.inputValue()).indexOf(find)
  if (at < 0) throw Error(`Expected fixture wording: ${find}`)
  await editor.evaluate(
    (element, [start, end]) => {
      element.focus()
      element.setSelectionRange(start, end)
    },
    [at, at + find.length],
  )
  await wait(900)
  await page.keyboard.type(replacement, { delay: 90 })
}

// The reserved user has no stored template defaults and has never answered the
// welcome prompt. The setup wizard saves both, so restore them before each take;
// other episodes' drawers keep resolving the system defaults.
async function resetFirstRun(db) {
  await db`update users set default_soap_template_id = null, default_discharge_template_id = null, onboarding_prompt_answered_at = null where id = (select user_id from soap_templates where id = 'd0c50000-0000-4000-8000-000000000701')`
}

// The runner serves dismissed onboarding state, so reopen the real first-visit
// prompt with Core's `?onboarding=1` support override, then walk the /setup
// wizard to `step` (0 note template, 1 discharge template, 2 hand-off).
async function openSetup(page, step) {
  await page.goto('/dashboard?onboarding=1', { waitUntil: 'domcontentloaded' })
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
  await expect(page.getByRole('dialog', { name: 'Set up noctune?' })).toBeVisible({
    timeout: 60000,
  })
  if (step === undefined) return
  await page.getByRole('button', { name: 'Set up now', exact: true }).click()
  const headings = [
    'How should your notes come out?',
    'What should the client get afterwards?',
    'Record your next visit.',
  ]
  await expect(page.getByRole('heading', { name: headings[0] })).toBeVisible({ timeout: 60000 })
  for (let at = 1; at <= step; at++) {
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(page.getByRole('heading', { name: headings[at] })).toBeVisible()
  }
}

// Hover each wizard card in turn so viewers can read the choices.
async function tourCards(page, names) {
  for (const name of names) {
    await page.getByRole('button', { name: new RegExp(`^${name}`) }).hover()
    await wait(1400)
  }
}

const MOCHI_PATIENT = 'd0c50000-0000-4000-8000-000000000101'
const THEO = 'd0c50000-0000-4000-8000-000000000106'

// Theo is the reserved patient with no visits. The archive shot removes him
// through the UI, then puts the row back exactly as it was.
async function restoreTheo(db, modifiedAt) {
  if (modifiedAt)
    await db`update patients set archived = false, archived_at = null, modified_at = ${modifiedAt} where id = ${THEO}`
  else await db`update patients set archived = false, archived_at = null where id = ${THEO}`
}

// Section locks (episode 12) work on the reserved tutorial note's section cards.
const card = (page, key) => page.getByTestId(`section-card-${key}`)
const lockedByAvery = /Locked · edited by Dr\. Avery Morgan/

async function sectionCardsReady(page) {
  await noteReady(page)
  for (const key of ['subjective', 'objective', 'assessment', 'plan'])
    await expect(card(page, key)).toBeVisible({ timeout: 60000 })
  await expect(page.getByTestId('section-lock-objective')).toBeEnabled()
}

// Episode 3's transcript-backed correction, made on the Objective card alone:
// at 1:09 the owner says the weight is "up just a touch from Tuesday".
async function correctWeight(page, { paced = true } = {}) {
  const pause = (ms) => (paced ? wait(ms) : null)
  await point(page.getByTestId('section-edit-objective'))
  const input = page.getByTestId('section-input-objective')
  await expect(input).toBeVisible()
  const at = (await input.inputValue()).indexOf('stable')
  if (at < 0) throw Error('Expected fixture weight wording')
  await input.evaluate(
    (element, [start, end]) => {
      element.focus()
      element.setSelectionRange(start, end)
    },
    [at, at + 'stable'.length],
  )
  await pause(900)
  await page.keyboard.type('up slightly', { delay: paced ? 90 : 0 })
  await pause(1000)
  await point(page.getByTestId('section-save-objective'))
  await expect(input).toBeHidden()
  await expect(card(page, 'objective')).toContainText(lockedByAvery)
  await expect(card(page, 'objective')).toContainText(/up slightly from the previous visit/)
}

const planInstruction = 'Make it a short list'
const planRewrite = [
  '- Continue the current diet without changes.',
  '- Monitor appetite and energy at home over the next week.',
  '- Recheck promptly if Mochi skips more than one full day of meals or develops vomiting, lethargy, or hiding.',
  '- Bloodwork deferred given her age and recovery.',
  '- Assess the dental tartar at the next wellness visit.',
].join('\n')

// The capture server's deterministic model (E2E_FAKES) answers every section
// rewrite with another fixture's vomiting plan. Let the real route check access
// and the lock, then replace only the model's text with the fixture plan split
// into a list, wording unchanged. Applying it uses the real save. Labelled.
async function installPlanRewriteFixture(page) {
  await page.route(`**/soap-notes/${TUTORIAL_NOTE}/sections/plan/regenerate`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    if (route.request().postDataJSON()?.instructions !== planInstruction)
      throw Error('Unexpected rewrite instruction')
    const response = await route.fetch()
    const result = await response.json()
    if (!response.ok() || result.data?.key !== 'plan')
      throw Error('The section regenerate route refused the request')
    await route.fulfill({
      json: {
        ok: true,
        data: {
          key: 'plan',
          body: planRewrite,
          rationale: 'Split the plan into a short list, as asked. The wording is unchanged.',
        },
      },
    })
  })
}

// Dental charts (episode 15, early preview). The samples are in the capture
// user's personal workspace; each encounter plays its committed synthetic-speech
// recording of an invented dictation, served locally (capture/support/dental-samples.mjs).
// Written for the UI of Core 94049ec5: tooth rows beside the mouth on callout
// lines, the tooth editor as a side-pane tab, Correct / Incorrect review, the
// banner's tooth list, and tooth notes under the chart.
const dentalDisclosure = 'Early preview · sample dictation'
const dictationLabel = 'Sample dictation'

async function dentalSetup(page, ctx) {
  await usePersonalWorkspace(page.context(), ctx.baseURL)
  await serveDentalRecordings(page, ctx.core)
}

/** The recording the page plays, so the renderer can mix the same seconds in */
const dentalAppAudio = (sample) => (ctx) => ({
  path: dentalRecordingPath(ctx.core, sample),
  match: dentalAudioKey(sample),
  label: dictationLabel,
})

// Unconfirmed samples are edited or confirmed on camera; put them back as seeded.
async function resetDentalChart(db, sample) {
  await db`update dental_charts set current = original, revision = 0, edited_at = null, edited_by = null, confirmed_revision = null, confirmed_at = null, confirmed_by = null, updated_at = created_at where transcription_id = ${sample.id} and is_current and status = 'ready'`
}

async function dentalEncounterReady(page, sample) {
  await expect(page.getByText(sample.patient, { exact: true }).first()).toBeVisible({
    timeout: 60000,
  })
  await playerShowsLength(page, NON_ZERO_LENGTH)
}

async function openDentalChart(page) {
  await page.getByRole('tab', { name: 'Dental Chart', exact: true }).click()
  const panel = page.getByTestId('dental-chart-panel')
  await expect(panel.getByTestId('dental-chart-svg')).toBeVisible({ timeout: 30000 })
  return panel
}

const scrollTo = (locator, block = 'start') =>
  locator.evaluate(
    (element, where) => element.scrollIntoView({ behavior: 'smooth', block: where }),
    block,
  )

const dentalShots = {
  'dental-drawer': {
    path: '/dashboard',
    setup: dentalSetup,
    disclosure: dentalDisclosure,
    ready: (page) =>
      expect(page.getByText('Murphy', { exact: true }).first()).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(1500)
      await point(page.getByRole('button', { name: 'New Encounter', exact: true }))
      const patient = page.getByPlaceholder('Search or type a new name...')
      await expect(patient).toBeVisible()
      await wait(800)
      await point(patient)
      await wait(600)
      // The first open waits on the dev server compiling the patient search
      const murphy = page.getByRole('option', { name: /Murphy/ }).first()
      await expect(murphy).toBeVisible({ timeout: 60000 })
      await murphy.click()
      await expect(patient).toHaveValue('Murphy')
      await wait(1200)
      const soap = page.getByPlaceholder('Select a template').first()
      await point(soap)
      await wait(700)
      await page.getByRole('option', { name: 'Dental Procedure', exact: true }).click()
      await expect(soap).toHaveValue('Dental Procedure')
      await expect(page.getByText('Charted from the recording, for dogs and cats.')).toBeVisible()
      await page.getByText('Dental chart', { exact: true }).hover()
      await wait(5000)
    },
  },
  // True playback: the page plays Murphy's sample recording; the renderer mixes
  // the same seconds of the same file in where the footage shows it playing.
  'dental-listen': {
    path: encounter(DENTAL.murphy.id),
    setup: dentalSetup,
    appAudio: dentalAppAudio(DENTAL.murphy),
    disclosure: 'Early preview',
    ready: (page) => dentalEncounterReady(page, DENTAL.murphy),
    act: async (page) => {
      await wait(4500)
      await point(page.getByRole('button', { name: 'Play', exact: true }))
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.paused), { timeout: 20000 })
        .toBe(false)
      await wait(8000)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await wait(2000)
    },
  },
  'dental-chart-dog': {
    path: encounter(DENTAL.murphy.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.murphy),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.murphy)
      await openDentalChart(page)
    },
    act: async (page) => {
      const panel = page.getByTestId('dental-chart-panel')
      const callouts = panel.getByTestId('dental-chart-callouts')
      await wait(2500)
      // Every tooth has a line beside the mouth, on a line to its tooth
      await scrollTo(page.getByRole('heading', { name: 'Canine dental chart' }), 'center')
      await wait(2500)
      await callouts.locator('[data-tooth="108"]').first().hover()
      await wait(2000)
      // A code said in words, with its AVDC definition (409: complicated crown fracture)
      const code = callouts.getByText('T/FX/CCF', { exact: true }).first()
      await scrollTo(code, 'center')
      await wait(1200)
      await code.hover()
      await expect(page.getByRole('tooltip')).toContainText('exposes the pulp')
      await wait(5500)
      // A tooth it is unsure of carries a Review mark on its line
      const flagged = callouts.locator('[data-tooth="208"]').first()
      await scrollTo(flagged, 'center')
      await wait(800)
      await flagged.hover()
      await wait(4000)
    },
  },
  // Long findings are written once as a tooth note under the chart, and again in
  // the side pane's Tooth Notes tab; a row's asterisk points at its note.
  'dental-notes': {
    path: encounter(DENTAL.murphy.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.murphy),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.murphy)
      await openDentalChart(page)
    },
    act: async (page) => {
      const panel = page.getByTestId('dental-chart-panel')
      await wait(2000)
      await point(page.getByRole('tab', { name: 'Tooth Notes', exact: true }))
      await expect(page.getByTestId('dental-chart-notes-beside')).toBeVisible()
      await wait(2500)
      await scrollTo(panel.getByTestId('dental-chart-notes'), 'center')
      await wait(2500)
      await panel.getByTestId('dental-chart-callouts').locator('[data-tooth="409"]').first().hover()
      await wait(3000)
      await panel.getByTestId('dental-chart-callouts').locator('[data-tooth="208"]').first().hover()
      await wait(3000)
    },
  },
  // Play/pause on the quote in the tooth popover (Core's follow-up). Tooth 104's
  // quote is where the transcript heard "one of four", the reason it is flagged.
  'dental-quote-play': {
    path: encounter(DENTAL.murphy.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.murphy),
    appAudio: dentalAppAudio(DENTAL.murphy),
    disclosure: 'Early preview',
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.murphy)
      await openDentalChart(page)
    },
    act: async (page) => {
      const panel = page.getByTestId('dental-chart-panel')
      await wait(3000)
      const tooth = panel.locator('button[data-tooth="104"]').first()
      await tooth.scrollIntoViewIfNeeded()
      await point(tooth)
      const editor = page.getByRole('dialog', { name: /^104 / })
      await expect(editor).toBeVisible()
      await wait(4000)
      await point(editor.getByRole('button', { name: /^Play/ }).first())
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.paused), { timeout: 20000 })
        .toBe(false)
      await wait(4500)
      await editor
        .getByRole('button', { name: /^Pause/ })
        .first()
        .click()
      await expect.poll(() => page.locator('audio').evaluate((audio) => audio.paused)).toBe(true)
      await wait(3000)
    },
  },
  'dental-review-save': {
    path: encounter(DENTAL.murphy.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.murphy),
    restore: (db) => resetDentalChart(db, DENTAL.murphy),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.murphy)
      await openDentalChart(page)
    },
    act: async (page) => {
      const panel = page.getByTestId('dental-chart-panel')
      await wait(2000)
      const tooth = panel.locator('button[data-tooth="104"]').first()
      await tooth.scrollIntoViewIfNeeded()
      await point(tooth)
      const editor = page.getByRole('dialog', { name: /^104 / })
      await expect(editor).toBeVisible()
      await expect(editor.getByText(/^Flagged for review:/).first()).toBeVisible()
      await wait(3000)
      // Correct says the tooth is right as charted and clears its flags
      await point(editor.getByRole('button', { name: 'Correct', exact: true }))
      const banner = panel.getByTestId('dental-review-banner')
      await expect(banner).toContainText('2 teeth need review')
      await wait(2000)
      await scrollTo(banner)
      await wait(1500)
      // The banner's list jumps to any flagged tooth
      await point(banner.getByRole('combobox'))
      await expect(page.getByRole('listbox')).toBeVisible()
      await wait(3000)
      await page.keyboard.press('Escape')
      await wait(800)
      const header = panel.getByTestId('dental-chart-header')
      await expect(header).toContainText(/Resolve \d+ review flags? to confirm/)
      // Disabled buttons take no pointer events; move over it instead of hovering
      const confirm = await header.getByRole('button', { name: 'Confirm Chart' }).boundingBox()
      await page.mouse.move(confirm.x + confirm.width / 2, confirm.y + confirm.height / 2, {
        steps: 12,
      })
      await wait(4000)
    },
  },
  'dental-compare-cat': {
    path: encounter(DENTAL.tigger.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.tigger),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.tigger)
      await openDentalChart(page)
    },
    act: async (page) => {
      const panel = page.getByTestId('dental-chart-panel')
      await wait(2500)
      await scrollTo(page.getByRole('heading', { name: 'Feline dental chart' }))
      await wait(2000)
      await point(panel.getByLabel('Compare with'))
      await wait(800)
      await page.getByRole('option', { name: /2025/ }).first().click()
      await expect(panel.getByTestId('dental-compare-summary')).toBeVisible()
      await wait(4000)
      await panel.locator('button[data-tooth="407"]').first().hover()
      await wait(3000)
      await panel.locator('button[data-tooth="108"]').first().hover()
      await wait(4000)
    },
  },
  'dental-confirm-cat': {
    path: encounter(DENTAL.tigger.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.tigger),
    restore: (db) => resetDentalChart(db, DENTAL.tigger),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.tigger)
      await openDentalChart(page)
    },
    act: async (page) => {
      const header = page.getByTestId('dental-chart-header')
      await wait(2000)
      await point(header.getByRole('button', { name: 'Confirm Chart' }))
      await expect(header).toContainText('Confirmed')
      await wait(2200)
      await point(header.getByRole('button', { name: 'Download' }))
      await expect(page.getByRole('menuitem', { name: /Download PDF/ })).toBeVisible()
      await page.getByRole('menuitem', { name: /Download PDF/ }).hover()
      await wait(3000)
      await page.getByRole('menuitem', { name: /Download image/ }).hover()
      await wait(3500)
      await page.keyboard.press('Escape')
      await wait(2000)
    },
  }, // The confirmed chart goes out with the discharge as a PDF. The chart is
  // confirmed off camera in \`ready\`; the email is never sent.
  'dental-send-cat': {
    path: encounter(DENTAL.tigger.id),
    setup: dentalSetup,
    reset: (db) => resetDentalChart(db, DENTAL.tigger),
    restore: (db) => resetDentalChart(db, DENTAL.tigger),
    disclosure: dentalDisclosure,
    ready: async (page) => {
      await dentalEncounterReady(page, DENTAL.tigger)
      await openDentalChart(page)
      const header = page.getByTestId('dental-chart-header')
      await header.getByRole('button', { name: 'Confirm Chart' }).click()
      await expect(header).toContainText('Confirmed')
      await page.getByRole('tab', { name: 'Discharge Notes', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Send Email' })).toBeVisible()
      // Confirming just now makes the sample discharge older than its chart; the
      // notice is about the sample's history, not the send, so close it off camera.
      const notice = page.getByTestId('discharge-chart-out-of-date')
      await expect(notice).toBeVisible({ timeout: 15000 })
      await notice.getByRole('button', { name: 'Close' }).click()
      await expect(notice).toBeHidden()
    },
    act: async (page) => {
      await wait(1200)
      await point(page.getByRole('button', { name: 'Send Email' }))
      await point(page.getByRole('menuitem', { name: /Send discharge notes/ }))
      const dialog = page.getByRole('dialog')
      await expect(
        dialog.getByRole('heading', { name: 'Send Discharge Notes', exact: true }),
      ).toBeVisible()
      await wait(1000)
      const to = dialog.getByLabel('To')
      await point(to, 250)
      await to.pressSequentially('tiggers.owner@example.test', { delay: 30 })
      await to.press('Enter')
      await wait(900)
      const attach = dialog.getByTestId('dental-chart-attach')
      await attach.evaluate((element) =>
        element.scrollIntoView({ block: 'center', behavior: 'smooth' }),
      )
      await wait(1200)
      const box = attach.getByRole('checkbox', { name: 'Attach dental chart (PDF)' })
      await point(box)
      await expect(box).toBeChecked()
      // Hold on the ticked box to the end of the scene. The email is never sent;
      // the shot ends with the dialog open and \`restore\` resets the chart.
      await wait(12000)
    },
  },
}

async function recordFor(page, seconds) {
  await page.getByRole('button', { name: 'Record from web', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
  await wait(seconds * 1000)
}

export const shots = {
  start: {
    path: '/dashboard',
    ready: async (page) =>
      expect(page.getByText('Mochi', { exact: true }).first()).toBeVisible({ timeout: 60000 }),
    act: (page) => openDrawer(page),
  },
  record: {
    path: '/dashboard',
    resetsNote: true,
    disclosure: 'Demo upload · cloud services simulated',
    setup: (page, ctx) => installUploadFixture(page, ctx.baseURL),
    ready: (page) => openDrawer(page),
    act: async (page) => {
      await page.getByRole('button', { name: 'Record from web', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
      await wait(2000)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await wait(800)
      await page.getByRole('button', { name: 'Resume', exact: true }).click()
      await wait(800)
      await page.getByRole('button', { name: 'Stop', exact: true }).click()
      await expect(page.getByRole('button', { name: /Process 1 file/ })).toBeEnabled()
      await wait(1200)
      await page.getByRole('button', { name: /Process 1 file/ }).click()
      await expect(page.getByText('Upload Complete', { exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  process: {
    path: encounter('d0c50000-0000-4000-8000-000000000203'),
    resetsNote: true,
    // The fixture is an in-flight run at the fixed capture instant, but Core's
    // stale-run check compares its seed date with wall-clock time and would
    // show the recovery screen. Same override as the screenshot capture.
    setup: async (page) => {
      await page.route(
        '**/api/v1/transcriptions/d0c50000-0000-4000-8000-000000000203',
        async (route) => {
          const response = await route.fetch({ timeout: 240_000 })
          const payload = await response.json()
          if (!payload.ok || payload.data?.status !== 'transcribing')
            throw Error('Expected the seeded in-flight transcription')
          await route.fulfill({
            response,
            json: { ...payload, data: { ...payload.data, staleRun: false, staleRetryStep: null } },
          })
        },
      )
    },
    ready: (page) =>
      expect(page.getByRole('button', { name: 'View Encounters', exact: true })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(3000)
      await page.getByRole('button', { name: 'View Encounters', exact: true }).click()
      await expect(page.getByText('Mochi', { exact: true }).first()).toBeVisible({
        timeout: 30000,
      })
    },
  },
  review: {
    path: encounter(),
    resetsNote: true,
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page, ctx) => {
      await wait(3500)
      const citation = page.locator('[title$="click to jump"]').first()
      await citation.hover()
      await wait(1200)
      await citation.click()
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.currentTime))
        .toBeGreaterThanOrEqual(ctx.citationTime)
      await expect(page.locator('.ts-active')).toContainText('Weight 4.6 kg')
      await wait(1500)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
    },
  },
  edit: {
    path: encounter(),
    resetsNote: true,
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
      const editor = page.locator('#soap-note-markdown-editor')
      await expect(editor).toBeVisible()
      const original = await editor.inputValue()
      if (!original.includes('current diet')) throw Error('Expected original fixture wording')
      await wait(1000)
      await editor.fill(original.replace('current diet', 'usual diet'))
      await wait(2000)
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(editor).toBeHidden()
      await expect(page.getByText(/Continue the usual diet/)).toBeVisible()
      await page.getByText(/Continue the usual diet/).scrollIntoViewIfNeeded()
      await wait(1500)
      await page.getByRole('button', { name: 'Complete', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Completed', exact: true })).toBeVisible()
    },
  },
  send: {
    path: encounter(),
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await page.getByRole('tab', { name: 'Discharge Notes', exact: true }).click()
      await wait(3000)
      await page.getByRole('button', { name: 'Send Email', exact: true }).click()
      await page.getByRole('menuitem', { name: /Send discharge notes/ }).click()
      const dialog = page.getByRole('dialog')
      await expect(
        dialog.getByRole('heading', { name: 'Send Discharge Summary', exact: true }),
      ).toBeVisible()
      const recipient = dialog.getByLabel('To', { exact: true })
      await recipient.fill('jamie.chen@example.test')
      await recipient.press('Enter')
      await expect(dialog.getByText('jamie.chen@example.test', { exact: true })).toBeVisible()
      await expect(dialog.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
      await wait(1500)
      await dialog.getByRole('button', { name: 'Change', exact: true }).click()
      await page.getByTestId('from-route-option-noreply').getByRole('radio').check()
      await expect(dialog.getByTestId('from-route-resting-address')).toHaveText(
        'noreply@mail.noctune.ai',
      )
    },
  },
  // Paced for the Record and recover narration: introduction, open the drawer,
  // record/pause/resume/stop, then process.
  'record-paced': {
    path: '/dashboard',
    disclosure: uploadDisclosure,
    setup: (page, ctx) => installUploadFixture(page, ctx.baseURL),
    ready: async (page) =>
      expect(page.getByText('Mochi', { exact: true }).first()).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(4000)
      await openDrawer(page)
      await wait(1500)
      await page.getByRole('button', { name: 'Record from web', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
      await wait(1300)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await wait(1000)
      await page.getByRole('button', { name: 'Resume', exact: true }).click()
      await wait(900)
      await page.getByRole('button', { name: 'Stop', exact: true }).click()
      await expect(page.getByRole('button', { name: /Process 1 file/ })).toBeEnabled()
      await wait(2000)
      await page.getByRole('button', { name: /Process 1 file/ }).click()
      await expect(page.getByText('Upload Complete', { exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  'upload-file': {
    path: '/dashboard',
    disclosure: uploadDisclosure,
    setup: (page, ctx) => installUploadFixture(page, ctx.baseURL),
    ready: (page) => openDrawer(page),
    act: async (page, ctx) => {
      await wait(2000)
      await page.getByText('browse files', { exact: true }).hover()
      await wait(800)
      await page.locator('input[type="file"]').setInputFiles({
        name: 'mochi-recheck.wav',
        mimeType: 'audio/wav',
        buffer: ctx.uploadAudio,
      })
      await expect(page.getByText(/ready to process/)).toBeVisible()
      await wait(5500)
      await page.getByRole('button', { name: /Process 1 file/ }).click()
      await expect(page.getByText('Upload Complete', { exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  'upload-retry': {
    path: '/dashboard',
    disclosure: 'Demo upload · failure and cloud services simulated',
    setup: (page, ctx) => installUploadFixture(page, ctx.baseURL, { failFirstUpload: true }),
    ready: (page) => openDrawer(page),
    act: async (page) => {
      await recordFor(page, 3)
      await page.getByRole('button', { name: 'Stop', exact: true }).click()
      await expect(page.getByRole('button', { name: /Process 1 file/ })).toBeEnabled()
      await wait(1000)
      await page.getByRole('button', { name: /Process 1 file/ }).click()
      // The queued take stays in the drawer with the upload error. Core PR #836
      // (friendlier "The upload didn't finish" guidance) is not on develop.
      await expect(page.getByText(/upload failed|The upload didn't finish/).last()).toBeVisible({
        timeout: 30000,
      })
      await wait(3500)
      // Depending on timing the progress modal also offers Retry; use whichever
      // retry control is on screen.
      const retry = page.getByRole('dialog').getByRole('button', { name: 'Retry', exact: true })
      await retry.waitFor({ timeout: 5000 }).catch(() => {})
      if (await retry.isVisible()) await retry.click()
      else await page.getByRole('button', { name: /Process 1 file/ }).click()
      await expect(page.getByText('Upload Complete', { exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  recover: {
    path: '/dashboard',
    duration: 40,
    disclosure: 'Tab reload and upload failure simulated',
    setup: (page, ctx) => installUploadFixture(page, ctx.baseURL, { failFirstUpload: true }),
    ready: (page) => openDrawer(page),
    act: async (page) => {
      await recordFor(page, 4)
      // An interrupted tab: reload without stopping. IndexedDB keeps the take.
      page.once('dialog', (dialog) => void dialog.accept())
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
      const dialog = page.getByRole('dialog', { name: /Recover recordings/ })
      await expect(dialog).toBeVisible({ timeout: 30000 })
      await expect(dialog.getByText('Mochi')).toBeVisible()
      await wait(5500)
      await dialog.getByRole('button', { name: /Recover & upload/ }).click()
      await expect(dialog.getByRole('button', { name: /Retry upload/ })).toBeVisible({
        timeout: 30000,
      })
      await wait(2500)
      await dialog.getByRole('button', { name: /Retry upload/ }).click()
      await expect(dialog.getByText('Uploaded')).toBeVisible({ timeout: 30000 })
      await wait(2000)
      await dialog.getByRole('button', { name: /Done/ }).click()
    },
  },
  'transcript-seek': {
    path: encounter(),
    reset: resetNote,
    disclosure: 'Example draft · synthetic playback fixture',
    ready: noteReady,
    act: async (page) => {
      await wait(4500)
      const search = page.getByPlaceholder('Search transcript')
      await search.click()
      await search.pressSequentially('scale', { delay: 140 })
      await wait(2500)
      const passage = page.getByText(/Let me get her up on the scale/).first()
      await passage.scrollIntoViewIfNeeded()
      await passage.click()
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.currentTime))
        .toBeGreaterThan(60)
      await wait(5000)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
    },
  },
  'citation-correct': {
    path: encounter(),
    reset: resetNote,
    duration: 40,
    disclosure: 'Example draft · synthetic playback fixture',
    ready: noteReady,
    act: async (page, ctx) => {
      await wait(3000)
      const citation = page.locator('[title$="click to jump"]').first()
      await citation.hover()
      await wait(1200)
      await citation.click()
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.currentTime))
        .toBeGreaterThanOrEqual(ctx.citationTime)
      await expect(page.locator('.ts-active')).toContainText('Weight 4.6 kg')
      await expect(page.getByText(/up just a touch from Tuesday/)).toBeInViewport()
      await wait(5000)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await wait(1500)
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
      await replaceInEditor(page, 'stable', 'up slightly')
      await wait(1500)
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(page.locator('#soap-note-markdown-editor')).toBeHidden()
      await expect(
        page.getByText(/Weight 4\.6 kg \(up slightly from the previous visit\)/),
      ).toBeVisible()
    },
  },
  'format-complete': {
    path: encounter(),
    reset: resetNote,
    duration: 36,
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await wait(2500)
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
      const editor = page.locator('#soap-note-markdown-editor')
      await expect(editor).toBeVisible()
      const phrase = 'Early mild dental tartar.'
      const at = (await editor.inputValue()).indexOf(phrase)
      if (at < 0) throw Error('Expected fixture assessment wording')
      await editor.evaluate(
        (element, [start, end]) => {
          element.focus()
          element.setSelectionRange(start, end)
        },
        [at, at + phrase.length],
      )
      await wait(1800)
      await page.getByRole('button', { name: /^Bold/ }).click()
      await expect(editor).toHaveValue(/\*\*Early mild dental tartar\.\*\*/)
      await wait(3000)
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(editor).toBeHidden()
      await wait(3500)
      await page.getByRole('button', { name: 'Complete', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Completed', exact: true })).toBeVisible()
    },
  },
  fullscreen: {
    path: encounter(),
    reset: resetNote,
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await wait(1800)
      await page.getByRole('button', { name: 'Full screen', exact: true }).click()
      await expect(
        page.getByRole('button', { name: 'Exit full screen', exact: true }),
      ).toBeVisible()
      await wait(1500)
      await page.mouse.move(700, 500)
      await page.mouse.wheel(0, 420)
      await wait(2200)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'Full screen', exact: true })).toBeVisible()
    },
  },
  // Templates opens on the practice default; the sidebar groups practice,
  // personal, and system templates, with SOAP and Discharge tabs above.
  'templates-library': {
    path: '/templates/soap',
    reset: resetTemplates,
    ready: async (page) => {
      await expect(page.getByRole('tab', { name: 'SOAP', exact: true })).toBeVisible({
        timeout: 60000,
      })
      await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
    },
    act: async (page) => {
      await wait(3500)
      await point(page.getByRole('button', { name: /^General SOAP Note/ }))
      await expect(page.getByRole('heading', { name: 'General SOAP Note' })).toBeVisible()
      await wait(4000)
      await point(page.getByRole('tab', { name: 'Discharge', exact: true }))
      await wait(1500)
      await point(page.getByRole('button', { name: /^General Discharge/ }))
      await expect(page.getByRole('heading', { name: 'General Discharge' })).toBeVisible()
      await wait(3500)
    },
  },
  'community-duplicate': {
    path: '/community/templates',
    reset: resetTemplates,
    duration: 36,
    ready: (page) =>
      expect(page.getByText('Low-Stress Wellness Exam', { exact: true })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(3000)
      await point(page.getByRole('combobox', { name: 'Template type' }))
      await point(page.getByRole('option', { name: 'Discharge', exact: true }))
      await wait(2000)
      await point(page.getByRole('button', { name: 'Open Clear Home-Care Instructions' }))
      await expect(page.getByText('Call us if', { exact: true })).toBeVisible({ timeout: 30000 })
      await wait(4000)
      await point(page.locator('main button', { hasText: /^Add to/ }).first())
      await wait(800)
      await point(page.getByRole('menuitem', { name: /My templates/ }))
      const added = page.getByRole('alert').filter({ hasText: 'Added to My templates' }).first()
      await expect(added).toBeVisible({ timeout: 30000 })
      await wait(1500)
      await point(added.getByText('Open', { exact: true }))
      await page.waitForURL(/\/templates\/discharge\//, { timeout: 30000 })
      await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  'template-create': {
    path: '/templates/soap',
    reset: resetTemplates,
    duration: 36,
    ready: (page) =>
      expect(page.getByRole('button', { name: 'New template' })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(2500)
      await point(page.getByRole('button', { name: 'New template' }))
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByRole('button', { name: /Copy a template/ })).toBeVisible()
      await wait(2500)
      await dialog.getByRole('button', { name: /Copy a template/ }).click()
      await wait(1200)
      const name = dialog.getByLabel('Template name')
      await name.click()
      await name.pressSequentially('Northstar dental recheck', { delay: 70 })
      await wait(1500)
      await dialog.getByRole('button', { name: 'Create', exact: true }).click()
      await expect(dialog).toBeHidden({ timeout: 30000 })
      await expect(page.getByRole('heading', { name: 'Northstar dental recheck' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
    },
  },
  'template-import': {
    path: '/templates/soap',
    reset: resetTemplates,
    duration: 45,
    disclosure: 'Import analysis simulated',
    setup: (page) => installImportFixture(page),
    ready: (page) =>
      expect(page.getByRole('button', { name: 'New template' })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(2000)
      await point(page.getByRole('button', { name: 'New template' }))
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: /Import/ }).click()
      await wait(1000)
      await dialog.getByLabel('Template name').fill('Dental recheck')
      const paste = dialog.getByLabel('Paste your template')
      await paste.click()
      await paste.fill(importSample)
      await wait(3500)
      await dialog.getByRole('button', { name: 'Organize this' }).click()
      // The draft keeps every block and offers the client-facing block as a
      // separate discharge template.
      const offer = page.getByRole('button', { name: 'Create discharge template' })
      await expect(offer).toBeVisible({ timeout: 90000 })
      await wait(2500)
      await offer.hover()
      await wait(3500)
      await point(page.getByRole('button', { name: 'Save', exact: true }))
      await expect(page.getByText('All changes saved', { exact: true })).toBeVisible({
        timeout: 30000,
      })
    },
  },
  'email-templates': {
    path: '/templates/handouts',
    reset: (db) => resetEmailTemplates(db),
    ready: (page) =>
      expect(page.getByRole('textbox', { name: 'Search handouts' })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(4000)
      await page.getByRole('button', { name: 'Recheck reminder', exact: true }).click()
      await wait(4000)
      await page.getByRole('button', { name: 'Placeholder' }).click()
      await wait(3500)
      await page.keyboard.press('Escape')
    },
  },
  // Handouts, formerly email templates (episode 10): browse, edit and save,
  // insert on an encounter, and late fill from the To recipient. Nothing is sent.
  'email-library': {
    path: `/templates/handouts/${emailTemplate(2)}`,
    reset: (db) => resetEmailTemplates(db),
    ready: (page) =>
      expect(page.getByRole('heading', { name: 'Recheck reminder', level: 2 })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(2000)
      const search = page.getByRole('textbox', { name: 'Search handouts' })
      await search.hover()
      await wait(400)
      await search.click()
      await wait(4500)
      await page.keyboard.type('post', { delay: 120 })
      await wait(1500)
      const option = page.getByRole('button', { name: 'Post-op check-in', exact: true })
      await option.hover()
      await wait(400)
      await option.click()
      await expect(page.getByRole('textbox', { name: 'Body' })).toContainText('How is')
      await page.mouse.move(1200, 640, { steps: 8 })
      await wait(3000)
    },
  },
  'email-edit': {
    path: `/templates/handouts/${emailTemplate(3)}`,
    reset: (db) => resetEmailTemplates(db),
    ready: (page) =>
      expect(page.getByRole('textbox', { name: 'Body' })).toContainText('worsening pain', {
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(500)
      const body = page.getByRole('textbox', { name: 'Body' })
      await body.getByText(/worsening pain/).hover()
      await wait(400)
      await body.evaluate((element) => {
        element.focus()
        const range = document.createRange()
        range.selectNodeContents(element)
        range.collapse(false)
        getSelection().removeAllRanges()
        getSelection().addRange(range)
      })
      // Shift+Enter keeps the new lines in the editor root; Enter wraps them
      // in a block that the inserted chip lands outside of.
      await page.keyboard.press('Shift+Enter')
      await page.keyboard.press('Shift+Enter')
      await page.keyboard.type(postOpAddition, { delay: 90 })
      await page.keyboard.type('{phone', { delay: 140 })
      await wait(1500)
      await page.keyboard.press('Enter')
      await page.keyboard.type('.', { delay: 90 })
      await expect(page.getByText(/Call us at \(555\) 010-2233\./)).toBeVisible()
      await wait(3500)
      const save = page.getByRole('button', { name: 'Save', exact: true })
      await save.hover()
      await wait(400)
      await save.click()
      await expect(page.getByText('Unsaved changes', { exact: true })).toBeHidden({
        timeout: 30000,
      })
      await expect(save).toBeDisabled()
      await wait(2500)
    },
  },
  'email-insert': {
    path: encounter(),
    disclosure: 'Example draft · nothing sent',
    reset: async (db) => {
      await grantPracticeRelay(db)
      await resetEmailTemplates(db, postOpEdited)
    },
    ready: noteReady,
    act: async (page) => {
      await wait(600)
      const sendEmail = page.getByRole('button', { name: 'Send Email', exact: true })
      await sendEmail.hover()
      await wait(400)
      await sendEmail.click()
      await wait(700)
      const sendMessage = page.getByRole('menuitem', { name: /Send message/ })
      await sendMessage.hover()
      await wait(300)
      await sendMessage.click()
      await expect(page.getByRole('textbox', { name: 'Subject' })).toBeVisible({ timeout: 30000 })
      await wait(800)
      const composer = page.getByTestId('composer-full')
      const templates = composer.getByRole('button', { name: 'Handouts' })
      await templates.hover()
      await wait(400)
      await templates.click()
      await expect(page.getByText('Insert a handout')).toBeVisible()
      await expect(page.getByTestId('template-picker-loading')).toHaveCount(0)
      await wait(1200)
      const postOp = page.getByRole('button', { name: /^Post-op check-in/ })
      await postOp.hover()
      await wait(400)
      await postOp.click()
      await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue(
        'How is Mochi recovering?',
      )
      const message = composer.getByRole('textbox', { name: 'Message' })
      await expect(message).toContainText('Call us at (555) 010-0200.')
      await wait(1200)
      await message.hover()
      await page.mouse.wheel(0, 240)
      await expect.poll(() => message.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
      await wait(3500)
    },
  },
  'email-recipient': {
    path: '/dashboard',
    disclosure: 'Nothing sent',
    reset: async (db) => {
      await grantPracticeRelay(db)
      await resetEmailTemplates(db)
    },
    ready: (page) =>
      expect(page.getByText('Your work', { exact: true })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(500)
      const newMessage = page.getByRole('button', { name: 'New Message', exact: true })
      await newMessage.hover()
      await wait(400)
      await newMessage.click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText('New message', { exact: true })).toBeVisible()
      await wait(900)
      const templates = dialog.getByRole('button', { name: 'Handouts' })
      await templates.hover()
      await wait(400)
      await templates.click()
      await expect(page.getByText('Insert a handout')).toBeVisible()
      await expect(page.getByTestId('template-picker-loading')).toHaveCount(0)
      await wait(1200)
      const recheck = page.getByRole('button', { name: /^Recheck reminder/ })
      await recheck.hover()
      await wait(400)
      await recheck.click()
      await expect(
        dialog.getByText(/This placeholder fills from the recipient in To/),
      ).toBeVisible()
      await wait(2500)
      const to = dialog.getByLabel('To', { exact: true })
      await to.click()
      await to.pressSequentially('jamie.chen@example.test', { delay: 55 })
      await to.press('Enter')
      await expect(dialog.getByRole('textbox', { name: 'Subject' })).toHaveValue(
        'Mochi is due for a recheck',
        {
          timeout: 15000,
        },
      )
      await expect(dialog.getByText(/fills from the recipient in To/)).toBeHidden()
      await wait(4000)
    },
  },
  'discharge-routes': {
    path: encounter(),
    duration: 44,
    disclosure: 'Example draft · nothing sent',
    reset: async (db) => {
      await grantPracticeRelay(db)
      await resetNote(db)
    },
    ready: noteReady,
    act: async (page) => {
      await wait(2000)
      await page.getByRole('tab', { name: 'Discharge Notes', exact: true }).click()
      await wait(3000)
      await page.mouse.move(700, 520)
      await page.mouse.wheel(0, 360)
      await wait(3000)
      await page.getByRole('button', { name: 'Send Email', exact: true }).click()
      await wait(1000)
      await page.getByRole('menuitem', { name: /Send discharge notes/ }).click()
      const dialog = page.getByRole('dialog')
      await expect(
        dialog.getByRole('heading', { name: 'Send Discharge Summary', exact: true }),
      ).toBeVisible()
      await wait(1500)
      const recipient = dialog.getByLabel('To', { exact: true })
      await recipient.pressSequentially('jamie.chen@example.test', { delay: 45 })
      await recipient.press('Enter')
      await wait(2000)
      await tourRoutes(page, dialog, 'nest')
    },
  },
  'encounter-message': {
    path: encounter(),
    duration: 40,
    disclosure: 'Example draft · nothing sent',
    reset: grantPracticeRelay,
    ready: noteReady,
    act: async (page) => {
      await wait(2000)
      await page.getByRole('button', { name: 'Send Email', exact: true }).click()
      await wait(800)
      await page.getByRole('menuitem', { name: /Send message/ }).click()
      await expect(page.getByRole('textbox', { name: 'Subject' })).toBeVisible({ timeout: 30000 })
      await wait(1500)
      const to = page.getByLabel('To', { exact: true })
      await to.pressSequentially('jamie.chen@example.test', { delay: 45 })
      await to.press('Enter')
      await wait(1500)
      await page.getByTestId('composer-full').getByRole('button', { name: 'Handouts' }).click()
      await expect(page.getByText('Insert a handout')).toBeVisible()
      await wait(2000)
      await page.getByText('Recheck reminder').first().click()
      await wait(3500)
      await tourRoutes(page, page, 'nest')
    },
  },
  inbox: {
    path: '/messages',
    duration: 36,
    disclosure: 'Nothing sent',
    reset: grantPracticeRelay,
    ready: async (page) => {
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
        { timeout: 60000 },
      )
      const tip = page.getByRole('button', { name: 'Got it', exact: true })
      if (await tip.isVisible()) await tip.click()
    },
    act: async (page) => {
      await wait(3500)
      await page.getByTestId('conversation-encounter-chip').hover()
      await wait(3000)
      await page.getByRole('button', { name: 'Reply', exact: true }).first().click()
      await expect(page.getByText(/Replying to/)).toBeVisible({ timeout: 30000 })
      await wait(3000)
      await page.getByRole('dialog').locator('[contenteditable="true"]').first().click()
      await page.keyboard.type(
        'Great to hear! Keep her on her usual food and let us know if anything changes.',
        { delay: 35 },
      )
      await wait(2500)
    },
  },
  'patients-history': {
    path: '/patients',
    duration: 36,
    ready: (page) =>
      expect(page.getByPlaceholder('Search patients...')).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(3000)
      await page.getByRole('button', { name: 'Recent', exact: true }).click()
      await wait(2000)
      await page.getByPlaceholder('Search patients...').pressSequentially('Mochi', { delay: 120 })
      await wait(2000)
      await page.getByRole('button', { name: 'View patient Mochi' }).first().click()
      await expect(page.getByText('Encounter History')).toBeVisible({ timeout: 30000 })
      await wait(2500)
      await page.getByText('Encounter History').scrollIntoViewIfNeeded()
      await wait(4000)
    },
  },
  'past-encounters': {
    path: encounter(),
    ready: noteReady,
    act: async (page) => {
      await wait(2500)
      await page.getByRole('tab', { name: /Past Encounters/ }).click()
      await wait(3500)
      const search = page.getByPlaceholder('e.g. bloodwork, medications, weight')
      await search.click()
      await search.pressSequentially('weight', { delay: 140 })
      await wait(5000)
    },
  },
  'dashboard-today': {
    path: '/dashboard',
    ready: (page) =>
      expect(page.getByText('Your work', { exact: true })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(4000)
      await page.getByText('Unsigned', { exact: true }).click()
      await wait(3500)
      await page.getByText('All', { exact: true }).first().click()
      await wait(2000)
      await page.getByRole('button', { name: 'Previous day' }).click()
      await wait(3000)
      await page.getByRole('button', { name: 'Next day' }).click()
    },
  },
  'global-search': {
    path: '/dashboard',
    disclosure: 'Search results simulated',
    setup: (page) => installSearchFixture(page),
    ready: (page) =>
      expect(page.getByText('Your work', { exact: true })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(2500)
      await page.keyboard.press('Meta+k')
      await wait(1500)
      await page.keyboard.type('weight', { delay: 150 })
      await expect(page.getByText(/Mochi · May 14, 2026/)).toBeVisible({ timeout: 30000 })
      await wait(4500)
      await page.getByText(/Mochi · May 14, 2026/).click()
      await expect(page.getByRole('heading', { name: 'Subjective', exact: true })).toBeVisible({
        timeout: 60000,
      })
      await wait(3000)
    },
  },
  'team-practice': {
    path: '/practice',
    duration: 36,
    ready: (page) =>
      expect(page.getByRole('button', { name: 'Invite member' })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(4000)
      // Members and pending invitations share the Team table, one row per seat.
      await page.mouse.move(660, 600)
      await page.mouse.wheel(0, 520)
      await wait(3500)
      await page.getByRole('button', { name: 'Invite member' }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText('Invite a member')).toBeVisible()
      await dialog.getByLabel('Email address').pressSequentially('sam.rivera@example.test', {
        delay: 50,
      })
      await wait(3500)
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await wait(1500)
    },
  },
  'team-assign': {
    path: '/messages',
    reset: (db) =>
      db`update encounter_messages set assigned_to_user_id = null, assigned_at = null where id = 'd0c50000-0000-4000-8000-000000000501'`,
    ready: dismissInboxTip,
    act: async (page) => {
      await wait(3000)
      await page.getByRole('button', { name: 'Unassigned', exact: true }).click()
      await wait(2500)
      await page.getByTestId('inbox-row-assign-button').first().click()
      await wait(1500)
      await page.getByRole('menuitem', { name: /Riley Patel/ }).click()
      // An assigned thread leaves the Unassigned filter; show it under All.
      await wait(2000)
      await page.getByRole('button', { name: 'All', exact: true }).click()
      await expect(page.getByTestId('inbox-row-assignee-chip').first()).toBeVisible()
      await wait(3000)
    },
  },
  'messages-triage': {
    path: '/messages',
    reset: resetInbox,
    ready: async (page) => {
      await dismissInboxTip(page)
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
      )
    },
    act: async (page) => {
      await wait(5500)
      await point(page.getByRole('button', { name: 'Unread', exact: true }))
      await expect(page.getByTestId(`inbox-row-${MOCHI_REPLY}`)).toHaveCount(0)
      await wait(2500)
      await page.getByRole('button', { name: 'All', exact: true }).click()
      await wait(600)
      await point(page.getByRole('button', { name: 'Flagged', exact: true }))
      await expect(page.getByTestId('conversation-subject')).toContainText('activity restriction')
      await wait(2800)
      await point(page.getByRole('button', { name: 'All', exact: true }))
      await expect(page.getByTestId(`inbox-row-${MOCHI_REPLY}`)).toBeVisible()
      await wait(3000)
    },
  },
  'messages-open-encounter': {
    path: '/messages',
    reset: resetInbox,
    disclosure: 'Example draft',
    ready: async (page) => {
      await dismissInboxTip(page)
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
      )
    },
    act: async (page) => {
      await wait(2000)
      // The row's centre is its Assign button; select the thread by its name.
      await point(page.getByTestId(`inbox-row-${MOCHI_REPLY}`).getByText('Mochi', { exact: true }))
      await wait(2500)
      await page.getByTestId('conversation-encounter-chip').hover()
      await wait(1500)
      await point(page.getByTestId('panel-open-encounter'), 500)
      await page.waitForURL(/\/encounters\/d0c50000-0000-4000-8000-000000000201\?tab=messages/, {
        timeout: 30000,
      })
      await expect(page.getByRole('heading', { name: 'Subjective', exact: true })).toBeVisible({
        timeout: 60000,
      })
      await expect(page.getByText('Mochi is eating normally again').first()).toBeVisible()
      await playerShowsLength(page, MOCHI_LENGTH)
      await wait(3500)
    },
  },
  // Compose only: prepare the reply, insert a template, select no-reply. No Send.
  'messages-encounter-reply': {
    path: `${encounter()}?tab=messages`,
    reset: async (db) => {
      await grantPracticeRelay(db)
      await resetInbox(db)
    },
    disclosure: 'Example draft · nothing sent',
    ready: async (page) => {
      await expect(page.getByRole('heading', { name: 'Subjective', exact: true })).toBeVisible({
        timeout: 60000,
      })
      await expect(page.getByRole('button', { name: 'Reply', exact: true }).last()).toBeVisible({
        timeout: 60000,
      })
      await playerShowsLength(page, MOCHI_LENGTH)
    },
    act: async (page) => {
      await wait(1500)
      await point(page.getByRole('button', { name: 'Reply', exact: true }).last())
      const composer = page.getByTestId('composer-full')
      await expect(composer).toContainText('jamie.chen@example.test', { timeout: 30000 })
      await wait(3500)
      await point(composer.getByRole('button', { name: 'Handouts' }))
      await expect(page.getByText('Insert a handout')).toBeVisible()
      await wait(1800)
      await point(page.getByText('Recheck reminder').first())
      await expect(composer).toContainText(/schedule Mochi.s recommended recheck/)
      await wait(4000)
      await point(composer.getByTestId('from-route-change'))
      await expect(page.getByTestId('from-route-options')).toBeVisible()
      await wait(1200)
      await page.getByTestId('from-route-option-noreply').hover()
      await wait(400)
      await page.getByTestId('from-route-option-noreply').getByRole('radio').check()
      await expect(composer.getByTestId('from-route-identity-address')).toHaveText(
        'noreply@mail.noctune.ai',
      )
      await wait(3000)
    },
  },
  'messages-assign-archive': {
    path: '/messages',
    reset: resetInbox,
    ready: async (page) => {
      await dismissInboxTip(page)
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
      )
    },
    act: async (page) => {
      const row = page.getByTestId(`inbox-row-${MOCHI_REPLY}`)
      await wait(2000)
      await point(row.getByTestId('inbox-row-assign-button'))
      await expect(page.getByRole('menu')).toHaveCount(1)
      await wait(1200)
      await point(page.getByRole('menuitem', { name: /Riley Patel/ }))
      await expect(row.getByTestId('inbox-row-assignee-chip')).toBeVisible()
      await wait(2500)
      await point(page.getByTestId('conversation-overflow'))
      await wait(900)
      await point(page.getByTestId('panel-archive'))
      await expect(row).toHaveCount(0)
      await wait(2000)
      await point(page.getByRole('button', { name: 'Archived', exact: true }))
      await expect(row).toBeVisible()
      await wait(3500)
    },
  },
  'patients-find': {
    path: '/patients',
    ready: (page) =>
      expect(page.getByRole('button', { name: 'View patient Theo' })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(4500)
      const search = page.getByPlaceholder('Search patients...')
      await search.hover()
      await wait(400)
      await search.click()
      await wait(1100)
      await search.pressSequentially('Jamie', { delay: 90 })
      const mochi = page.getByRole('button', { name: 'View patient Mochi' })
      await expect(page.getByRole('button', { name: /^View patient / })).toHaveCount(1)
      await wait(2500)
      await mochi.hover()
      await wait(400)
      await mochi.click()
      await expect(page.getByText('Encounter History', { exact: true })).toBeVisible({
        timeout: 30000,
      })
      await wait(3000)
    },
  },
  'patient-profile': {
    path: `/patients/${MOCHI_PATIENT}`,
    reset: resetNote,
    ready: (page) =>
      expect(page.getByText('Encounter History', { exact: true })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page) => {
      await wait(3500)
      // Today's visit is the Ready one; earlier visits are Completed.
      const today = page.getByRole('button', { name: /^View encounter from / }).filter({
        hasText: 'Ready',
      })
      await expect(today).toHaveCount(1)
      await page.mouse.move(700, 600)
      for (let step = 0; step < 16; step++) {
        const bottom = await today.evaluate((row) => row.getBoundingClientRect().bottom)
        if (bottom < 860) break
        await page.mouse.wheel(0, 90)
        await wait(70)
      }
      await expect(today).toBeInViewport()
      await expect(page.getByText('Completed', { exact: true }).first()).toBeInViewport()
      await wait(6500)
      await today.hover()
      await wait(500)
      await today.click()
      await expect(page.getByRole('heading', { name: 'Subjective', exact: true })).toBeVisible({
        timeout: 60000,
      })
      await wait(2500)
    },
  },
  'history-compare': {
    path: encounter(),
    reset: resetNote,
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await wait(2500)
      const tab = page.getByRole('tab', { name: /Past Encounters/ })
      await tab.hover()
      await wait(400)
      await tab.click()
      const wellness = page.getByText(/^Encounter · /).first()
      await expect(wellness).toBeVisible({ timeout: 30000 })
      await expect(
        page.getByText('Annual wellness examination with stable weight and mild dental tartar.'),
      ).toBeVisible()
      await wait(2000)
      await page.getByRole('button', { name: 'Open', exact: true }).first().hover()
      await wait(1500)
      await wellness.hover()
      await wait(400)
      await wellness.click()
      const weight = page.getByText(/Weight 4\.5 kg \(unchanged from last year\)/)
      await expect(weight).toBeVisible()
      await wait(1500)
      await page.mouse.move(1280, 620)
      for (let step = 0; step < 4; step++) {
        await page.mouse.wheel(0, 70)
        await wait(80)
      }
      await expect(weight).toBeInViewport()
      await wait(2500)
      const vaccines = page.getByText(/Rabies and FVRCP boosters administered today/)
      for (let step = 0; step < 12; step++) {
        const bottom = await vaccines.evaluate((line) => line.getBoundingClientRect().bottom)
        if (bottom < 780) break
        await page.mouse.wheel(0, 70)
        await wait(80)
      }
      await expect(vaccines).toBeInViewport()
      await wait(3500)
    },
  },
  'search-patient': {
    path: encounter(),
    disclosure: 'Example draft',
    ready: noteReady,
    act: async (page) => {
      await wait(2000)
      await page.keyboard.press('Meta+k')
      await wait(1200)
      await page.keyboard.type('Jamie', { delay: 90 })
      const patient = page.getByRole('option').filter({ hasText: 'Jamie Chen' }).filter({
        hasText: 'Mochi',
      })
      await expect(patient.first()).toBeVisible({ timeout: 30000 })
      await wait(3000)
      await patient.first().hover()
      await wait(400)
      await patient.first().click()
      await page.waitForURL(new RegExp(`/patients/${MOCHI_PATIENT}`), { timeout: 30000 })
      await expect(page.getByText('Encounter History', { exact: true })).toBeVisible({
        timeout: 30000,
      })
      await wait(2500)
    },
  },
  'patient-archive': {
    path: '/patients',
    reset: (db) => restoreTheo(db),
    ready: (page) =>
      expect(page.getByRole('button', { name: 'View patient Theo' })).toBeVisible({
        timeout: 60000,
      }),
    act: async (page, ctx) => {
      const [{ modified_at: modifiedAt }] =
        await ctx.db`select modified_at from patients where id = ${THEO}`
      try {
        await wait(2500)
        const theo = page.getByRole('button', { name: 'View patient Theo' })
        await theo.hover()
        await wait(400)
        const remove = theo.getByRole('button', { name: 'Delete' })
        await remove.hover()
        await wait(500)
        await remove.click()
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByText('Remove Patient').first()).toBeVisible()
        await wait(4000)
        const confirm = dialog.getByRole('button', { name: 'Remove Patient', exact: true })
        await confirm.hover()
        await wait(400)
        await confirm.click()
        await expect(page.getByText('Theo removed', { exact: true })).toBeVisible({
          timeout: 30000,
        })
        await expect(theo).toHaveCount(0)
        await wait(3500)
      } finally {
        await restoreTheo(ctx.db, modifiedAt)
      }
    },
  },
  sentinel: {
    path: encounter('d0c50000-0000-4000-8000-000000000202'),
    duration: 40,
    disclosure: 'Synthetic Sentinel example · fixture audio',
    ready: (page) =>
      expect(page.getByText(/sentinel — Safety Alert/i)).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(6000)
      const row = page.getByRole('button', { name: /^Seek to / }).first()
      await row.hover()
      await wait(1500)
      await row.click()
      await expect
        .poll(() => page.locator('audio').evaluate((audio) => audio.currentTime))
        .toBeGreaterThan(0)
      await wait(5000)
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await wait(2500)
      await page.getByRole('button', { name: 'Got it', exact: true }).click()
      await wait(4000)
    },
  },
  'sentinel-flagged': {
    path: '/messages',
    ready: dismissInboxTip,
    act: async (page) => {
      await wait(3000)
      await page.getByRole('button', { name: 'Flagged', exact: true }).click()
      await wait(4000)
      await expect(page.getByTestId('conversation-subject')).toContainText('activity restriction')
      await wait(3000)
      await page.getByTestId('panel-open-encounter').click()
      await expect(page.getByText(/sentinel — Safety Alert/i)).toBeVisible({ timeout: 60000 })
      await wait(3000)
    },
  },
  welcome: {
    path: '/dashboard',
    reset: resetFirstRun,
    disclosure: 'Starts after sign-in · welcome prompt reopened',
    ready: (page) => openSetup(page),
    act: async (page) => {
      await wait(5000)
      await page.getByRole('button', { name: 'I’ll just record', exact: true }).hover()
      await wait(3500)
      await page.getByRole('button', { name: 'Set up now', exact: true }).hover()
      await wait(1500)
      await page.getByRole('button', { name: 'Set up now', exact: true }).click()
      await expect(
        page.getByRole('heading', { name: 'How should your notes come out?' }),
      ).toBeVisible({ timeout: 30000 })
      await wait(2500)
    },
  },
  'setup-note': {
    path: '/dashboard',
    reset: resetFirstRun,
    ready: (page) => openSetup(page, 0),
    act: async (page) => {
      await wait(2500)
      await tourCards(page, [
        'General SOAP Note',
        'Emergency Triage',
        'Dental Procedure',
        'Wellness Exam',
      ])
      await page.getByRole('button', { name: /^General SOAP Note/ }).hover()
      await wait(400)
      await page.getByRole('button', { name: /^General SOAP Note/ }).click()
      await expect(page.getByRole('button', { name: /^General SOAP Note/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await wait(2000)
      await page.getByRole('button', { name: 'Continue', exact: true }).hover()
      await wait(400)
      await page.getByRole('button', { name: 'Continue', exact: true }).click()
      await expect(
        page.getByRole('heading', { name: 'What should the client get afterwards?' }),
      ).toBeVisible()
      await wait(2000)
    },
  },
  'setup-discharge': {
    path: '/dashboard',
    reset: resetFirstRun,
    ready: (page) => openSetup(page, 1),
    act: async (page) => {
      await wait(3000)
      await tourCards(page, ['General Discharge', 'Post-Surgical Discharge', 'Nothing for now'])
      await page.getByRole('button', { name: /^General Discharge/ }).hover()
      await wait(400)
      await page.getByRole('button', { name: /^General Discharge/ }).click()
      await expect(page.getByRole('button', { name: /^General Discharge/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await wait(1200)
      await page.getByRole('button', { name: 'Continue', exact: true }).hover()
      await wait(400)
      await page.getByRole('button', { name: 'Continue', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Record your next visit.' })).toBeVisible()
      await wait(2500)
    },
  },
  // Stops before recording; the first-encounter episode continues from here.
  'setup-handoff': {
    path: '/dashboard',
    reset: resetFirstRun,
    ready: (page) => openSetup(page, 2),
    act: async (page) => {
      await wait(500)
      await page.getByRole('button', { name: 'Start an encounter', exact: true }).hover()
      await wait(400)
      await page.getByRole('button', { name: 'Start an encounter', exact: true }).click()
      const patient = page.getByPlaceholder('Search or type a new name...')
      await expect(patient).toBeVisible({ timeout: 30000 })
      await expect
        .poll(() =>
          page.locator('input').evaluateAll((inputs) => inputs.map((input) => input.value)),
        )
        .toEqual(expect.arrayContaining(['General SOAP Note', 'General Discharge']))
      await wait(500)
      await patient.hover()
      await wait(400)
      await patient.click()
      await wait(600)
      await page.getByRole('option', { name: /Mochi/ }).click()
      await expect(patient).toHaveValue('Mochi')
      await wait(1500)
      await page.getByRole('button', { name: 'Record from web', exact: true }).hover()
      await wait(3000)
    },
  },
  'account-basics': {
    path: '/settings?tab=account',
    reset: resetFirstRun,
    ready: (page) =>
      expect(page.getByText('Display name', { exact: true })).toBeVisible({ timeout: 60000 }),
    act: async (page) => {
      await wait(1000)
      await page.locator('input[value="Dr. Avery Morgan"]').hover()
      await wait(3500)
      await page
        .getByText(/@inbox\.noctune\./)
        .first()
        .hover()
      await wait(2500)
      await page.getByText('Auto-finish on copy or send', { exact: true }).hover()
      await wait(4500)
    },
  },
  // Fills the invitation and cancels it; nothing is sent.
  'practice-invite': {
    path: '/practice',
    reset: resetFirstRun,
    disclosure: 'Nothing sent',
    // Wait for member and invitation rows; the panels load after their headings.
    ready: async (page) => {
      await expect(page.getByText('Active members', { exact: true })).toBeVisible({
        timeout: 60000,
      })
      await expect(page.getByText('Jordan Kim', { exact: true })).toBeVisible({ timeout: 60000 })
      await expect(page.getByText('taylor.nguyen@example.test')).toBeVisible({ timeout: 60000 })
    },
    act: async (page) => {
      await wait(2500)
      await page.getByRole('button', { name: 'Invite member' }).hover()
      await wait(400)
      await page.getByRole('button', { name: 'Invite member' }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText('Invite a member')).toBeVisible()
      await dialog.getByLabel('Email address').pressSequentially('sam.rivera@example.test', {
        delay: 90,
      })
      await wait(600)
      await dialog.getByRole('combobox').hover()
      await wait(400)
      await dialog.getByRole('combobox').click()
      await wait(900)
      await page.getByRole('option', { name: 'Technician', exact: true }).click()
      await expect(dialog.getByRole('combobox')).toHaveText('Technician')
      await wait(1000)
      await dialog.getByRole('button', { name: 'Cancel' }).hover()
      await wait(500)
      await dialog.getByRole('button', { name: 'Cancel' }).click()
      await expect(dialog).toBeHidden()
      await wait(2000)
    },
  },
  // Serves onboarding state for a new account so the dashboard checklist shows.
  'next-steps': {
    path: '/dashboard',
    reset: resetFirstRun,
    disclosure: 'Checklist shown as for a new account',
    ready: async (page, ctx) => {
      await page.unroute('**/api/v1/me/onboarding')
      await page.route('**/api/v1/me/onboarding', async (route) => {
        if (route.request().method() !== 'GET') return route.continue()
        await route.fulfill({
          json: {
            ok: true,
            data: {
              promptAnsweredAt: ctx.now,
              checklistHiddenAt: null,
              dismissedAt: null,
              completedSteps: [],
            },
          },
        })
      })
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
      await expect(page.getByText('Finish setting up', { exact: true })).toBeVisible({
        timeout: 60000,
      })
    },
    act: async (page) => {
      await wait(3000)
      for (const step of [
        'Record or upload audio',
        'Create a SOAP template',
        'Send a discharge',
        'Meet your inbox',
      ]) {
        // Titles carry a visually hidden "Not started: " prefix.
        await page.getByText(new RegExp(`${step}$`)).hover()
        await wait(1300)
      }
      await page.getByRole('link', { name: /^Docs for Record or upload audio/ }).hover()
      await wait(3500)
    },
  },
  // Section locks (episode 12): each shot restores the reserved tutorial note,
  // including its section state, so every take starts from the unlocked draft.
  'locks-review': {
    path: encounter(),
    reset: resetNote,
    disclosure: 'Example draft',
    ready: sectionCardsReady,
    act: async (page) => {
      await wait(7000)
      for (const control of ['edit', 'lock', 'regenerate']) {
        await page.getByTestId(`section-${control}-objective`).hover()
        await wait(2000)
      }
    },
  },
  'locks-edit': {
    path: encounter(),
    reset: resetNote,
    restore: resetNote,
    disclosure: 'Example draft',
    ready: sectionCardsReady,
    act: async (page) => {
      await wait(2500)
      await correctWeight(page)
      await wait(3500)
      await page.getByTestId('section-unlock-objective').hover()
      await wait(3000)
    },
  },
  // Starts from the saved correction (made in `ready`, before the in-point).
  'locks-regenerate': {
    path: encounter(),
    reset: resetNote,
    restore: resetNote,
    disclosure: 'Example draft · rewrite simulated',
    setup: (page) => installPlanRewriteFixture(page),
    ready: async (page, ctx) => {
      await sectionCardsReady(page)
      await correctWeight(page, { paced: false })
      // Compile the route so the filmed request isn't held up by the dev server.
      const warm = await page.request.post(
        `${ctx.baseURL}/api/v1/transcriptions/${MOCHI}/soap-notes/${TUTORIAL_NOTE}/sections/missing/regenerate`,
        { data: {} },
      )
      if (warm.status() !== 404) throw Error('Unexpected section regenerate warm-up response')
      await page.mouse.move(24, 14)
    },
    act: async (page) => {
      await wait(1500)
      await page.getByTestId('section-unlock-objective').hover()
      await wait(3000)
      await card(page, 'plan').evaluate((element) =>
        element.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      )
      await wait(1500)
      await point(page.getByTestId('section-regenerate-plan'))
      const instructions = page.getByTestId('section-regenerate-instructions-plan')
      await expect(instructions).toBeVisible()
      await wait(500)
      await instructions.pressSequentially(planInstruction, { delay: 70 })
      await wait(800)
      await point(page.getByTestId('section-regenerate-submit-plan'))
      await expect(page.getByTestId('section-proposal-plan')).toBeVisible({ timeout: 30000 })
      await wait(1200)
      // The highlighted rewrite opens below the crossed-out text; bring both into view.
      await card(page, 'plan').evaluate((element) =>
        element.scrollIntoView({ behavior: 'smooth', block: 'end' }),
      )
      await wait(5000)
      await point(page.getByTestId('section-proposal-plan-accept'))
      await expect(page.getByTestId('section-proposal-plan')).toHaveCount(0, { timeout: 30000 })
      // The cards reflow under the pointer; keep it off the next card's buttons.
      await page.mouse.move(520, 860, { steps: 12 })
      await expect(card(page, 'plan')).toContainText(lockedByAvery)
      await wait(3000)
    },
  },
  'follow-up': {
    path: '/messages',
    ready: async (page) => {
      await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible()
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
        { timeout: 60000 },
      )
      const tip = page.getByRole('button', { name: 'Got it', exact: true })
      if (await tip.isVisible()) await tip.click()
    },
    act: async (page) => {
      await expect(page.getByTestId('conversation-subject')).toHaveText(
        'Mochi is eating normally again',
      )
      const reply = page.getByRole('button', { name: 'Reply', exact: true })
      if (await reply.count()) await reply.first().click()
    },
  },
  ...dentalShots,
}
