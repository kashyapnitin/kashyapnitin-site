// Content ⇄ spreadsheet tabs.
// toTabs(): reads content/ and returns the tabs of the editing sheet (title + 2D rows of text).
// applyTabs(): takes the tabs back (as read from Google Sheets) and updates the YAML in place, keeping
// comments and layout, touching only values that changed. Used by sheet-export.mjs and sheet-import.mjs.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT } from './content.mjs';

const C = path.join(ROOT, 'content');
const read = (p) => YAML.parseDocument(fs.readFileSync(p, 'utf8'));
const files = (dir) => fs.readdirSync(path.join(C, dir)).filter((f) => f.endsWith('.yaml')).sort();

// ---------- cell encodings (shared by both directions) ----------
const csv = (a) => (a || []).join(', ');
const uncsv = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
const enc = {
  text: (v) => (v === null || v === undefined ? '' : String(v)),
  list: csv,
  works: (arts) => csv((arts || []).map((a) => a.work)),
  thread: (t) => (t ? `${t.facet} / ${t.section}` : ''),
  links: (ls) => (ls || []).map((l) => `${l.label} | ${l.url}`).join('\n'),
  images: (v) => (Array.isArray(v) ? v.join(', ') : v ? String(v) : ''),
};
const dec = {
  images: (s) => { const a = uncsv(s); return a.length === 0 ? null : a.length === 1 ? a[0] : a; },
  text: (s) => (String(s ?? '').trim() === '' ? null : String(s).replace(/\r\n/g, '\n').trim()),
  list: uncsv,
  works: (s) => uncsv(s).map((work) => ({ work })),
  thread: (s) => {
    const [facet, section] = String(s || '').split('/').map((x) => x.trim());
    return facet && section ? { facet, section } : null;
  },
  links: (s) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.lastIndexOf('|');
    return i < 0 ? { label: l, url: l } : { label: l.slice(0, i).trim(), url: l.slice(i + 1).trim() };
  }),
};

// ---------- layouts ----------
const FACET_FIELDS = [
  ['ID (do not change)', 'id', 'text'], ['Lens', 'lens', 'text'], ['Order', 'order', 'text'],
  ['Status (published / writing)', 'status', 'text'], ['Title', 'title', 'text'], ['Subtitle', 'subtitle', 'text'],
  ['Opener', 'opener', 'text'], ['Closing line', 'closer', 'text'], ['Tint', 'tint', 'text'], ['Image', 'image', 'text'], ['Layout', 'layout', 'text'],
  ['Pinned works', 'pinned', 'list'],
];
const SECTION_COLS = (timeline) => [
  ['State (written / planned)', '_state', 'text'], ['ID', 'id', 'text'], ['Title', 'title', 'text'],
  ...(timeline ? [['When', 'when', 'text'], ['Meta', 'meta', 'text']] : []),
  ['Story', 'story', 'text'], ['Belief', 'belief', 'text'], ['Tags', 'tags', 'list'],
  ['Works shown', 'artifacts', 'works'], ['Thread (facet / section)', 'thread', 'thread'], ['Image', 'image', 'images'],
  ...(timeline ? [['Mark', 'mark', 'text'], ['Short name', 'short', 'text']] : []),
];
const WORK_COLS = [
  ['ID (do not change)', 'id', 'text'], ['Title', 'title', 'text'], ['Type', 'type', 'text'], ['Year', 'year', 'text'],
  ['Description', 'description', 'text'], ['Role', 'role', 'text'], ['Facets', 'facets', 'list'],
  ['Status', 'status', 'text'], ['Cover', 'cover', 'text'], ['Links (one per line: label | url)', 'links', 'links'],
];
const NOW_COLS = [['Date', 'date', 'text'], ['Craft', 'craft', 'text'], ['Self', 'self', 'text']];
const SECTIONS_MARK = 'State (written / planned)';

const tabName = (d) => String(d.title || d.id).replace(/^The\s+/, '');

