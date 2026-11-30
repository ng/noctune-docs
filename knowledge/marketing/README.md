---
type: Runbook
title: Reusable noctune marketing assets
description: Guidance for reusable noctune marketing assets.
---

# Reusable noctune marketing assets

This folder belongs in noctune-docs because it reuses the tutorial capture fixtures
and rendering tools. It contains upload-ready artwork, official brand sources, and
reproducible layouts. These files are not automatically published to the docs site
or social accounts.

## Upload files

| File in `exports/`                             | Use                                              | Dimensions |
| ---------------------------------------------- | ------------------------------------------------ | ---------- |
| `noctune-vetsoftwarehub-hero-1200x630.png`     | VetSoftwareHub listing hero                      | 1200 × 630 |
| `noctune-linkedin-workflow-cover-1512x256.png` | Preferred LinkedIn Page cover; readable workflow | 1512 × 256 |
| `noctune-linkedin-cover-1512x256.png`          | LinkedIn Page cover                              | 1512 × 256 |
| `noctune-linkedin-logo-400x400.png`            | LinkedIn Page logo; dark artwork on pale sage    | 400 × 400  |
| `noctune-linkedin-logo-white-400x400.png`      | Alternate Page logo; white artwork on dark blue  | 400 × 400  |

All exports are PNGs below 3 MB. LinkedIn dimensions follow the user-supplied
September 28, 2026 specification screenshot. Recheck the destination's current
requirements before a future campaign. The VetSoftwareHub hero follows its 1200 × 630 listing preview, not the wider
editor viewport. The earlier 1600 × 728 draft clipped when the preview used cover-fit.
Keep the full image in each corresponding uploader and inspect its actual preview.
The supplied LinkedIn Page-info preview crops the cover to a much shallower center
strip. Its dedicated layout therefore keeps all foreground artwork within approximately
y=65–192 of the 256-pixel canvas. Inspect both the full cover and a centered 144-pixel
crop after changes; do not enlarge device mockups beyond this band. Keep the text
block at x=320 or farther right so the overlaid LinkedIn Page logo cannot cover
the subtitle in the full Page view.

## Regenerate

```sh
pnpm marketing:render
```

Requires installed dependencies and materialized Git LFS files (`git lfs pull`).
No API keys, capture database, or files from another checkout are needed. An optional
output directory can be passed directly to `node scripts/marketing/render-assets.mjs`.
The renderer checks source hashes, output dimensions, and the 3 MB ceiling, and writes
an export manifest. Inspect the resulting images after every layout or source change.
Run `pnpm check` before committing. Keep raster sources and exports in Git LFS.

## Design and source rules

- Omit the repeated horizontal logo from both the VetSoftwareHub hero and LinkedIn
  cover; the separate listing/Page logo already includes the wordmark. The square uses the complete official
  stacked artwork, including the wordmark. Preserve its proportions, spacing, and
  color; do not reconstruct it from separate owl and text crops.
- Square artwork is 300 pixels wide and centered on a 400 × 400 canvas, leaving
  50 pixels of padding on each side of the wordmark.
- Hero and cover layouts are separate SVG templates in `templates/`. They embed the
  untouched web and iOS captures at render time. Resize proportionally, and clip the
  phone screen to its rounded frame so square capture corners cannot protrude.
- The phone sits slightly below the browser with a soft shadow. In the VetSoftwareHub hero,
  all foreground artwork has at least 90 pixels of edge padding; keep important content
  within the listing crop's safe area. Do not assume that crop applies to LinkedIn.
- Keep the sage background and dark brand colors. Use the supplied
  official App Store badge from `public/app-store-badge.svg` without redrawing,
  recoloring, or stretching it.
- Web review shows the SOAP note, highlighted citation, transcript, and playback.
  iOS shows the actual recording screen. Use fictional fixtures only; do not retouch
  product text, invent controls, or generate substitute product UI.
- `source/manifest.json` records the source hashes, capture revisions, and native
  frame timestamp. To replace a capture, use the documented tutorial capture workflow,
  visually verify it, then update the source and provenance together. Preserve the
  original raw footage outside Git as described in the tutorial workflow.

## Dental charts (early preview)

Reusable images for an email to a vet, a social post or a slide, each labelled **Early preview**
and saying the chart comes from a sample dictation read by a synthetic voice:

