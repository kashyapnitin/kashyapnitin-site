// Loads every structured content file into one object.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const abs = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(abs(p), 'utf8');
const yaml = (p) => {
  try { return YAML.parse(read(p)); } catch (e) { throw new Error(`${p}: ${e.message.split('\n')[0]} — tip: put text containing ": " in quotes`); }
};
const list = (dir, ext) =>
  fs.existsSync(abs(dir)) ? fs.readdirSync(abs(dir)).filter((f) => f.endsWith(ext)).sort() : [];

export function frontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  return m ? { data: YAML.parse(m[1]) || {}, body: m[2] } : { data: {}, body: src };
}

export function loadContent() {
  const site = yaml('content/site.yaml');

  const facets = list('content/facets', '.yaml').map((f) => ({
    sections: [], planned: [], pinned: [], ...yaml(`content/facets/${f}`), _file: `content/facets/${f}`,
  }));
  facets.sort((a, b) => (a.lens === b.lens ? a.order - b.order : a.lens === 'craft' ? -1 : 1));

  const works = list('content/works', '.yaml').map((f) => ({
    links: [], facets: [], ...yaml(`content/works/${f}`), _file: `content/works/${f}`,
  }));
  works.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));

  const notes = list('content/notes', '.md').map((f) => {
    let parsed;
    try { parsed = frontmatter(read(`content/notes/${f}`)); } catch (e) { throw new Error(`content/notes/${f}: ${e.message.split('\n')[0]}`); }
    const { data, body } = parsed;
    const slug = data.slug || f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    return { facets: [], weight: 'note', draft: false, ...data, date: String(data.date), slug, body, _file: `content/notes/${f}` };
  });
  notes.sort((a, b) => b.date.localeCompare(a.date));

  const now = yaml('content/now.yaml') || { entries: [] };
  now.entries = (now.entries || []).map((e) => ({ ...e, date: String(e.date) }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const media = fs.existsSync(abs('media/library.yaml')) ? yaml('media/library.yaml') || [] : [];

  return { site, facets, works, notes, now, media };
}
