#!/usr/bin/env node
// Build the site.
//   node scripts/build.mjs            → dist/ (multi-page site for hosting)
//   node scripts/build.mjs --single   → preview/index.html (one self-contained file)
//   add --drafts to include draft notes
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, ROOT } from './lib/content.mjs';
import { createRenderer } from './lib/render.mjs';

const args = new Set(process.argv.slice(2));
const single = args.has('--single');
const content = loadContent();
const r = createRenderer(content, { mode: single ? 'single' : 'pages', drafts: single || args.has('--drafts') });

if (single) {
  const out = path.join(ROOT, 'preview');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), r.renderSingle());
  console.log(`✓ preview/index.html (${r.pages.length} views)`);
} else {
  const out = path.join(ROOT, 'dist');
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'public'), out, { recursive: true, filter: (s) => !s.endsWith('.gitkeep') });
  for (const p of r.pages) {
    const dir = path.join(out, p.path);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), r.renderPage(p));
  }
  fs.writeFileSync(path.join(out, 'rss.xml'), r.renderRss());
  fs.writeFileSync(path.join(out, '404.html'), r.renderPage({ ...r.pages.find((p) => p.id === 'home'), id: '404' }));
  console.log(`✓ dist/ (${r.pages.length} pages)`);
}