| File in `exports/`                               | Shows                                       | Dimensions  |
| ------------------------------------------------ | ------------------------------------------- | ----------- |
| `noctune-dental-charts-dog-1200x630.png`         | Murphy's canine chart in a browser frame    | 1200 × 630  |
| `noctune-dental-charts-cat-1200x630.png`         | Tigger's feline chart in a browser frame    | 1200 × 630  |
| `noctune-dental-charts-dog-and-cat-1200x630.png` | The dog and cat charts side by side         | 1200 × 630  |
| `noctune-dental-charts-compare-1200x630.png`     | A crop of Tigger's chart compared with 2025 | 1200 × 630  |
| `noctune-dental-charts-slide-1920x1080.png`      | Dog and cat side by side, for a slide       | 1920 × 1080 |

The templates are `templates/dental-*.svg`. Their sources are the browser PNG originals of the
verified dental captures (`capture/manifest.json`, `dental-*`), so they come only from the real UI.
Until those sources are recorded, `pnpm marketing:render` skips the dental exports and says so.
After `pnpm screenshots:update` has produced and verified the dental captures:

```sh
node scripts/export-linkedin-screenshots.mjs marketing/source/dental \
  dental-chart-dog dental-chart-cat dental-compare-cat
```

Then add a `dental` entry to `source/manifest.json` with each file's SHA-256 (`shasum -a 256
marketing/source/dental/*.png`), the Core commit the captures came from, and, if the default crop
does not frame the comparison well, `compareCrop` (an SVG viewBox in the 1600 × 900 capture's
pixels, such as `"320 0 1280 720"`):

```json
"dental": {
  "captures": "capture/manifest.json dental-chart-dog, dental-chart-cat, dental-compare-cat",
  "coreCommit": "<Core commit of the capture>",
  "fixture": "Dental samples in the capture user's personal workspace; invented dictations, synthetic voices",
  "sha256": { "dental-chart-dog.png": "…", "dental-chart-cat.png": "…", "dental-compare-cat.png": "…" }
}
```

Run `pnpm marketing:render` and inspect each dental export. The export script refuses an original
that doesn't re-encode to the committed WebP, so only verified captures can be used.

[`dental-charts-one-pager.md`](dental-charts-one-pager.md) is a one-page introduction to forward
to a veterinarian, with ten captures, a placeholder for the video link, and the questions we want
answered. Replace the video placeholder once the episode is published.

### Social squares and flyer

`scripts/marketing/render-dental-social.mjs` renders the dental posts and flyer into
`exports/dental/`, each in two variants: `-preview` (an **In preview** chip above the headline) and
`-try-now` (a **New** chip and "Try it now", for once dental charting is on for everyone).

| File in `exports/dental/`                    | Headline                                | Dimensions  |
| -------------------------------------------- | --------------------------------------- | ----------- |
| `noctune-dental-social-dog-<variant>.png`    | You say the teeth. noctune charts them. | 2160 × 2160 |
| `noctune-dental-social-cat-<variant>.png`    | Resorption, staged and charted.         | 2160 × 2160 |
| `noctune-dental-social-review-<variant>.png` | Not sure? It asks.                      | 2160 × 2160 |
| `noctune-dental-flyer-<variant>.png`         | You say the teeth. noctune charts them. | 2400 wide   |

Their product images are parts of the real UI at twice the pixel density, written to
`.capture/marketing/dental/` by the `dental charts — marketing sources` tests in
`capture/dental-authenticated.spec.ts` (run with `pnpm screenshots:update --grep "dental charts"`).
To refresh them, copy the files the layouts use into `source/dental/social/`, look at each one,
then record their SHA-256 and the Core commit under `dentalSocial` in `source/manifest.json`. The
renderer refuses a source whose hash doesn't match. It crops and scales the sources but never
draws over them; the type is Roboto, vendored in `fonts/roboto/` under the SIL Open Font License.

```sh
node scripts/marketing/render-dental-social.mjs
```

See [tutorial tooling](../tutorials/README.md) for capture and video generation.
The original source SVG templates use asset placeholders; standalone SVGs containing
embedded raster data are intentionally not checked in. The PNG exports are the files
to upload.

The workflow cover uses simple instructional icons and large Record → Review → Send
labels, rather than miniaturized app screens. Keep the detailed product UI in the
VetSoftwareHub hero and gallery. This is an illustrated workflow, not a product
screenshot. Both LinkedIn variants preserve the central crop band and Page-logo
exclusion area.
