#!/usr/bin/env node
// Crawls the built site in dist/ and checks every internal link and #anchor resolves.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT } from './lib/content.mjs';

const dist = path.join(ROOT, 'dist');
if (!fs.existsSync(dist)) { console.error('Run npm run build first.'); process.exit(1); }
const base = (YAML.parse(fs.readFileSync(path.join(ROOT, 'content/site.yaml'), 'utf8')).base || '/').replace(/\/?$/, '/');

const htmlFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : p.endsWith('.html') && htmlFiles.push(p); } })(dist);

const ids = new Map(); // file -> Set(ids)
for (const f of htmlFiles) ids.set(f, new Set([...fs.readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));

const broken = [];
let checked = 0;
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8').replace(/<template[\s\S]*?<\/template>/g, (t) => t); // templates count too
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|tel:|data:)/.test(url)) continue;
    checked++;
    const [p, hash] = url.split('#');
    let target = f;
    if (p) {
      const relative = !p.startsWith('/');   // hosted games use relative links
      if (!relative && !p.startsWith(base)) { broken.push(`${rel(f)} → ${url} (outside base ${base})`); continue; }
      const local = relative ? path.join(path.dirname(f), p) : path.join(dist, p.slice(base.length));
      target = fs.existsSync(local) && fs.statSync(local).isDirectory() ? path.join(local, 'index.html') : local;
      if (!fs.existsSync(target)) { broken.push(`${rel(f)} → ${url} (no such page)`); continue; }
    }
    if (hash && target.endsWith('.html') && !ids.get(target)?.has(hash)) broken.push(`${rel(f)} → ${url} (no #${hash} on that page)`);
  }
}
function rel(f) { return path.relative(dist, f); }

if (broken.length) { console.log(`✗ ${broken.length} broken internal link(s):\n${broken.map((b) => '  • ' + b).join('\n')}`); process.exit(1); }
console.log(`✓ ${checked} internal links across ${htmlFiles.length} pages all resolve.`);
