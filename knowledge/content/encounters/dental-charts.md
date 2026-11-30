---
title: Dental Charts (early preview)
type: User Guide
description: Get a per-tooth dental chart from a dictated dog or cat dental exam, then read, edit, review, confirm, compare, download, and email it. Early preview.
keywords:
  - dental chart
  - dental charting
  - COHAT
  - Triadan
  - AVDC
  - tooth resorption
  - periodontal
  - tooth notes
  - early preview
sources:
  - id: core-guide
    resource: https://github.com/ng/noctune-core/blob/94049ec5/docs/dental-charting-guide.md
  - id: core-panel
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartPanel.tsx
  - id: core-header
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartHeader.tsx
  - id: core-drawer
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/upload/DentalChartChoice.tsx
  - id: core-callouts
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartCallouts.tsx
  - id: core-notes
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartNotes.tsx
  - id: core-legend
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartLegend.tsx
  - id: core-review-banner
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalReviewBanner.tsx
  - id: core-tooth-editor
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalToothEditor.tsx
  - id: core-located-findings
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalLocatedFindings.tsx
  - id: core-avdc-codes
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/lib/dental/avdc-codes.ts
  - id: core-export
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalChartExportMenu.tsx
  - id: core-export-rows
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/lib/dental/export/callout-rows.ts
  - id: core-view-params
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/hooks/useEncounterViewParams.ts
  - id: core-email
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/email/DischargeEmailModal.tsx
  - id: core-sample-dialog
    resource: https://github.com/ng/noctune-core/blob/94049ec5/src/components/dental/DentalSampleChartDialog.tsx
---

# Dental charts

> **Early preview.** Dental charting is new and still changing. It covers **dogs and cats**,
> adult teeth only. Every chart is a **draft until you review and confirm it**. The charts on
> this page come from invented sample dictations read by synthetic voices, about fictional
> patients.

When you dictate a dental exam (COHAT), noctune can build a dental chart beside the note: a
drawing of the dog's or cat's mouth with every tooth on its own line beside it, written in the
abbreviations you'd use on paper, and a short summary. noctune marks what it is unsure of instead
of guessing, and you can play back the moment each tooth was dictated.

This page describes the web app. A chart costs no extra credits.

## Get a chart

There are four ways to get one.

- **Dental Procedure template.** Choose **Dental Procedure** as the SOAP template in the New
  Encounter drawer. A **Dental chart** chip appears under the template pickers, and the chart is
  built after the note. Recordings made in the iPhone and Android apps with this template get
  the same chart.
- **Add it in the drawer.** With any other template, click **Add** under the template pickers
  and choose **Dental chart**. To leave the chart out of one encounter, remove the chip.
- **Add dental chart.** On a finished encounter without a chart, open **More actions** (the `⋯`
  button in the encounter header) and choose **Add dental chart**. If the patient isn't a dog or
  a cat, or the encounter has no patient, noctune first asks **Chart as a dog or a cat?** Building
  the chart from the recording can take a minute or two. The **Dental Chart** tab shows a loading
  state, then fills in by itself.
- **Accept the suggestion.** If you didn't ask for a chart but the recording gives findings for
  specific, named teeth, the encounter shows "This recording includes a dental exam. Add a dental
  chart?" Click **Add dental chart**, or close the prompt. A closed prompt doesn't come back.
  General remarks such as "teeth look good" or "mild tartar" don't trigger it.

When you add a dental chart in the New Encounter drawer for a patient that isn't a dog or a cat,
you can pick **Dog** or **Cat** there. It's optional.

