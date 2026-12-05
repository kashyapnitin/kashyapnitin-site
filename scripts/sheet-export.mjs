#!/usr/bin/env node
// Builds the editing sheet from content/: writes tmp/sheet-tabs.json (the tabs) and
// tmp/sheet-requests.json (a Google Sheets batchUpdate that creates and fills the tabs).
//   node scripts/sheet-export.mjs [--first-sheet-id 0]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/content.mjs';
import { toTabs } from './lib/sheet.mjs';

const tabs = toTabs();
const out = path.join(ROOT, 'tmp'); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'sheet-tabs.json'), JSON.stringify(tabs, null, 1));

const rgb = (h) => ({ red: parseInt(h.slice(1, 3), 16) / 255, green: parseInt(h.slice(3, 5), 16) / 255, blue: parseInt(h.slice(5, 7), 16) / 255 });
const HEAD = rgb('#24364d'), SET = rgb('#eef2f7'), ID = rgb('#e6e6e6'), WHITE = rgb('#ffffff');
const reqs = [];
tabs.forEach((t, n) => {
  const sheetId = n + 1;
  const width = Math.max(...t.rows.map((r) => r.length));
  reqs.push({ addSheet: { properties: { sheetId, title: t.title, index: n, gridProperties: { rowCount: t.rows.length + 40, columnCount: Math.max(width, 2) + 2 } } } });
  reqs.push({ updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue',
    rows: t.rows.map((r) => ({ values: r.map((v) => ({ userEnteredValue: { stringValue: String(v ?? '') } })) })) } });
  const range = (r0, r1, c0, c1) => ({ sheetId, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1 });
  const fmt = (rg, f, fields) => reqs.push({ repeatCell: { range: rg, cell: { userEnteredFormat: f }, fields } });
  const bold = (rg, bg) => fmt(rg, { textFormat: { bold: true, foregroundColor: bg ? WHITE : undefined }, backgroundColor: bg }, 'userEnteredFormat.textFormat,userEnteredFormat.backgroundColor');
  fmt(range(0, t.rows.length + 40, 0, width + 2), { wrapStrategy: 'WRAP', verticalAlignment: 'TOP', textFormat: { fontFamily: 'Arial', fontSize: 10 } },
    'userEnteredFormat.wrapStrategy,userEnteredFormat.verticalAlignment,userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.fontSize');
  const colW = (c, px) => reqs.push({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: c, endIndex: c + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } });
  const freeze = (rows) => reqs.push({ updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: rows } }, fields: 'gridProperties.frozenRowCount' } });
  if (t.kind === 'help') { bold(range(0, 1, 0, 1)); colW(0, 900); }
  if (t.kind === 'site') { bold(range(0, 1, 0, 2), HEAD); fmt(range(1, t.rows.length, 0, 1), { backgroundColor: ID }, 'userEnteredFormat.backgroundColor'); colW(0, 200); colW(1, 720); freeze(1); }
  if (t.kind === 'now') { bold(range(0, 1, 0, 3), HEAD); colW(0, 110); colW(1, 520); colW(2, 520); freeze(1); }
  if (t.kind === 'works') {
    bold(range(0, 1, 0, width), HEAD); freeze(1);
    fmt(range(1, t.rows.length, 0, 1), { backgroundColor: ID }, 'userEnteredFormat.backgroundColor');
    [170, 200, 90, 60, 340, 340, 130, 80, 80, 360].forEach((w, c) => colW(c, w));
  }
  if (t.kind === 'facet') {
    const h = t.rows.findIndex((r) => String(r[0]).startsWith('State ('));
    bold(range(0, 1, 0, 2), HEAD);
    fmt(range(1, h - 1, 0, 1), { backgroundColor: SET, textFormat: { bold: true } }, 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.bold');
    fmt(range(1, 2, 1, 2), { backgroundColor: ID }, 'userEnteredFormat.backgroundColor');
    bold(range(h, h + 1, 0, width), HEAD);
    const head = t.rows[h];
    const widths = { 'State (written / planned)': 110, ID: 150, Title: 170, When: 90, Meta: 260, Story: 520, Belief: 300, Tags: 170, 'Works shown': 160, 'Thread (facet / section)': 170 };
    head.forEach((label, c) => colW(c, Math.max(widths[label] || 150, c === 0 ? 200 : 0)));
    colW(1, Math.max(widths[head[1]] || 150, 260));
  }
});
fs.writeFileSync(path.join(out, 'sheet-requests.json'), JSON.stringify(reqs));
console.log(`✓ ${tabs.length} tabs → tmp/sheet-tabs.json, ${reqs.length} requests → tmp/sheet-requests.json`);
