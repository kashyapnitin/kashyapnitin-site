# Kashyapnitin.com

*A catalyst of the possible in the impossible.* — Nitin Kashyap's personal website: a living manifesto, continuously updated, never finished.

## How it works

```
content/            ← everything you'd ever want to change (YAML + Markdown)
  site.yaml         manifesto, intro, beliefs, contact, footer
  facets/*.yaml     12 facets across two lenses (Craft & Career · Soul & Self)
  works/*.yaml      products, papers, talks, games, photo series…
  notes/*.md        the journal
  now.yaml          what I'm doing this season (dated, newest first)
media/              original photos + library.yaml (alt text, credits)
public/             files copied as-is (generated images, CV, CNAME)
src/                site.css + site.js (design and interactions)
scripts/            build, validate, link checks, media pipeline
AGENTS.md           the rules every agent follows when editing
```

No framework: a ~400-line generator turns `content/` into static HTML. It can output either a real multi-page site (`dist/`) or a single self-contained preview file (`preview/index.html`).

## Quick start

```bash
npm install
npm run dev        # http://localhost:4321
npm run check      # what CI runs
```

## Publishing

Push to `main` → GitHub Actions validates, builds and deploys to GitHub Pages.
A weekly workflow checks every external link and opens an issue if anything is broken or stale.

**First-time setup:** in the repo's *Settings → Pages*, set *Source* to **GitHub Actions**. To use the domain, add `kashyapnitin.com` under *Custom domain* and point your DNS at GitHub Pages (`public/CNAME` is already in place). If you serve from `username.github.io/repo-name/` instead, set `base: /repo-name/` in `content/site.yaml`.

## Updating by message

Ask Claude (with the `website-editor` skill) things like *"Add a Now update: …"*, *"New work: …"*, *"Here's the story for Builder → Engineer: …"*. It edits the content files, runs the checks, shows you a preview, and pushes only when you say so.