// Site: every leaf value except settings that are not copy.
const SITE_SKIP = new Set(['base']);
function leaves(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (!prefix && SITE_SKIP.has(k)) continue;
    if (Array.isArray(v)) v.forEach((x, i) => out.push([`${p}.${i + 1}`, x]));
    else if (v && typeof v === 'object') out.push(...leaves(v, p));
    else out.push([p, v]);
  }
  return out;
}

export function toTabs() {
  const tabs = [];
  tabs.push({
    title: 'How to edit', kind: 'help', rows: [
      ['How to edit this sheet'],
      ['Change any text in place. Leave the column headers and the grey ID cells as they are; the import matches on them.'],
      ['Lists (tags, facets, pinned works, works shown) are comma-separated. Thread is "facet / section". Links are one per line, "label | url".'],
      ['A facet tab has its settings at the top and one row per section below. Add a row to add a section; delete a row to remove it. Row order is the order on the site.'],
      ['Set a section\'s State to "planned" to keep it as a placeholder that is not shown yet.'],
      ['Leave a cell empty to clear that field. Inline markdown such as *italics* and [links](https://…) works in story text.'],
      ['When you are happy, ask Claude to import the sheet. Claude checks it, shows what changed and only then updates the site.'],
    ],
  });

  const site = read(path.join(C, 'site.yaml')).toJS();
  tabs.push({ title: 'Site', kind: 'site', rows: [['Field (do not change)', 'Value'], ...leaves(site).map(([k, v]) => [k, enc.text(v)])] });

  const now = read(path.join(C, 'now.yaml')).toJS();
  tabs.push({ title: 'Now', kind: 'now', rows: [NOW_COLS.map((c) => c[0]), ...(now.entries || []).map((e) => NOW_COLS.map(([, k]) => enc.text(e[k])))] });

  const works = files('works').map((f) => read(path.join(C, 'works', f)).toJS());
  works.sort((a, b) => (b.year || 0) - (a.year || 0) || String(a.id).localeCompare(b.id));
  tabs.push({ title: 'Works', kind: 'works', rows: [WORK_COLS.map((c) => c[0]), ...works.map((w) => WORK_COLS.map(([, k, t]) => enc[t](w[k])))] });

  const facets = files('facets').map((f) => read(path.join(C, 'facets', f)).toJS());
  facets.sort((a, b) => (a.lens === b.lens ? 0 : a.lens === 'craft' ? -1 : 1) || a.order - b.order);
  for (const d of facets) {
    const cols = SECTION_COLS(d.layout === 'timeline');
    const rows = [['Facet settings', ''], ...FACET_FIELDS.map(([label, k, t]) => [label, enc[t](d[k])]), ['', ''], cols.map((c) => c[0])];
    for (const s of d.sections || []) rows.push(cols.map(([, k, t]) => (k === '_state' ? 'written' : enc[t](s[k]))));
    for (const p of d.planned || []) rows.push(cols.map(([, k]) => (k === '_state' ? 'planned' : k === 'id' || k === 'title' ? enc.text(p[k]) : '')));
    tabs.push({ title: tabName(d), kind: 'facet', id: d.id, rows });
  }
  return tabs;
}

// ---------- import ----------
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const cell = (row, i) => (row && row[i] !== undefined ? row[i] : '');

// Set a value in a YAML document only if it changed, keeping block style for long text.
function setIfChanged(doc, pathArr, value, log, where) {
  const cur = doc.getIn(pathArr);
  const curJS = cur && typeof cur === 'object' && cur.toJSON ? cur.toJSON() : cur;
  if (same(curJS, value)) return false;
  const node = doc.getIn(pathArr, true);
  if (YAML.isScalar(node) && (typeof value === 'string' || value === null) && typeof node.value !== 'number') {
    node.value = value;
  } else {
    const flow = YAML.isSeq(node) ? !!node.flow : Array.isArray(value) && value.every((x) => typeof x !== 'object') && value.join('').length < 60;
    doc.setIn(pathArr, value === null ? null : doc.createNode(value, { flow }));
  }
  log.push(`${where}: ${pathArr.join('.')}`);
  return true;
}

