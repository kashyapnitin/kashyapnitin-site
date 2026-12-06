#!/usr/bin/env node
// Media pipeline — the site's "media agent" toolbox.
//
//   npm run media -- add <file> --id <id> --alt "<alt text>" [--credit "..."] [--focus 50,40]
//       Copies the original into media/originals/, strips all metadata (incl. GPS location),
//       auto-rotates, and writes WebP renditions at 600/1200/2400px into public/media/.
//       Registers the image in media/library.yaml.
//   npm run media -- rebuild        Regenerate every rendition from media/originals/.
//   npm run media -- list           Show the library and where each image is used.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import sharp from 'sharp';
import { ROOT, loadContent } from './lib/content.mjs';

const LIB = path.join(ROOT, 'media/library.yaml');
const ORIG = path.join(ROOT, 'media/originals');
const OUT = path.join(ROOT, 'public/media');
const WIDTHS = [600, 1200, 2400];
const loadLib = () => (fs.existsSync(LIB) ? YAML.parse(fs.readFileSync(LIB, 'utf8')) || [] : []);
const saveLib = (lib) => fs.writeFileSync(LIB, '# Image library. Managed by `npm run media`. Edit alt/credit freely.\n' + YAML.stringify(lib));

const [cmd, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };

async function render(entry) {
  const src = path.join(ORIG, entry.original);
  const img = sharp(src).rotate(); // auto-orient; sharp drops EXIF/GPS by default
  const meta = await img.metadata();
  const w0 = meta.orientation >= 5 ? meta.height : meta.width;
  const h0 = meta.orientation >= 5 ? meta.width : meta.height;
  fs.mkdirSync(OUT, { recursive: true });
  for (const w of WIDTHS) {
    await sharp(src).rotate().resize({ width: Math.min(w, w0), withoutEnlargement: true })
      .webp({ quality: w >= 2400 ? 74 : 80 }).toFile(path.join(OUT, `${entry.id}-${w}.webp`));
  }
  return { width: w0, height: h0 };
}

if (cmd === 'add') {
  const file = rest.find((a) => !a.startsWith('--') && !Object.values({ id: opt('id'), alt: opt('alt'), credit: opt('credit'), focus: opt('focus') }).includes(a));
  const id = opt('id'), alt = opt('alt');
  if (!file || !fs.existsSync(file)) throw new Error('Give the path of an image file.');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id || '')) throw new Error('--id must be lowercase-with-hyphens');
  if (!alt || alt.length < 8) throw new Error('--alt is required: describe what the picture shows, for people who cannot see it.');
  const lib = loadLib();
  if (lib.some((m) => m.id === id)) throw new Error(`"${id}" already exists — choose another id or remove it first.`);
  fs.mkdirSync(ORIG, { recursive: true });
  // The kept original is re-encoded too, so no camera, date or GPS metadata reaches the (public) repo.
  const original = `${id}.jpg`;
  await sharp(file).rotate().jpeg({ quality: 95, mozjpeg: true }).toFile(path.join(ORIG, original));
  const entry = { id, alt, credit: opt('credit') || 'Nitin Kashyap', original, focus: opt('focus') || '50,50', widths: WIDTHS };
  Object.assign(entry, await render(entry));
  lib.push(entry);
  saveLib(lib);
  console.log(`✓ Added "${id}" (${entry.width}×${entry.height}), metadata stripped. Use it as image: ${id}`);
} else if (cmd === 'rebuild') {
  const lib = loadLib();
  for (const e of lib) {                       // also clean originals added before this rule
    const p = path.join(ORIG, e.original);
    const meta = await sharp(p).metadata();
    if (meta.exif || meta.xmp || meta.iptc) {
      const buf = await sharp(p).rotate().jpeg({ quality: 95, mozjpeg: true }).toBuffer();
      fs.writeFileSync(p, buf);
      console.log(`  stripped metadata from ${e.original}`);
    }
  }
  for (const e of lib) Object.assign(e, await render(e));
  saveLib(lib);
  console.log(`✓ Rebuilt ${lib.length} image(s).`);
} else if (cmd === 'list') {
  const c = loadContent();
  const uses = (id) => [
    ...c.facets.filter((f) => f.image === id).map((f) => `${f.id} tile`),
    ...c.facets.flatMap((f) => f.sections.filter((s) => s.image === id).map((s) => `${f.id}/${s.id}`)),
    ...c.works.filter((w) => w.cover === id).map((w) => `work ${w.id}`),
  ];
  const lib = loadLib();
  if (!lib.length) console.log('Library is empty.');
  for (const m of lib) console.log(`${m.id}  ${m.width}×${m.height}  — ${m.alt}\n    used in: ${uses(m.id).join(', ') || 'nowhere yet'}`);
} else {
  console.log('Usage: npm run media -- add <file> --id <id> --alt "<text>" | rebuild | list');
}
