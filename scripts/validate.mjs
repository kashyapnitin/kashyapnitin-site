#!/usr/bin/env node
// Content validator — the site's "testing agent" for structure and consistency.
// Errors fail the build. Warnings are reported but don't block. "To do" lists open placeholders.
//   node scripts/validate.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, ROOT } from './lib/content.mjs';

const c = loadContent();
const errors = [], warnings = [], todos = [];
const err = (file, msg) => errors.push({ file, msg });
const warn = (file, msg) => warnings.push({ file, msg });

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const WORK_TYPES = ['product', 'project', 'game', 'edugame', 'paper', 'talk', 'essay', 'photos', 'painting', 'book', 'film'];
const WORK_STATUS = ['live', 'archived', 'in-progress'];
// Governance rule 3: sections are roles, never self-applied virtues.
const VIRTUES = ['honest', 'fair', 'patient', 'driven', 'self-assured', 'energetic', 'thoughtful', 'caring', 'considerate',
  'passionate', 'forgiving', 'compassionate', 'empathetic', 'curious', 'innovative', 'thankful', 'kind', 'humble'];
const words = (s) => String(s || '').replace(/\[(ADD|CONFIRM):[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length;
const scanTodos = (file, where, text) => {
  for (const m of String(text || '').matchAll(/\[(ADD|CONFIRM):\s?([^\]]*)\]/g)) todos.push({ file, where, kind: m[1], text: m[2] });
};

// ---------- site ----------
const s = c.site;
for (const k of ['name', 'manifesto', 'intro', 'beliefs', 'lenses', 'contact', 'footer']) if (!s[k]) err('content/site.yaml', `missing "${k}"`);
if (s.contact?.cv && !fs.existsSync(path.join(ROOT, 'public', s.contact.cv))) err('content/site.yaml', `contact.cv points to public/${s.contact.cv}, which doesn't exist`);
if (!s.contact?.cv) warn('content/site.yaml', 'No CV PDF yet (add one WITHOUT the phone number to public/ and set contact.cv)');
if (/\+?\d[\d\s-]{8,}\d/.test(JSON.stringify(s))) err('content/site.yaml', 'Looks like a phone number — the site must not publish one');
scanTodos('content/site.yaml', 'intro', s.intro);
if (s.beliefs && !Array.isArray(s.beliefs)) for (const l of ['craft', 'self']) {
  const b = s.beliefs[l] || [];
  if (b.length !== 3) warn('content/site.yaml', `beliefs.${l} has ${b.length} lines (aim for 3)`);
  b.forEach((x, i) => scanTodos('content/site.yaml', `beliefs.${l} #${i + 1}`, x));
}

// ---------- facets ----------
const facetIds = new Set();
const mediaIds = new Set(c.media.map((m) => m.id));
const workIds = new Set(c.works.map((w) => w.id));
for (const f of c.facets) {
  const F = f._file;
  if (!ID.test(f.id || '')) err(F, `bad id "${f.id}"`);
  if (facetIds.has(f.id)) err(F, `duplicate facet id "${f.id}"`);
  facetIds.add(f.id);
  if (!['craft', 'self'].includes(f.lens)) err(F, `lens must be craft or self`);
  if (!['published', 'writing'].includes(f.status)) err(F, `status must be published or writing`);
  if (!f.title || !f.subtitle) err(F, 'needs title and subtitle');
  if (f.subtitle && f.subtitle.split(/\s+/).length > 7) warn(F, `subtitle is ${f.subtitle.split(/\s+/).length} words (aim for 4–6)`);
  if (!HEX.test(f.tint || '')) err(F, `tint must be a #rrggbb colour`);
  if (f.image && !mediaIds.has(f.image)) err(F, `image "${f.image}" not in media/library.yaml`);
  if (f.status === 'published') {
    if (!f.sections.length) err(F, 'published facet has no sections');
    if (!f.image) warn(F, 'no tile photograph yet (placeholder art is shown)');
  }
  const secIds = new Set();
  f.sections.forEach((sec, i) => {
    const where = `${f.id} / ${sec.title || i + 1}`;
    if (!ID.test(sec.id || '')) err(F, `section ${i + 1}: bad id "${sec.id}"`);
    if (secIds.has(sec.id)) err(F, `duplicate section id "${sec.id}"`);
    secIds.add(sec.id);
    // a timeline entry may stand on its title, years and meta line until its story is written
    if (!sec.title || (!sec.story && f.layout !== 'timeline')) err(F, `section "${sec.id}" needs title and story`);
    if (!sec.story && f.layout === 'timeline') warn(F, `"${sec.title}" has no story yet (shown with its years and meta only)`);
    for (const im of [].concat(sec.image || [])) if (!mediaIds.has(im)) err(F, `"${sec.title}" image "${im}" not in media library`);
    if (VIRTUES.includes(String(sec.title).toLowerCase())) err(F, `section "${sec.title}" is a virtue — make it a micro-tag (Rule 3)`);
    if (f.layout !== 'timeline') {
      const n = words(sec.story) + words(sec.belief);
      if (n < 45 || n > 95) warn(F, `"${sec.title}" story + belief is ${n} words (aim for 60–90 once placeholders are filled)`);
      if ((sec.tags || []).length > 3) warn(F, `"${sec.title}" has ${sec.tags.length} tags (max 3)`);
      if ((sec.artifacts || []).length > 2) warn(F, `"${sec.title}" has more than 2 artifact triggers`);
    }
    for (const a of sec.artifacts || []) {
      if (a.work && !workIds.has(a.work)) err(F, `"${sec.title}" links to missing work "${a.work}"`);
      if (!a.work && !a.url) err(F, `"${sec.title}" has an artifact with neither work nor url`);
      if (a.url && !/^https:\/\//.test(a.url)) warn(F, `"${sec.title}" external link is not https: ${a.url}`);
    }
    scanTodos(F, where, sec.story); scanTodos(F, where, sec.belief); scanTodos(F, where, sec.meta);
  });
  for (const id of f.pinned || []) if (!workIds.has(id)) err(F, `pinned work "${id}" doesn't exist`);
}

// threads (second pass, needs every facet)
const facetById = Object.fromEntries(c.facets.map((f) => [f.id, f]));
for (const f of c.facets) for (const sec of f.sections) {
  const t = sec.thread;
  if (!t) continue;
  const target = facetById[t.facet];
  if (!target) { err(f._file, `"${sec.title}" thread → unknown facet "${t.facet}"`); continue; }
  const written = target.sections.some((x) => x.id === t.section);
  const planned = target.planned.some((x) => x.id === t.section);
  if (!written && !planned) err(f._file, `"${sec.title}" thread → "${t.facet}/${t.section}" doesn't exist (add it to that facet's planned list)`);
  else if (!written || target.status !== 'published') warn(f._file, `"${sec.title}" thread → ${t.facet}/${t.section} isn't written yet (shown muted)`);
  if (target.lens === f.lens && f.layout !== 'timeline') warn(f._file, `"${sec.title}" thread stays inside the same lens — threads work best across lenses`);
}

// ---------- works ----------
const seenWorks = new Set();
for (const w of c.works) {
  const F = w._file;
  if (!ID.test(w.id || '')) err(F, `bad id "${w.id}"`);
  if (seenWorks.has(w.id)) err(F, `duplicate work id "${w.id}"`);
  seenWorks.add(w.id);
  if (!w.title || !w.description) err(F, 'needs title and description');
  if (!WORK_TYPES.includes(w.type)) err(F, `type "${w.type}" not one of ${WORK_TYPES.join(', ')}`);
  if (!WORK_STATUS.includes(w.status)) err(F, `status "${w.status}" not one of ${WORK_STATUS.join(', ')}`);
  if (!Number.isInteger(w.year)) err(F, 'year must be a number');
  for (const id of w.facets) if (!facetIds.has(id)) err(F, `tagged with unknown facet "${id}"`);
  if (!w.facets.length) warn(F, 'not tagged to any facet');
  for (const l of w.links) if (!/^https:\/\//.test(l.url || '')) err(F, `link "${l.label}" must be an https URL`);
  if (w.play && !fs.existsSync(path.join(ROOT, 'public/play', String(w.play), 'index.html'))) err(F, `play points to public/play/${w.play}/, which has no index.html`);
  if (w.cover && !mediaIds.has(w.cover)) err(F, `cover "${w.cover}" not in media library`);
  scanTodos(F, w.title, w.description);
}

// ---------- notes ----------
const slugs = new Set();
for (const n of c.notes) {
  const F = n._file;
  if (!n.title) err(F, 'needs a title');
  if (!DATE.test(n.date)) err(F, `date "${n.date}" must be YYYY-MM-DD`);
  if (!['note', 'essay'].includes(n.weight)) err(F, `weight must be note or essay`);
  if (slugs.has(n.slug)) err(F, `duplicate slug "${n.slug}"`);
  slugs.add(n.slug);
  for (const id of n.facets) if (!facetIds.has(id)) err(F, `tagged with unknown facet "${id}"`);
  if (n.draft) warn(F, 'draft — not published on the live site');
  const wc = words(n.body);
  if (n.weight === 'note' && wc > 450) warn(F, `note is ${wc} words — consider making it an essay`);
}

// ---------- now ----------
const cur = c.now.entries[0];
if (!cur) err('content/now.yaml', 'no Now entry');
else {
  if (!DATE.test(cur.date)) err('content/now.yaml', `date "${cur.date}" must be YYYY-MM-DD`);
  const age = (Date.now() - Date.parse(cur.date + 'T00:00:00Z')) / 864e5;
  if (age > 120) warn('content/now.yaml', `Now is ${Math.round(age)} days old — refresh it (Rule 7)`);
  if (!cur.self) warn('content/now.yaml', 'Self lens has no Now yet');
}

// ---------- media ----------
for (const m of c.media) {
  if (!m.alt || m.alt.length < 8) err('media/library.yaml', `"${m.id}" needs meaningful alt text`);
  for (const w of m.widths || [600, 1200, 2400]) {
    if (!fs.existsSync(path.join(ROOT, 'public/media', `${m.id}-${w}.webp`))) err('media/library.yaml', `"${m.id}" is missing public/media/${m.id}-${w}.webp — run npm run media`);
  }
}

// ---------- motion (AGENTS.md §7: one calm language) ----------
{
  const css = fs.readFileSync(path.join(ROOT, 'src/site.css'), 'utf8').split('@media (prefers-reduced-motion')[0];
  for (const m of css.matchAll(/(transition|animation)\s*:\s*([^;}]*)/g)) {
    m[2] = m[2].replace(/var\([^)]*\)/g, '');
    if (/\b\d*\.?\d+m?s\b/.test(m[2]) && !/spin\s/.test(m[2])) warn('src/site.css', `raw duration in "${m[0].slice(0, 70)}" — use the --t-* motion tokens`);
    if (/\b(ease|ease-in|ease-out|ease-in-out|linear)\b/.test(m[2]) && !/spin\s/.test(m[2])) warn('src/site.css', `stock easing in "${m[0].slice(0, 70)}" — use --ease-calm or --ease-arrive`);
  }
  const js = fs.readFileSync(path.join(ROOT, 'src/site.js'), 'utf8');
  if (/behavior:\s*['"]smooth['"]/.test(js)) warn('src/site.js', "native smooth scroll found — use calmScrollTo / calmScrollToEl");
  if (!/prefers-reduced-motion/.test(css + fs.readFileSync(path.join(ROOT, 'src/site.css'), 'utf8'))) err('src/site.css', 'missing prefers-reduced-motion block');
}

// ---------- report ----------
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ errors, warnings, todos }, null, 2));
} else {
  const group = (arr) => arr.map((x) => `  • ${x.file}: ${x.msg}`).join('\n');
  if (errors.length) console.log(`\n✗ ${errors.length} error(s)\n${group(errors)}`);
  if (warnings.length) console.log(`\n! ${warnings.length} warning(s)\n${group(warnings)}`);
  if (todos.length) console.log(`\n✎ ${todos.length} placeholder(s) to fill\n${todos.map((t) => `  • [${t.kind}] ${t.where}: ${t.text}`).join('\n')}`);
  console.log(errors.length ? '\nValidation failed.' : `\n✓ Content is valid (${c.facets.length} facets, ${c.works.length} works, ${c.notes.length} notes).`);
}
process.exit(errors.length ? 1 : 0);
