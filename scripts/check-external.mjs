#!/usr/bin/env node
// Checks every external link in the content (works, site, facets) still answers.
// Runs weekly in GitHub Actions; needs open internet access.
import { loadContent } from './lib/content.mjs';

const c = loadContent();
const urls = new Map(); // url -> [where]
const add = (url, where) => { if (/^https?:\/\//.test(url || '')) urls.set(url, [...(urls.get(url) || []), where]); };
add(c.site.contact.linkedin, 'site.yaml contact.linkedin');
add(c.site.contact.booking, 'site.yaml contact.booking');
for (const w of c.works) for (const l of w.links) add(l.url, w._file);
for (const f of c.facets) for (const s of f.sections) for (const a of s.artifacts || []) add(a.url, `${f._file} / ${s.id}`);

// Sites that block automated checks; a 999/403 from these is not treated as broken.
const BOT_WALLS = ['linkedin.com'];

const check = async (url) => {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'kashyapnitin.com link checker' } });
      if (res.ok) return { ok: true, status: res.status };
      if (method === 'GET') return { ok: BOT_WALLS.some((d) => url.includes(d)) && [403, 429, 999].includes(res.status), status: res.status };
    } catch (e) {
      if (method === 'GET') return { ok: false, status: e.name === 'TimeoutError' ? 'timeout' : e.message };
    }
  }
};

const results = await Promise.all([...urls.keys()].map(async (u) => ({ url: u, ...(await check(u)) })));
const bad = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.status}  ${r.url}`);
if (bad.length) {
  console.log(`\n✗ ${bad.length} broken external link(s):`);
  for (const b of bad) console.log(`  • ${b.url} (${b.status}) — used in ${urls.get(b.url).join(', ')}`);
  process.exit(1);
}
console.log(`\n✓ All ${results.length} external links answer.`);
