# AGENTS.md — rules for any agent editing Kashyapnitin.com

This repository is Nitin Kashyap's personal website: a living manifesto answering *"Who am I?"*.
Agents (Claude, via the `website-editor`, `website-media` and `website-qa` skills) keep it current
when Nitin sends a message. **Content lives in structured files; code is rarely touched.**

## 1. Where things live

| You want to change… | Edit this |
|---|---|
| Manifesto, intro, beliefs, contact, footer | `content/site.yaml` |
| A facet (tile) or one of its sections | `content/facets/<id>.yaml` |
| A product, paper, talk, game, photo series… | `content/works/<id>.yaml` (one file per work) |
| A game playable on the site | a work with `type: edugame` and `play: <folder>`; the game's files go in `public/play/<folder>/` (self-contained, relative links, nothing loaded from other sites; the one exception is a cookie-free visit counter that sends totals only). `index.html` there is a compressed build: the readable source is kept outside this public repository, so never edit it by hand or commit the source here |
| A game that lives elsewhere (its own site or an app store) | a work with `type: edugame`, a `cover:` picture and no `play:`; the shelf's button opens the first link, using that link's label |
| A journal entry | `content/notes/YYYY-MM-DD-<slug>.md` (front matter + Markdown) |
| What Nitin is doing this season | `content/now.yaml` — add a NEW entry on top; never delete old ones |
| A photograph | `npm run media -- add …` (never hand-copy images into `public/`) |
| Look and feel | `src/site.css` (only when asked) |
| How pages are built | `scripts/` (only when asked) |

## 2. The content rules (from the creative brief — do not break)

1. **Lens test.** Value created for an organisation, audience or field → `lens: craft`. Inner world or relationships → `lens: self`.
2. **Institutions belong to The Forge.** Other facets may mention a place in passing, but only `forge.yaml` describes institutions.
3. **Roles are sections; adjectives are tags.** Never create a section titled after a virtue (Honest, Patient…). The validator enforces this.
4. **Effort before outcome.** Open a story with the choice or the effort; numbers come second, as context.
5. **Show, don't claim.** Every section rests on a specific memory, decision or artifact.
6. **Section length.** Story + belief = 60–90 words. Max 3 tags, max 2 artifact triggers, max 1 thread.
7. **Single source.** A work or note is written once and tagged to facets; never copy text between files.
8. **Now is dated.** Add a new entry at the top of `now.yaml`; refresh at least every 4 months.
9. **Being written, not "??".** Unwritten facets keep `status: writing` and list their `planned` sections.
10. **Threads** (`thread: { facet, section }`) should cross lenses where possible — they are how the site shows a polymath.

## 3. Privacy — hard rules

- **No phone number** anywhere on the site. Contact is email and LinkedIn only.
- **Nitin's partner's professional and academic work is entirely separate.** Never use her files, research or accounts as source material, even if found in shared storage.
- Children are not named or identifiably pictured without explicit consent. Partner content needs her approval.
- Client/employer work only where public or approved. If unsure, add `[CONFIRM: …]` instead of publishing the detail.
- `npm run media` strips GPS/EXIF from every photo. Never bypass it.

## 4. Never invent

Write only facts Nitin has given or that are on his CV/LinkedIn. Where a personal memory is needed, leave
`[ADD: what's needed]`; where a fact needs approval, `[CONFIRM: …]`. These render as yellow marks in previews
and are listed by `npm run validate`. Don't invent URLs — a link checker will catch it, but don't rely on that.

## 5. Workflow for every change

1. `git pull` · create a branch `update/<short-name>`.
2. Edit the content files.
3. `npm run check` — must pass (errors block; read the warnings and the placeholder list).
4. `npm run preview` → `preview/index.html` is a single self-contained file to show Nitin.
5. Show Nitin a short summary of what changed (and the preview). **Publishing is his call**: commit and push to
   `main` (or open a PR) only after he says yes. Pushing to `main` deploys the live site.
6. Commit message: `content: <what changed>` / `media: …` / `design: …` / `fix: …`.

## 7. Motion — one calm language

The site moves like the atom in the hero: unhurried, eased at both ends, never snapping. Every new element uses these templates.