![New Encounter drawer for Murphy with the Dental Procedure template chosen and a Dental chart chip below the template pickers, reading Charted from the recording, for dogs and cats](https://docs.noctune.ai/screenshots/encounters/dental/new-encounter-chip.webp)

![Oscar's encounter with the prompt This recording includes a dental exam. Add a dental chart? and an Add dental chart button](https://docs.noctune.ai/screenshots/encounters/dental/suggestion.webp)

![Smokey's finished encounter with the More actions menu open on Add dental chart, A tooth chart from this recording, and the New: dental charts from your dictation card below the encounter header](https://docs.noctune.ai/screenshots/encounters/dental/add-menu.webp)

### See a sample chart first

On a finished dog or cat encounter that has no chart, the encounter page shows a small card, "New:
dental charts from your dictation", marked **Early preview**. **See a sample chart** opens a
read-only chart of a fictional dog (Otis, a pug) or cat (Tigger, a domestic shorthair). Switch
between them with **Dog** and **Cat**, and select a tooth to hear the part of the sample
dictation it came from.

Opening the sample keeps the card. Close the card with its `×` button ("Dismiss, don't show
again") and it doesn't come back for your account, on any device. The card doesn't appear while a
suggestion is showing, once the encounter has a chart, or for other species.

![The Sample dental chart window, marked Early preview, with Dog selected and Cat beside it: the canine chart of Otis, a fictional pug, made from a sample dictation](https://docs.noctune.ai/screenshots/encounters/dental/sample-dog.webp)

If you see no **Dental chart** chip, **Add**, **More actions** menu, or sample-chart card, dental
charting isn't switched on yet. A chart an encounter already has stays readable either way.

If the browser closes during a recording, the recovered recording uses the template's choice. A
chip you added by hand isn't kept (use **Add dental chart** afterwards), and a chip you removed
from the Dental Procedure template comes back.

## Read the chart

The **Dental Chart** tab sits next to **SOAP** and **Discharge Notes**. From top to bottom:

- **Status bar.** "Draft: not yet confirmed", or **Confirmed** with who confirmed it and when. An
  edited draft also says who last edited it. The bar holds **Download**, **Confirm Chart**, and
  a **More chart actions** menu (`⋯`) with **Change to cat chart** (or **Change to dog chart**),
  and **Regenerate chart** in full screen.
- **Review banner**, when something needs checking. See [Review flags](#review-flags).
- **Summary.** Oral exam, occlusion, radiographs, anaesthesia, procedure notes, and home care, as
  dictated, or the sections your template lists instead (see
  [Choose the summary's sections](#choose-the-summarys-sections)). A section with nothing
  dictated reads "Not recorded". Click **Edit** to change the text.
- **The chart.** The upper jaw sits above the lower jaw, and the **patient's** right is on the
  left of the drawing, as on a standard dental chart. Every tooth has a line of its own beside
  the mouth, its Triadan number at the outside edge, and a leader that runs in to the tooth. See
  [Tooth lines](#tooth-lines).
- **Tooth notes**, if any: longer findings, written once under the chart. See
  [Tooth notes](#tooth-notes).
- **Legend.**
- **Located findings**, if any: a card for each tooth with a finding on a part of it, showing
  that tooth from the side with the finding marked. See [Located findings](#located-findings).
- **Unplaced findings**, if any: things said in the recording that couldn't be matched to a
  tooth on this chart. For example, no tooth number was heard, or the number doesn't exist for
  the species, such as 105 on a cat.

![Murphy's canine dental chart in draft: the review banner reads 3 teeth need review, and below it every tooth from 101 to 110 and 201 to 210 has a line beside the mouth in abbreviations such as CI 2 · GI 1 · probing 3 mm, with amber Review marks on 104 and 208](https://docs.noctune.ai/screenshots/encounters/dental/chart-dog.webp)

![Tigger's feline dental chart with a line for every tooth beside the mouth, tooth resorption findings in AVDC codes, and extracted teeth crossed out on the drawing](https://docs.noctune.ai/screenshots/encounters/dental/chart-cat.webp)

### Tooth lines

Each line reads what was said about that tooth in the usual abbreviations, so a full mouth fits
on one screen:

| On the line          | Means                                                    |
| -------------------- | -------------------------------------------------------- |
| `CI 2` · `GI 1`      | Calculus and gingivitis index                            |
| `M2` · `F2` · `PD3`  | Mobility, furcation, and periodontal stage               |
| `probing 6 mm`       | The deepest pocket, and where it was probed, if said     |
| `TR2`, `T/FX/CCF`, … | Findings, by their AVDC code                             |
| `XSS`, `RP/O`, …     | Treatments, by their AVDC code                           |
| `Extracted`          | The tooth's status, when it isn't simply present         |
| Amber `!` **Review** | The tooth is flagged; the reason is in the review banner |
| Teal note icon       | More was said than fits on the line; see its tooth note  |

Hover over a line to read it in words. Hover over a code to read it in words with its definition
from the AVDC nomenclature: on Murphy's 409, **T/FX/CCF** reads "Complicated crown fracture
(T/FX/CCF), distal cusp", then "Fracture of the crown that exposes the pulp".

Lines are drawn in grey, amber for a tooth that needs review, and teal for the tooth you have
open. When the chart has less than about 640 pixels of room, for example in a narrow window, the
teeth are listed beside the drawing by quadrant instead, with the same text.

![The pointer on T/FX/CCF in the line for Murphy's tooth 409, showing Complicated crown fracture with its AVDC definition, fracture of the crown that exposes the pulp](https://docs.noctune.ai/screenshots/encounters/dental/avdc-definition.webp)

### Tooth notes

A line holds one row of text. When everything said about a tooth doesn't fit, the line keeps its
codes (for example `Extracted · T/FX/CCF · XSS`), ends with a small teal note icon, and the rest
becomes a **tooth note** under the chart. A note is headed by chips for the teeth it applies to,
such as `106–108` `206–209`, so the same remark on several teeth is written once. Nothing on a
line is ever cut off with "…".

The notes are always under the chart. The side pane's **Tooth Notes** tab shows a second copy,
next to **Transcript**, **Messages**, and **Past Encounters**, so you can read them while you
scroll the mouth. Point at a line, and its note is outlined; point at a note, and the lines it
applies to light up. Click a single tooth's chip to open that tooth; while you **Select teeth**, a
chip for a run such as `106–108` selects every tooth in it.

![Murphy's chart scrolled to the tooth notes under the mouth, each headed by tooth chips, with the same notes as white cards in the Tooth Notes tab of the side pane](https://docs.noctune.ai/screenshots/encounters/dental/tooth-notes.webp)

### The legend

| Drawing                  | Meaning                                                  |
| ------------------------ | -------------------------------------------------------- |
| Pale outline             | Not charted: nothing was said about this tooth           |
| Solid outline            | Normal: you called it normal, or every score given was 0 |
| Dot on the tooth         | Other findings; read the tooth's line                    |
| Red ring at the gum line | Gingivitis 1 to 3, stronger per grade                    |
| Tan fill                 | Calculus 1 to 3, darker per grade                        |
| Jagged line              | Fracture; a red mark means the pulp is exposed           |
| Notch                    | Tooth resorption                                         |
| Dashed outline           | Missing                                                  |
| Cross                    | Extracted                                                |
| Faded, single slash      | Crown amputated: the crown removed, the roots left       |
| Amber marker             | Needs review                                             |

Colour is never the only signal: every state is also written on the tooth's line. A tooth with no
entry wasn't charted. noctune never marks a tooth normal unless you said so. If you said
"everything else is normal", a **Remaining teeth normal** chip appears and the uncharted teeth draw
as normal. Remove the chip if that isn't right.

### Located findings

Below the legend, teeth with a finding on a particular part of the tooth get a card with a side
view of that tooth. A finding sits where you said: crown tip, crown, furcation, or a root.
Fractures, tooth resorption, and periapical lesions get a card even when nobody said where, drawn
at their usual place.

A pocket deeper than normal is a pin at the gum line: solid over the mesial root, the middle, or
the distal root for mesiobuccal, buccal, and distobuccal; hollow at the same place for a lingual
or palatal position, because the far side can't be seen from the cheek; and a dashed band when no
position was said. A dashed mark is a default position: each card says what wasn't recorded, such
as "part of crown not recorded", "which root not recorded", or "site not recorded". Hover over a
card to read the AVDC definition of each code on it. Click a card to open its tooth.

![The Located findings cards on Tigger's feline chart below the legend: 108, crown amputated with stage 3 resorption, drawn from the side with its crown removed, and 407 and 409 with resorption at a site that was not recorded, marked dashed](https://docs.noctune.ai/screenshots/encounters/dental/located-findings.webp)

## Open a tooth

Click a tooth, its line, or its located-findings card. The tooth opens in a tab of its own in the
side pane, named by its number (for example **208**), so the chart stays in view beside it. In a
narrow window it covers the page instead.

- The header names the tooth, with arrows to the previous and next tooth. Clicking another tooth
  on the chart moves to that one.
- The first thing said about the tooth is shown as a quote, with its time in the recording and a
  play button. Press it to play from where the tooth was dictated, and again to pause. **1 more
  quote** (or however many) shows the rest. The encounter's player and transcript follow along.
- You can switch to **Transcript** and back without losing your edit. The tooth's tab shows a dot
  while it has unsaved changes.

![Tooth 208 open in a side-pane tab beside Murphy's chart: the quote To await, calculus three, gingivitis three, buccal pocket seven millimetres with its time and a play button, the review flag with Correct and Incorrect, and the tooth's scores with a 7 mm pocket probed at Buccal](https://docs.noctune.ai/screenshots/encounters/dental/tooth-editor.webp)

### Edit a tooth

In the tooth's tab you can set:

- the status: **Present**, **Missing**, or under **Other**, extracted, unerupted, or retained root
- **Called normal**
- the calculus and gingivitis indices, mobility, furcation, and the periodontal stage
- the deepest probing depth, and, once a depth is entered, **Where it was probed**: one of six
  points, mesiobuccal, buccal, and distobuccal, plus the three lingual points on a lower tooth or
  the three palatal points on an upper one
- findings, from searchable AVDC codes, and **Where on the tooth** each one is, beside a side
  view of the tooth that shows where the mark lands
- treatments, from searchable AVDC codes (a code that isn't in the list is kept as you typed it)
- a note

Each code in the pickers shows its AVDC definition underneath. "Not said" means no value was
given; 0 is a real score. Clearing the depth clears where it was probed.

Treatments record what was done. Adding **X**, **XS**, or **XSS** marks the tooth extracted, and
removing it puts the status back. **CR/A · Crown amputation** keeps the tooth present, because the
roots stay, and draws it faded with a single slash. An older chart may say a tooth was extracted
or had a crown amputated with no treatment code behind it. The editor shows that under
**Treatments**, with **Clear** to remove it.

Click **Save**. Moving to another tooth, with the arrows or on the chart, saves what you changed
first, and stays put if a field needs fixing. **Cancel**, the tab's close button, and Escape leave
without saving; closing with unsaved changes asks first. **Remove entry** takes the tooth off the
chart, after asking first.

To change several teeth at once, click **Select teeth** and pick the teeth on the chart or on
their lines. A bar floats at the bottom of the chart with the count, **Edit selected**, **Remove
entries** (which asks first), and **Done**. Only the fields you change are applied to each tooth.
Findings and treatments you pick are added to each tooth rather than replacing what's there, and
a field that differs between the teeth starts blank.

If someone else saved the chart while you were editing, your save is refused, the chart reloads,
and noctune tells you it changed.

### Links, Back, and reload

The encounter's address says what you're looking at: the document (SOAP, Discharge Notes, or
Dental Chart), the side tab, and the open tooth, for example `?view=dental&tooth=208`. Send the
link to a colleague and it opens on the same tooth. The browser's **Back** closes an open tooth
and returns to the chart, and **Forward** reopens it. Back also returns to the tab you were on
before. If the tooth has unsaved changes, Back, leaving the chart, and reloading the page all ask
before anything is dropped.

## Review flags

noctune flags what it is unsure of instead of guessing:

- a tooth number it couldn't read, such as "one of four" for 104
- left and right that may be the speaker's rather than the patient's
- a score outside its scale, such as calculus 2.5
- a contradiction, such as a probing depth said without a site that is shallower than a site
  already probed
- a probing depth above normal with no periodontal finding

A flagged tooth has an amber marker on the drawing, and its line ends with an amber `!` and
**Review**. The review banner at the top of the chart says how many items need review, for
example "3 teeth need review", and shows one at a time: the tooth, its name, and why it was
flagged. It stays at the top while you scroll the chart; the arrow at its right folds it to one
line, and this browser remembers that.

- **Correct** says the tooth is right as charted and clears its flags.
- **Incorrect** opens the tooth with the value in doubt ringed. Change what's wrong and **Save**:
  that save clears the tooth's flags. Saving without changing anything leaves them open.
- The arrows step to the previous and next flagged item, and the dropdown between them (showing
  the tooth number, or **Unplaced**) lists every flagged item, for example "208 · Upper left fourth
  premolar". Stepping to a tooth opens it.
- A flagged tooth's tab shows each flag at the top ("Flagged for review: …") with the same
  **Correct** and **Incorrect**. **Correct** there also saves your changes. noctune records who
  reviewed the tooth and when, and the tab shows it.
- Each unplaced finding has its own **Mark reviewed**, **Remove**, and play buttons.

![Bruno's chart with the review banner reading 1 tooth needs review, 304 Lower left canine, explaining that the side was given from the speaker's view, with Correct and Incorrect beside it](https://docs.noctune.ai/screenshots/encounters/dental/review-banner.webp)

![Murphy's review banner with its dropdown open, listing the three flagged teeth by number and name, 104 Upper right canine, 204 Upper left canine, and 208 Upper left fourth premolar](https://docs.noctune.ai/screenshots/encounters/dental/review-list.webp)

## Confirm the chart

**Confirm Chart** records that you've checked the chart. It stays off while review flags are open,
for example "Resolve 3 review flags to confirm". You don't need to review teeth without flags one
by one. Any later edit, including one to the summary, turns the chart back into a draft, and it
needs confirming again.

![Otis's dental chart with the status bar reading Confirmed by Dr. Avery Morgan with the date and time](https://docs.noctune.ai/screenshots/encounters/dental/confirmed.webp)

## Compare with an earlier visit

When the patient has earlier charts, **Compare with** lists them by visit date. Pick one to see
what changed:

- teeth newly missing or extracted
- scores that got worse or better
- new findings
- teeth charted on only one of the two visits

A summary sits above the chart, and each changed tooth gets a marker, and its line says what
changed. A
score recorded now but not last time reads as newly recorded, not as worse. A graded finding that
changed stage, such as tooth resorption TR1 to TR3, reads as worse or better. You can keep editing
while comparing. **Stop comparing** clears it. Charts of the other species are listed but can't be
picked.

![Pepper's chart compared with her visit last October: a summary of teeth that are worse, better, new, or newly extracted above the chart, and change markers on those teeth](https://docs.noctune.ai/screenshots/encounters/dental/compare-dog.webp)

![Tigger's chart compared with her visit a year earlier: resorption that progressed and a newly extracted tooth are marked, with a summary above the chart](https://docs.noctune.ai/screenshots/encounters/dental/compare-cat.webp)

In **Past Encounters**, encounters with a dental chart carry a **Dental chart** tag.

## Regenerate, or change dog and cat

**Regenerate** at the top of the encounter opens a menu with **Regenerate note** and **Regenerate
dental chart**, which builds a new chart from the recording. The menu says what the new chart
replaces: a confirmed chart, your edits, or both. If the chart has been edited or confirmed,
noctune asks first, because your edits won't carry over and the new chart needs confirming. The
current chart stays as it is while the new one is built, and the Dental Chart tab says "We are
regenerating the chart." If you save an edit before it finishes, your edit wins and the new chart
is discarded. In full screen, which hides the encounter's buttons, **Regenerate chart** is in the
chart's **More chart actions** menu (`⋯`).

noctune takes the species from the patient record, because it's rarely said in the recording.
When the patient record gives no dog or cat (another species, or no patient) and you haven't
chosen, noctune uses the species the note picked up from the recording, if you said it, and the
chart says so, for example "Charted as a cat from the recording". You can choose instead:

- **At upload.** When you add a dental chart in the New Encounter drawer for a patient that isn't
  a dog or a cat, pick **Dog** or **Cat** there.
- **No patient, or not a dog or cat.** The Dental Chart tab explains why no chart was built and
  offers **Chart as dog** and **Chart as cat**.
- **Wrong mouth.** On a ready chart, **Change to cat chart** (or **Change to dog chart**) in the
  **More chart actions** menu builds a new chart from the recording on the other mouth. noctune
  asks first if the chart has been edited or confirmed.

A species you chose stays chosen, and regenerating keeps it. If the patient record says
otherwise, the status bar says so, for example "Charted as a cat; the patient record says dog".

![Duchess, a horse: the Dental Chart tab says dental charts are available for dogs and cats only and offers Chart as dog and Chart as cat](https://docs.noctune.ai/screenshots/encounters/dental/species-choice.webp)

When the note is regenerated or audio is added, a chart nobody has edited or confirmed is rebuilt.
An edited or confirmed chart is kept, and you can regenerate it yourself. Added audio never starts
a chart the encounter didn't already have.

## Choose the summary's sections

A chart's summary has six sections unless its template says otherwise: oral exam, occlusion,
radiographs, anaesthesia, procedure notes, and home care. To change them, open **Templates**,
select your own copy of a template that makes a dental chart, and use **Summary sections** under
the editor. On a template you can't change, such as the built-in Dental Procedure template,
**Duplicate to change sections** makes your own copy.

- **Add** a heading by typing it and pressing comma or Enter. Pasting a list adds every item. A
  summary holds up to 12 sections, and a heading up to 40 characters.
- **Remove** a heading with its `×`. A built-in section you remove moves to **Not included**, one
  click from coming back. **Reset to the default six** restores the original list.
- **Rename, instruct, or reorder** by clicking a heading. You can add a one-line **Instruction for
  noctune**, for example "List each nerve block, the drug and the volume".
- **Save** the template. The preview beside the editor shows the headings in order.

The new list applies to charts made after you save. A chart that already exists keeps the headings
it was made with until you regenerate it. noctune writes under a heading only what was dictated
for it.

**Home care is special.** The discharge takes its home care from the Home care section, and it's
the only section on the client's copy of the chart. You can rename it and it still works. If you
remove it, neither includes home care from the chart, and the template editor says so.

## Download

**Download** offers a PDF or an image (PNG). Both are laid out like the chart on screen: one line
per tooth beside the mouth, with the patient's right on the left and a small "Patient's right" and
"Patient's left" over each side.

- **Every tooth has a line.** A tooth nobody mentioned gets its number over an empty line, ready
  to write on by hand. Lines print in a mid grey, dark enough to write on; a tooth that needs
  review keeps its amber line, and on your copy its reason stays on the line.
- **Nothing is cut.** A long reading wraps onto a second line and then sets smaller. If it still
  doesn't fit, the line ends "… (more below)", and the whole reading is written out under **More
  on these teeth** after the key.
- **The PDF** adds the noctune logo, the practice and patient header on every page, the key, and
  then the summary. A small chart and a short client report fit on one page.
- **Draft mark.** Until the chart is confirmed, both files carry a "Draft: not yet confirmed" mark
  drawn into them.

Files are named for the patient, species, and visit date, for example
`rex-canine-2026-11-25-dental-chart.pdf`.

**Copy as text**, in the same menu, copies the chart as plain text for pasting into a practice
system that can't take a picture: the summary, one line per charted tooth in codes (for example
`108: CI 3, GI 3, pocket 6 mm DP, T/FX/CCF crown tip`), the teeth not charted, and a last line
saying whether the chart is confirmed and how many teeth need review. Until the chart is
confirmed, the text starts with a DRAFT line.

![The Download menu on Murphy's draft chart with Download PDF, Download image, and Copy as text, which starts with a DRAFT line](https://docs.noctune.ai/screenshots/encounters/dental/download-menu.webp)

![The image downloaded from Murphy's draft chart: a line for every tooth on both sides of the mouth with its number at the outside edge, amber lines on flagged teeth, and the Draft: not yet confirmed mark](https://docs.noctune.ai/screenshots/encounters/dental/export-png.webp)

## Email the chart

**With a discharge.** In the discharge email window, tick **Attach dental chart (PDF)** to attach a
plain-language copy of the chart for the client, for example "broken tooth" instead of T/FX/CCF.
The client's copy shows no review reasons. The box is never ticked for you.

You can attach a chart before you confirm it. The window then says "This chart has not been
confirmed and will be sent marked as a draft", and how many teeth still need review if flags are
open. The client gets the PDF with a "Draft: not yet confirmed" mark on every page. Once the chart
is confirmed, it's attached without the mark.

![Send Discharge Notes window for Murphy with Attach dental chart (PDF) ticked and the note that the chart has not been confirmed, will be sent marked as a draft, and how many teeth still need review](https://docs.noctune.ai/screenshots/encounters/dental/discharge-attach.webp)

**With a SOAP note.** When you send the SOAP note (**Send Email**, then **Send SOAP note**), the
window also offers **Attach dental chart (PDF)**. This attaches the clinical chart, with scores and
AVDC codes. An unconfirmed chart is marked as a draft.

Either way, the chart goes to the **To** recipients. Bcc and automatic copy recipients get the
email without it unless you also tick **Also attach it for Bcc and copy recipients**. If the
patient's species no longer matches a chart built from the patient record, the option is off until
you regenerate it.

## Limits

- **Early preview.** Dental charting is new, and what you see may change.
- **Dogs and cats only.** Charts use a dog or a cat mouth. A patient of another species, or an
  encounter with no patient, gets no chart until you choose dog or cat or fix the patient.
- **Adult teeth only.** Deciduous (baby) teeth aren't drawn; anything said about them goes in a
  tooth's note.
- **No freehand drawing** on teeth.
- **Built after the recording ends**, not live.
- **Tooth numbers can be misheard.** Check flagged teeth and play back their quotes when something
  looks wrong.
- **A draft until you confirm it.** noctune doesn't decide anything clinical. Review the chart
  against the recording before you rely on it or send it.
