#!/usr/bin/env node
// Applies the edited sheet to content/. Input: a JSON file holding either
//   [{ "title": "Builder", "rows": [[...], ...] }, ...]          (tabs)
// or a Google Sheets spreadsheets.get response with grid data (formattedValue per cell).
//   node scripts/sheet-import.mjs tmp/sheet.json            # dry run: lists what would change
//   node scripts/sheet-import.mjs tmp/sheet.json --write    # updates the YAML files
import fs from 'node:fs';
import path from 'node:path';
import { applyTabs, writeSnapshot } from './lib/sheet.mjs';

const [file, ...flags] = process.argv.slice(2);
if (!file) { console.error('usage: node scripts/sheet-import.mjs <sheet.json> [--write]'); process.exit(2); }
let data = JSON.parse(fs.readFileSync(file, 'utf8'));
// a saved connector result: [{ type: 'text', text: '{"content": {...}}' }]
if (Array.isArray(data) && data[0]?.type === 'text') data = JSON.parse(data.map((x) => x.text).join(''));
if (data.content?.sheets) data = data.content;
if (!Array.isArray(data) && data.sheets) {
  data = data.sheets.map((s) => ({
    title: s.properties.title,
    rows: (s.data?.[0]?.rowData || []).map((r) => (r.values || []).map((v) => v.formattedValue ?? '')),
  }));
}
const kindOf = (t) => (t === 'How to edit' ? 'help' : ['Site', 'Now', 'Works'].includes(t) ? t.toLowerCase() : 'facet');
const tabs = data.map((t) => ({ ...t, kind: t.kind || kindOf(t.title) })).filter((t) => t.kind !== 'help');
const write = flags.includes('--write');
// keep a versioned copy of the sheet in the repo (sheet/*.csv), so every import is a reviewable commit
if (write) console.log(`✓ Sheet snapshot → ${writeSnapshot(data.map((t) => ({ title: t.title, rows: t.rows })))}`);
const { log, warnings, changed } = applyTabs(tabs, { write });
for (const w of warnings) console.log(`⚠ ${w}`);
if (!changed.length) { console.log('✓ No changes — the sheet matches the site content.'); process.exit(0); }
console.log(`${write ? 'Updated' : 'Would update'} ${changed.length} file(s):`);
for (const f of changed) console.log(`  ${f}`);
console.log('Changes:'); for (const l of log) console.log(`  · ${l}`);
if (!write) console.log('Dry run. Re-run with --write to apply.');