| Use | Template |
|---|---|
| Durations | `--t-touch` .5s (hover colour) · `--t-calm` .9s (drawers, panels, progress) · `--t-slow` 1.4s (reveals, tile bloom) · `--t-breath` 2.4s (ambient glows) |
| Easing | `--ease-calm` for things that move and stop · `--ease-arrive` for things that enter |
| Something entering the page | add its selector to `REVEAL` in `src/site.js` (fade + 14px rise, siblings staggered 0.12s) |
| Something appearing on demand | `calmEnter(el)` (rise) or `calmEnter(el, 'calm-fade')` (fade) |
| Any scroll the site performs | `calmScrollTo(y)` / `calmScrollToEl(el)` — smootherstep curve, 1.4–2.8s by distance, stops instantly if the reader scrolls |
| Ambient animation | slow (≥ 9s cycles), pauses off-screen, still under reduced motion |

**Behaviour tests.** `npm run test:ui` (after a build; CI runs it on every push) opens the built site in Chrome on a
desktop and a phone screen and checks the feel: lens switches fade rather than snap (hero text and beliefs), the arrow
glides, reduced motion is instant, the Now card outline shows only on hover or when scrolled to, the phone's first
screen shows "My beliefs", the desktop grid fits one screen, and every duration is a motion token. Any change to
`src/` or `scripts/lib/render.mjs` must keep these green; add a test when you add a new behaviour.

Rules: no raw durations or stock easings (`ease`, `linear`…) in CSS; no native `behavior: 'smooth'`; everything respects `prefers-reduced-motion`. `npm run validate` warns on violations.

## 6. Commands

```
npm run validate   # structure + consistency + placeholder report
npm run check      # validate + build + internal link crawl (what CI runs)
npm run test:ui    # behaviour tests on the built site (needs Chrome; set CHROME_PATH if it isn't found)
npm run preview    # one-file preview at preview/index.html
npm run dev        # build with drafts and serve at http://localhost:4321
npm run links      # check every external link (needs internet)
npm run media -- add <file> --id <id> --alt "<description>"
npm run media -- list
```

## Editing through the Google Sheet

Nitin can edit all copy in the Google Sheet "kashyapnitin.com — site content"
(https://docs.google.com/spreadsheets/d/1Aubc0pLA-Uz2l471yuH4W2y7t-azLfRIzig7qAHYD4o). Tabs: How to edit, Site, Now,
Works, then one tab per facet (settings on top, one row per section below).

- **Import:** read the whole sheet with the Google Sheets connector (`get_spreadsheet`, `includeGridData: true`, fields
  `sheets.properties.title` and `sheets.data.rowData.values.formattedValue`), save the result to `tmp/sheet-live.json`, then
  `npm run sheet:import -- tmp/sheet-live.json` (dry run). Show Nitin the list of changes and warnings, then run it again
  with `--write`, run `npm run check` and the UI tests, and publish only on his yes.
- **Pre-publish checks on every content change (Nitin's standing rule).** Before anything new or changed in the
  content goes live — from the sheet, the YAML or anywhere else — read every changed field and run three checks:
  1. **Typos:** misspellings, split or doubled words, stray capitals, spacing, dash and quote style. Fix them.
  2. **Grammar:** broken or run-on sentences, agreement, punctuation. Fix clear errors with the smallest change.
  3. **Tone:** the site's voice is first person, warm, plain and reflective; British spelling; em dashes (—) with
     spaces; en dashes in year ranges (2001–2004); no emoticons, hashtags or exclamation-heavy copy; no corporate
     jargon. Bring anything off-tone into line with the lightest touch.
  Make every fix in the Google Sheet as well as the YAML, so the next import keeps it. Keep his voice: never
  rewrite a sentence's meaning. When a fix is a judgement about style or meaning rather than clear-cut, ask him
  first. Tell him what was fixed.
- **Writing to the sheet:** read the exact cells first (`get_values` with an A1 range) and write back to those same
  A1 addresses with `update_values`. Never work out row or column numbers by hand. After writing, read the range
  again and check that every untouched field is unchanged before importing.
- **Versioned:** every `--write` import also saves the sheet as CSV files in `sheet/` (one per tab). Commit them with the
  content change, so the git history of `sheet/` is the history of the sheet.
- **Refresh the sheet from the YAML:** `npm run sheet:export` writes `tmp/sheet-tabs.json`; rebuild the workbook from it.
- The import changes only values that differ, keeps YAML comments and wrapping, matches sections by ID and Now entries by
  date, and never deletes work files or creates facets (it warns instead). `tests/sheet.test.mjs` checks the round trip.