// Numbers stay numbers where the YAML had (or the schema wants) a number.
const NUMERIC = new Set(['order', 'year']);
const typed = (k, v) => (NUMERIC.has(k) && v !== null && /^\d+$/.test(v) ? Number(v) : v);
// Dates stay plain (unquoted) dates in now.yaml.
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// The YAML printer re-spaces comments and flow maps. Where a printed line means the same as a line
// already in the file, keep the file's own spelling so the diff shows only real changes.
const norm = (l) => l.replace(/\s+#/, ' #').replace(/\{\s*/g, '{').replace(/\s*\}/g, '}').replace(/\[\s*/g, '[').replace(/\s*\]/g, ']').replace(/"([^"\s:#,{}\[\]]+)"/g, '$1').trimEnd();
function keepOldLines(old, text) {
  const map = new Map(old.split('\n').map((l) => [norm(l), l]));
  const A = old.split('\n'), B = text.split('\n').map((l) => map.get(norm(l)) ?? l);
  // line diff (LCS); a changed hunk that only re-wraps the same words keeps the file's own wrapping
  const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  const words = (ls) => ls.join(' ').replace(/\s+/g, ' ').trim();
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { out.push(A[i]); i++; j++; continue; }
    const i0 = i, j0 = j;
    while ((i < n || j < m) && !(i < n && j < m && A[i] === B[j])) {
      if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) j++; else i++;
    }
    const oldH = A.slice(i0, i), newH = B.slice(j0, j);
    out.push(...(oldH.length && words(oldH) === words(newH) ? oldH : newH));
  }
  return out.join('\n');
}

