// Every photograph in the repo (kept originals and web renditions) must carry no metadata: no camera, date or GPS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import sharp from 'sharp';
import { ROOT } from '../scripts/lib/content.mjs';

const lib = YAML.parse(fs.readFileSync(path.join(ROOT, 'media/library.yaml'), 'utf8')) || [];
test('photos carry no metadata', async () => {
  for (const m of lib) {
    const files = [path.join(ROOT, 'media/originals', m.original), ...(m.widths || []).map((w) => path.join(ROOT, 'public/media', `${m.id}-${w}.webp`))];
    for (const f of files) {
      assert.ok(fs.existsSync(f), `${path.relative(ROOT, f)} is missing`);
      const meta = await sharp(f).metadata();
      assert.ok(!meta.exif && !meta.xmp && !meta.iptc, `${path.relative(ROOT, f)} still has metadata — run npm run media -- rebuild`);
    }
    assert.ok(m.alt && m.alt.length >= 8, `${m.id}: alt text is missing`);
  }
});