export function applyTabs(tabs, { write = false } = {}) {
  const log = [], warnings = [], outputs = new Map();
  const byTitle = new Map(tabs.map((t) => [t.title, t.rows || []]));
  const save = (file, doc) => outputs.set(file, doc);

  // Site
  const siteRows = byTitle.get('Site');
  if (siteRows) {
    const file = path.join(C, 'site.yaml'); const doc = read(file);
    const known = new Map(leaves(doc.toJS()).map(([k]) => [k, true]));
    const lists = new Map();
    for (const row of siteRows.slice(1)) {
      const key = String(cell(row, 0)).trim(); if (!key) continue;
      if (!known.has(key)) { warnings.push(`Site: unknown field "${key}" ignored (fields are added in the YAML)`); continue; }
      const parts = key.split('.');
      const v = dec.text(cell(row, 1));
      if (/^\d+$/.test(parts.at(-1))) {           // list item → rebuild the whole list, dropping empty items
        const lk = parts.slice(0, -1).join('.');
        if (!lists.has(lk)) lists.set(lk, []);
        if (v !== null) lists.get(lk).push(v);
      } else setIfChanged(doc, parts, v, log, 'Site');
    }
    for (const [lk, arr] of lists) setIfChanged(doc, lk.split('.'), arr, log, 'Site');
    save(file, doc);
  }

  // Now
  const nowRows = byTitle.get('Now');
  if (nowRows) {
    const file = path.join(C, 'now.yaml'); const doc = read(file);
    const entries = nowRows.slice(1).filter((r) => r.some((x) => String(x).trim())).map((r) => {
      const e = {}; NOW_COLS.forEach(([, k, t], i) => { e[k] = dec[t](cell(r, i)); }); return e;
    });
    // match entries by date so a new entry on top doesn't rewrite the ones below
    const seq = doc.getIn(['entries'], true);
    const dateOf = (n) => { const d = n.get('date'); return d instanceof Date ? d.toISOString().slice(0, 10) : String(d); };
    const oldNodes = new Map((seq?.items || []).map((n) => [dateOf(n), n]));
    const items = entries.map((e, i) => {
      if (!isDate(e.date)) warnings.push(`Now row ${i + 2}: date "${e.date}" should look like 2026-12-05`);
      const node = oldNodes.get(e.date);
      if (!node) { log.push(`Now: new entry ${e.date}`); return doc.createNode(e); }
      oldNodes.delete(e.date);
      for (const k of ['craft', 'self']) {
        const cur = node.get(k);
        if (!same(cur, e[k])) {
          const sn = node.get(k, true);
          if (YAML.isScalar(sn)) sn.value = e[k]; else node.set(k, e[k]);
          log.push(`Now: ${e.date}.${k}`);
        }
      }
      return node;
    });
    for (const d of oldNodes.keys()) log.push(`Now: removed entry ${d}`);
    if (seq) seq.items = items; else doc.set('entries', doc.createNode(entries));
    save(file, doc);
  }

  // Works
  const workRows = byTitle.get('Works');
  if (workRows) {
    const seen = new Set();
    for (const r of workRows.slice(1)) {
      if (!r.some((x) => String(x).trim())) continue;
      const w = {}; WORK_COLS.forEach(([, k, t], i) => { w[k] = typed(k, dec[t](cell(r, i))); });
      if (!w.id) { warnings.push(`Works: a row with no ID ("${w.title}") was skipped`); continue; }
      seen.add(w.id);
      const file = path.join(C, 'works', `${w.id}.yaml`);
      const doc = fs.existsSync(file) ? read(file) : new YAML.Document({});
      if (!fs.existsSync(file)) log.push(`Works: new work ${w.id}`);
      for (const [, k] of WORK_COLS) setIfChanged(doc, [k], w[k] ?? (Array.isArray(doc.toJS()?.[k]) ? [] : null), log, `Works/${w.id}`);
      save(file, doc);
    }
    for (const f of files('works')) if (!seen.has(f.replace(/\.yaml$/, ''))) warnings.push(`Works: ${f} is not in the sheet — left in place (delete the file to remove it)`);
  }

  // Facets
  for (const t of tabs.filter((x) => x.kind === 'facet' || (!['How to edit', 'Site', 'Now', 'Works'].includes(x.title)))) {
    const rows = t.rows || [];
    const fields = new Map(rows.slice(1, 1 + FACET_FIELDS.length).map((r) => [String(cell(r, 0)).trim(), cell(r, 1)]));
    const id = dec.text(fields.get(FACET_FIELDS[0][0]));
    if (!id) { warnings.push(`Tab "${t.title}": no facet ID found, skipped`); continue; }
    const file = path.join(C, 'facets', `${id}.yaml`);
    if (!fs.existsSync(file)) { warnings.push(`Tab "${t.title}": no facet file ${id}.yaml, skipped (new facets are added in the YAML)`); continue; }
    const doc = read(file); const cur = doc.toJS();
    for (const [label, k, ty] of FACET_FIELDS.slice(1)) {
      if (!fields.has(label)) continue;
      let v = typed(k, dec[ty](fields.get(label)));
      if (k === 'layout' && v === null && cur.layout === undefined) continue;
      if (k === 'pinned' && v.length === 0 && cur.pinned === undefined) continue;
      setIfChanged(doc, [k], v, log, `Facet ${id}`);
    }
    const h = rows.findIndex((r) => String(cell(r, 0)).trim() === SECTIONS_MARK);
    if (h < 0) { warnings.push(`Tab "${t.title}": sections header row not found, sections left as they are`); save(file, doc); continue; }
    const head = rows[h].map((x) => String(x).trim());
    const colsAll = SECTION_COLS(true);
    const idx = Object.fromEntries(colsAll.map(([label, k, ty]) => [k, { i: head.indexOf(label), ty }]));
    const written = [], planned = [];
    for (const r of rows.slice(h + 1)) {
      if (!r.some((x) => String(x).trim())) continue;
      const s = {};
      for (const [, k] of colsAll) { const { i, ty } = idx[k]; if (i >= 0) s[k] = dec[ty](cell(r, i)); }
      if (!s.id) { warnings.push(`Facet ${id}: a section row with no ID ("${s.title}") was skipped`); continue; }
      (String(s._state || 'written').toLowerCase().startsWith('plan') ? planned : written).push(s);
    }
    // sections: keep each existing section node (and its comments), update fields, follow the sheet's order
    const curSecs = cur.sections || [];
    const secNodes = new Map((doc.getIn(['sections'])?.items || []).map((n) => [n.get('id'), n]));
    const newItems = written.map((s) => {
      const old = curSecs.find((x) => x.id === s.id);
      const node = secNodes.get(s.id) || doc.createNode({ id: s.id });
      if (!old) log.push(`Facet ${id}: new section ${s.id}`);
      for (const [, k] of colsAll) {
        if (k === '_state' || k === 'id' || idx[k].i < 0) continue;
        let v = s[k];
        const had = old && old[k] !== undefined;
        if ((v === null || (Array.isArray(v) && !v.length)) && !had) { if (k === 'artifacts' && !old) node.set(k, doc.createNode([])); continue; }
        if (k === 'thread' && v) v = doc.createNode(v, { flow: true });
        const before = old ? old[k] : undefined;
        const after = v && v.toJSON ? v.toJSON() : v;
        if (!same(before, after)) {
          const sn = node.get(k, true);
          if (YAML.isScalar(sn) && (typeof v === 'string' || v === null)) sn.value = v;
          else node.set(k, YAML.isNode(v) ? v : doc.createNode(v, { flow: k === 'tags' }));
          if (old) log.push(`Facet ${id}: ${s.id}.${k}`);
        }
      }
      return node;
    });
    const removed = curSecs.filter((x) => !written.some((s) => s.id === x.id)).map((x) => x.id);
    removed.forEach((r) => log.push(`Facet ${id}: removed section ${r}`));
    const orderChanged = !same(curSecs.map((x) => x.id), written.map((s) => s.id));
    if (orderChanged && !removed.length && curSecs.length === written.length) log.push(`Facet ${id}: sections reordered`);
    if (doc.getIn(['sections'], true)) doc.getIn(['sections'], true).items = newItems;
    else doc.set('sections', doc.createNode([]));
    if (YAML.isSeq(doc.getIn(['sections'], true)) && !newItems.length) doc.getIn(['sections'], true).flow = true;
    else if (YAML.isSeq(doc.getIn(['sections'], true))) doc.getIn(['sections'], true).flow = false;
    // planned placeholders
    const pl = planned.map((p) => ({ id: p.id, title: p.title || p.id }));
    if (!same(cur.planned || [], pl) && !(pl.length === 0 && cur.planned === undefined)) {
      const node = doc.createNode(pl);
      node.items.forEach((it) => { it.flow = true; });
      doc.set('planned', node);
      log.push(`Facet ${id}: planned sections`);
    }
    save(file, doc);
  }

  const changed = [];
  for (const [file, doc] of outputs) {
    let text = doc.toString({ lineWidth: 88, minContentWidth: 40, flowCollectionPadding: false });
    const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (old) text = keepOldLines(old, text);
    if (old !== text && !same(old ? YAML.parse(old) : null, YAML.parse(text))) {
      changed.push(path.relative(ROOT, file));
      if (write) fs.writeFileSync(file, text);
    }
  }
  return { log, warnings, changed };
}

// ---------- snapshot: the sheet as CSV files in sheet/, one per tab ----------
const csvCell = (v) => { const t = String(v ?? ''); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function writeSnapshot(tabs, dir = path.join(ROOT, 'sheet')) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.csv')) fs.unlinkSync(path.join(dir, f));
  tabs.forEach((t, i) => {
    const slug = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const width = Math.max(1, ...t.rows.map((r) => r.length));
    const body = t.rows.map((r) => Array.from({ length: width }, (_, c) => csvCell(r[c])).join(',')).join('\n');
    fs.writeFileSync(path.join(dir, `${String(i + 1).padStart(2, '0')}-${slug}.csv`), body + '\n');
  });
  return path.relative(ROOT, dir) + '/';
}
