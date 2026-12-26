// Renders content into HTML. One renderer, two outputs:
//   mode "pages"  — real multi-page site (one folder per URL), for hosting
//   mode "single" — one self-contained HTML file with hash routing, for previews
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { ROOT } from './content.mjs';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Inline text: escape, then mark [ADD: …] / [CONFIRM: …] placeholders and *italics*.
export const fmt = (s) =>
  esc(s)
    .replace(/\[(ADD|CONFIRM):\s?([^\]]*)\]/g, '<mark class="todo"><b>$1</b> $2</mark>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');

const TYPE_LABEL = {
  product: 'Product', project: 'Project', game: 'Game', edugame: 'Edugame', paper: 'Paper', talk: 'Talk',
  essay: 'Essay', photos: 'Photo series', painting: 'Painting', book: 'Book', film: 'Film',
};
const STATUS_LABEL = { live: 'Live', archived: 'Archived', 'in-progress': 'In progress' };
const pad = (n) => String(n).padStart(2, '0');
const monthYear = (d) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const longDate = (d) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function createRenderer(content, { mode = 'pages', drafts = false } = {}) {
  const { site, facets, works, now, media } = content;
  const notes = content.notes.filter((n) => drafts || !n.draft);
  const base = (site.base || '/').replace(/\/?$/, '/');
  const single = mode === 'single';
  const facetById = Object.fromEntries(facets.map((f) => [f.id, f]));
  const workById = Object.fromEntries(works.map((w) => [w.id, w]));
  const mediaById = Object.fromEntries(media.map((m) => [m.id, m]));

  // ---------- links ----------
  const href = (kind, id, sec) => {
    if (single) {
      return {
        home: '#home', self: '#self', lens: id === 'self' ? '#self' : '#craft', grid: id === 'self' ? '#self--grid' : '#craft--grid', works: '#works', notes: '#notes', now: '#now', contact: '#contact',
        facet: sec ? `#f-${id}--${sec}` : `#f-${id}`, work: `#w-${id}`, note: `#n-${id}`,
      }[kind];
    }
    return {
      home: base, self: `${base}self/`, lens: id === 'self' ? `${base}self/` : base, grid: id === 'self' ? `${base}self/#facets` : `${base}#facets`, works: `${base}works/`, notes: `${base}notes/`,
      now: `${base}now/`, contact: `${base}contact/`,
      facet: `${base}facets/${id}/${sec ? '#' + sec : ''}`, work: `${base}works/${id}/`, note: `${base}notes/${id}/`,
    }[kind];
  };

  // A game hosted on the site itself: public/play/<folder>/. The one-file preview can't hold it, so it links to the live page.
  const playHref = (w) => `${single ? `https://${site.domain}/` : base}play/${w.play}/`;

  // ---------- images ----------
  // focus "x,y" (percent) keeps the face in frame wherever the picture is cropped
  const focusStyle = (m) => (m.focus && m.focus !== '50,50' ? ` style="object-position:${m.focus.split(',').map((v) => `${Number(v)}%`).join(' ')}"` : '');
  const image = (id, cls = '') => {
    const m = id && mediaById[id];
    if (!m) return '';
    const file = (w) => `media/${m.id}-${w}.webp`;
    if (single) {
      const p = path.join(ROOT, 'public', file(600));
      if (!fs.existsSync(p)) return '';
      const b64 = fs.readFileSync(p).toString('base64');
      return `<img class="${cls}" src="data:image/webp;base64,${b64}" alt="${esc(m.alt)}"${focusStyle(m)}>`;
    }
    const srcset = (m.widths || [600, 1200, 2400]).map((w) => `${base}${file(w)} ${w}w`).join(', ');
    return `<img class="${cls}" src="${base}${file(1200)}" srcset="${srcset}" sizes="(max-width:700px) 100vw, 55vw" alt="${esc(m.alt)}"${focusStyle(m)} loading="lazy" decoding="async" width="${m.width || ''}" height="${m.height || ''}">`;
  };

  // Placeholder art until a real photograph is added: soft light in the facet's tint.
  const placeholder = (f, seed = 0) => {
    const x = 25 + ((f.order * 37 + seed * 23) % 50), y = 20 + ((f.order * 53 + seed * 31) % 55);
    return `<div class="ph" style="--t:${esc(f.tint)};--x:${x}%;--y:${y}%" aria-hidden="true"><span>${esc(f.title.replace(/^The /, '')[0])}</span></div>`;
  };
  // A section's picture: one photo, or several as a calm carousel (site.js crossfades them while in view).
  const imageIds = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter((id) => mediaById[id]);
  const pictures = (v, cls) => {
    const ids = imageIds(v);
    if (ids.length < 2) return image(ids[0], cls);
    return `<div class="carousel" data-carousel>${ids.map((id, i) => `<div class="slide${i ? '' : ' on'}"${i ? ' aria-hidden="true"' : ''}>${image(id, cls)}</div>`).join('')}
    <div class="cdots" role="group" aria-label="Photographs">${ids.map((_, i) => `<button type="button" aria-label="Photograph ${i + 1} of ${ids.length}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div></div>`;
  };
  const visual = (f, v, seed) => pictures(v, 'photo') || placeholder(f, seed);

  // A place's name in the timeline index: drop a trailing ", India" unless another entry shares the name (Google, UK / India)
  const indexName = (f, s) => {
    const base = s.title.replace(/,\s*India$/, '');
    return f.sections.some((o) => o !== s && o.title.split(',')[0].trim() === base.split(',')[0].trim()) ? s.title : base;
  };
  // A timeline entry's mark: its own short form (mark:), or the initials of its name
  const markOf = (s) => s.mark || String(s.title).split(',')[0].split(/\s+/).filter((w) => /^[A-Z]/.test(w) && !/^(And|Of|The|Company|Systems)$/.test(w)).map((w) => w[0]).join('').slice(0, 4);

  // ---------- shared pieces ----------
  const lensName = (l) => site.lenses[l].name;
  const otherLens = (l) => (l === 'craft' ? 'self' : 'craft');
  const published = (f) => f.status === 'published';

  // Nitin's handwritten wordmark, traced to single pen strokes (src/wordmark.json)
  const wordmark = () => `<svg class="wordmark" viewBox="-4 -4 ${wm.w + 8} ${wm.h + 8}" aria-hidden="true" focusable="false"><g>${wm.paths.map((d) => `<path d="${d}"${parseFloat(d.slice(1)) >= (wm.softFrom ?? Infinity) && parseFloat(d.slice(1)) < (wm.softTo ?? Infinity) ? ' class="soft"' : ''}/>`).join('')}</g></svg>`;

  const header = (section) => {
    const cur = (k) => (section === k ? ' aria-current="page"' : '');
    return `<header class="top">
  <a class="mark" href="${href('home')}" aria-label="${esc(site.domain)} — home">${wordmark()}</a>
  <nav class="lens" aria-label="Lens">
    ${['craft', 'self'].map((l) => `<a data-nav="${l}" data-lens-link="${l}" href="${href('lens', l)}"${cur(l)}><span class="full">${esc(lensName(l))}</span><span class="short">${esc(site.lenses[l].short)}</span></a>`).join('<i class="dot" aria-hidden="true">·</i>')}
  </nav>
  <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-links" aria-label="Menu"><span></span><span></span></button>
  <nav class="links" id="site-links" aria-label="Site">
    <a data-nav="works" href="${href('works')}"${cur('works')}>Works</a>
    <a data-nav="notes" href="${href('notes')}"${cur('notes')}>Notes</a>
    <a data-nav="now" href="${href('now')}"${cur('now')}>Now</a>
    <a data-nav="contact" href="${href('contact')}"${cur('contact')}>Contact</a>
  </nav>
</header>`;
  };

  const lastWandered = [now.entries[0]?.date, notes[0]?.date].filter(Boolean).sort().pop();

  const footer = (lens = 'craft') => `<footer class="foot band" data-lens="${lens}">
  <p class="echo">${esc(site.footer.echo)}</p>
  <p class="grat">${esc(site.footer.gratitude?.[0] || '')}</p>
  <div class="foot-row">
    <a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a>
    <a href="${esc(site.contact.linkedin)}" rel="noopener" target="_blank">LinkedIn ↗</a>
    ${['self', 'craft'].map((to) => `<a href="${href('lens', to)}" data-lens-link="${to}" data-to-top data-show-when="${otherLens(to)}"${otherLens(to) === lens ? '' : ' hidden'}>Switch to ${esc(lensName(to))} →</a>`).join('')}
    ${single ? '' : `<a href="${base}rss.xml">RSS</a>`}
  </div>
  <p class="small">Last wandered: ${lastWandered ? monthYear(lastWandered) : '—'}</p>
</footer>`;

  // Catalyst-atom picture for the landing hero: a seeded soup of dots; the atom moves live in the browser.
  const heroArt = () => {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const dots = Array.from({ length: 150 }, () =>
      `<circle cx="${(rnd() * 600).toFixed(1)}" cy="${(rnd() * 600).toFixed(1)}" r="${(0.8 + rnd() ** 2 * 3.4).toFixed(1)}" opacity="${(0.14 + rnd() * 0.42).toFixed(2)}"/>`).join('');
    // The atom's path is generated live in the browser (src/site.js): it travels from particle to particle,
    // sparking a faint reaction at each one before heading off in a new direction.
    return `<svg class="atom" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A single atom moving through a field of particles, sparking a faint glow in each one it reaches">
  <defs><radialGradient id="atom-burst"><stop offset="0" class="burst-core" stop-opacity=".95"/><stop offset=".15" class="burst-glow" stop-opacity=".6"/><stop offset=".45" class="burst-glow" stop-opacity=".24"/><stop offset="1" class="burst-glow" stop-opacity="0"/></radialGradient></defs>
  <g class="streaks"></g>
  <g class="soup">${dots}</g>
  <g class="reactions"></g>
  <g class="meteors"></g>
  <g class="trails"></g>
  <g class="me" transform="translate(300 300)"><circle r="26" class="halo"/><g class="orbits"><ellipse rx="19" ry="6.5" class="orbit"/><ellipse rx="19" ry="6.5" class="orbit o2"/></g><circle r="7.5" class="core"/></g>
</svg>`;
  };

  // ---------- views ----------
  const tile = (f) => {
    const inner = `${visual(f, f.image, 0)}<span class="tint" style="--t:${esc(f.tint)}"></span>
      <span class="cap"><strong>${esc(f.title)}</strong><em>${esc(f.subtitle)}</em></span>${published(f) ? '' : '<span class="wip" title="Being written"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 4h3.6L18 19H6z"/><path d="M8.6 10h6.8M7.4 14.5h9.2"/><path d="M3.5 19.5h17"/></svg></span>'}`;
    return published(f)
      ? `<a class="tile" href="${href('facet', f.id)}" style="--t:${esc(f.tint)}">${inner}</a>`
      : `<div class="tile writing" style="--t:${esc(f.tint)}" aria-label="${esc(f.title)} — being written">${inner}</div>`;
  };

  const nowBand = (lens) => {
    const e = now.entries[0];
    const text = e?.[lens];
    return `<section class="nowcard" data-lens="${lens}" aria-label="Now">
      <p class="now-head"><span class="pulse" aria-hidden="true"></span><b>Now</b><span>${e ? monthYear(e.date) : ''}</span></p>
      <p class="now-text">${text ? fmt(text) : '<span class="muted">Being written.</span>'}</p>
      <a class="now-more" href="${href('now')}">All of Now →</a></section>`;
  };

  // Each lens has its own hero text; both are rendered and cross-fade when the lens changes.
  const heroText = (l, lens) => {
    const h = l === 'craft' ? { manifesto: site.manifesto, subline: site.subline, intro: site.intro, ...site.heroes?.craft } : site.heroes?.[l];
    if (!h?.manifesto) return '';
    const tag = l === lens ? 'h1' : 'p';
    return `<div class="hero-text" data-hero="${l}"${l === lens ? '' : ' aria-hidden="true"'}>
    <p class="who"><em>${esc(h.question || site.question)}</em></p>
    <${tag} class="manifesto">${esc(h.manifesto)}</${tag}>
    ${h.subline ? `<p class="sub">${esc(h.subline)}</p>` : ''}
    ${h.intro ? `<p class="intro">${fmt(h.intro)}</p>` : ''}
  </div>`;
  };

  const landing = (lens) => {
    const latestWork = works.find((w) => w.status !== 'archived' && w.type !== 'edugame') || works[0];
    const latestNote = notes[0];
    const e = now.entries[0];
    return `<div class="first">
<section class="hero band" data-lens="${lens}" data-shown="${lens}">
  <div class="hero-texts">${['craft', 'self'].map((l) => heroText(l, lens)).join('')}</div>
  <div class="hero-art">${heroArt()}</div>
  <a class="next" href="${single ? href('grid', lens) : '#facets'}" data-scroll-grid aria-label="Down to the facets"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></a>
</section>
<section class="beliefs band" data-lens="${lens}" data-shown="${lens}"><h2>My beliefs</h2><div class="belief-sets">${['craft', 'self'].map((l) => {
    const list = Array.isArray(site.beliefs) ? (l === 'craft' ? site.beliefs : []) : site.beliefs?.[l] || [];
    return list.length ? `<ol data-beliefs="${l}"${l === lens ? '' : ' aria-hidden="true"'}>${list.map((b) => `<li>${fmt(b)}</li>`).join('')}</ol>` : '';
  }).join('')}</div></section>
</div>
<section class="grid-wrap band" id="facets" data-lens="${lens}">
  <h2 class="grid-title">${['craft', 'self'].map((l) => `<span data-show-when="${l}"${l === lens ? '' : ' hidden'}>${esc(lensName(l))}</span>`).join('')}</h2>
  ${['craft', 'self'].map((l) => `<div class="lens-panel" data-lens-panel="${l}"${l === lens ? '' : ' hidden'}>
    ${nowBand(l)}
    <div class="grid">${facets.filter((f) => f.lens === l).map(tile).join('')}</div>
  </div>`).join('\n  ')}
</section>
<section class="recent band">
  ${latestWork ? `<p><span>Recently made</span><a href="${href('work', latestWork.id)}">${esc(latestWork.title)}</a></p>` : ''}
  ${latestNote ? `<p><span>Latest note</span><a href="${href('note', latestNote.slug)}">${esc(latestNote.title)}</a>${latestNote.draft ? ' <i class="draft">draft</i>' : ''}</p>` : ''}
</section>`;
  };

  const threadLink = (t) => {
    if (!t) return '';
    const f = facetById[t.facet];
    if (!f) return '';
    const sec = f.sections.find((s) => s.id === t.section) || f.planned.find((s) => s.id === t.section);
    const label = `${esc(f.title)} / ${esc(sec?.title || t.section)}`;
    return published(f) && f.sections.some((s) => s.id === t.section)
      ? `<a class="thread" href="${href('facet', f.id, t.section)}">↔ Connects to: ${label}</a>`
      : `<span class="thread soon">↔ Connects to: ${label} <i>(being written)</i></span>`;
  };

  const artifactLinks = (arts = []) =>
    arts.map((a) => {
      if (a.work && workById[a.work]) {
        const w = workById[a.work];
        return `<a class="art" href="${href('work', w.id)}" data-open-work="${esc(w.id)}">→ ${esc(w.title)}</a>`;
      }
      if (a.url) return `<a class="art" href="${esc(a.url)}" target="_blank" rel="noopener">↗ ${esc(a.label || a.url)}</a>`;
      return '';
    }).join('');

  const workTemplate = (w) => `<template data-work="${esc(w.id)}">${workBody(w, true)}</template>`;

  const facetView = (f) => {
    const lensFacets = facets.filter((x) => x.lens === f.lens && published(x));
    const i = lensFacets.indexOf(f);
    const next = lensFacets[(i + 1) % lensFacets.length];
    const timeline = f.layout === 'timeline';
    const usedWorks = new Set([...(f.pinned || []), ...f.sections.flatMap((s) => (s.artifacts || []).map((a) => a.work))].filter((id) => workById[id]));
    const secs = f.sections.map((s, n) => `<section class="sec${timeline ? ' tl' : ''}${timeline && imageIds(s.image).length ? ' has-photo' : ''}" data-sec="${esc(s.id)}"${single ? '' : ` id="${esc(s.id)}"`}>
  ${timeline ? '' : `<div class="sec-visual">${visual(f, s.image, n + 1)}</div>`}
  <div class="sec-copy">
    ${timeline ? `<div class="tl-head"><span class="tl-mark" aria-hidden="true">${esc(markOf(s))}</span>` : ''}<p class="num">${pad(n + 1)} / ${esc(s.title)}${s.when ? ` <span>${esc(s.when)}</span>` : ''}</p>${timeline ? '</div>' : ''}
    ${s.meta ? `<p class="meta">${fmt(s.meta)}</p>` : ''}
    ${timeline && imageIds(s.image).length ? `<figure class="tl-photo">${pictures(s.image, 'tl-img')}</figure>` : ''}
    ${s.story ? `<p class="story">${fmt(s.story)}</p>` : ''}
    ${s.belief ? `<p class="belief">${fmt(s.belief)}</p>` : ''}
    ${s.tags?.length ? `<p class="tags">${s.tags.map(esc).join(' • ')}</p>` : ''}
    ${(s.artifacts?.length || s.thread) ? `<div class="triggers">${artifactLinks(s.artifacts)}${threadLink(s.thread)}</div>` : ''}
  </div>
</section>`).join('');
    return `<nav class="crumb" aria-label="Breadcrumb">
  <a href="${href('grid', f.lens)}">← Grid</a>
  <span>${esc(lensName(f.lens))} / <b>${esc(f.title)}</b></span>
  <a href="${href('facet', next.id)}">Next: ${esc(next.title)} →</a>
</nav>
<div class="progress" aria-hidden="true"><span></span></div>
<section class="facet-intro" style="--t:${esc(f.tint)}">
  <p class="lensname">${esc(lensName(f.lens))}</p>
  <h1>${esc(f.title)}</h1>
  <p class="sub">${esc(f.subtitle)}</p>
  ${f.opener ? `<p class="opener">${fmt(f.opener)}</p>` : ''}
  ${timeline ? `<nav class="tl-index" aria-label="All the places" style="--rows:${Math.ceil(f.sections.length / 2)}"><ol>${f.sections.map((s, n) => `<li><a href="${href('facet', f.id, s.id)}"><span class="ti-n">${pad(n + 1)}</span><span class="ti-t"${s.short ? ` title="${esc(s.title)}"` : ''}>${esc(s.short || indexName(f, s))}</span>${s.when ? `<span class="ti-y">${esc(s.when)}</span>` : ''}</a></li>`).join('')}</ol></nav>` : ''}
  <p class="scroll-hint">Scroll ↓</p>
</section>
<div class="secs${timeline ? ' timeline' : ''}" style="--t:${esc(f.tint)}">${secs}</div>
<nav class="rail" aria-label="Sections">${f.sections.map((s, n) => `<a href="${href('facet', f.id, s.id)}" title="${esc(s.title)}"><span class="vh">${pad(n + 1)} ${esc(s.title)}</span></a>`).join('')}</nav>
<section class="facet-end band" style="--t:${esc(f.tint)}">
  ${f.closer ? `<p class="closer">${fmt(f.closer)}</p>` : ''}
  ${(f.pinned || []).length ? `<h2>Pinned works</h2><ul class="pins">${f.pinned.filter((id) => workById[id]).map((id) => `<li><a href="${href('work', id)}" data-open-work="${esc(id)}">→ ${esc(workById[id].title)}</a></li>`).join('')}</ul>` : ''}
  ${f.id === 'forge' && site.contact.cv && !single ? `<p><a href="${base}${esc(site.contact.cv)}">Download CV (PDF)</a></p>` : ''}
  ${notes.filter((n) => n.facets.includes(f.id)).slice(0, 3).map((n) => `<p><a href="${href('note', n.slug)}">Note: ${esc(n.title)}</a></p>`).join('')}
  <nav class="ending" aria-label="Where next">
    <a href="${href('facet', next.id)}"><small>Next facet</small><b>${esc(next.title)} →</b><i>${esc(next.subtitle)}</i></a>
    <a href="${href('lens', otherLens(f.lens))}"><small>The other lens</small><b>${esc(lensName(otherLens(f.lens)))} →</b><i>${esc(otherLens(f.lens) === 'self' ? site.heroes.self.manifesto : site.manifesto)}</i></a>
  </nav>
</section>
${single ? '' : [...usedWorks].map((id) => workTemplate(workById[id])).join('')}`;
  };

  function workBody(w, inDrawer = false) {
    const fl = w.facets.filter((id) => facetById[id]).map((id) => facetById[id]);
    return `<article class="work">
  <p class="kicker">${esc(TYPE_LABEL[w.type] || w.type)} · ${esc(w.year)} · ${esc(STATUS_LABEL[w.status] || w.status)}</p>
  <h${inDrawer ? 2 : 1}>${esc(w.title)}</h${inDrawer ? 2 : 1}>
  ${image(w.cover, 'cover')}
  <p class="lede">${fmt(w.description)}</p>
  ${w.role ? `<p><b>My role.</b> ${fmt(w.role)}</p>` : ''}
  ${w.play ? `<p><a class="play" href="${esc(playHref(w))}">Play ${esc(w.title)} →</a></p>` : ''}
  ${w.links.length ? `<ul class="wlinks">${w.links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">↗ ${esc(l.label)}</a></li>`).join('')}</ul>` : ''}
  ${fl.length ? `<p class="small">Facets: ${fl.map((f) => (published(f) ? `<a href="${href('facet', f.id)}">${esc(f.title)}</a>` : esc(f.title))).join(', ')}</p>` : ''}
  ${inDrawer ? `<p class="small"><a href="${href('work', w.id)}">Open as its own page →</a></p>` : `<p class="small"><a href="${href('works')}">← All works</a></p>`}
</article>`;
  }

  const worksView = () => {
    const types = [...new Set(works.map((w) => w.type))];
    const lensOf = (w) => [...new Set(w.facets.map((id) => facetById[id]?.lens).filter(Boolean))].join(' ');
    const list = (ws) => `<ol class="wlist">${ws.map((w) => `<li data-type="${esc(w.type)}" data-lens="${esc(lensOf(w))}">
    <span class="yr">${esc(w.year)}</span>
    <a href="${href('work', w.id)}"><b>${esc(w.title)}</b><span>${fmt(w.description)}</span></a>
    ${w.play ? `<a class="play" href="${esc(playHref(w))}" aria-label="Play ${esc(w.title)}">Play →</a>` : `<span class="ty">${esc(TYPE_LABEL[w.type] || w.type)}</span>`}</li>`).join('')}</ol>`;
    // Edugames have their own shelf below the main list: a picture, a line and a way to play. A game hosted here opens
    // in place; any other opens its first link in a new tab, with that link's label on the button.
    const edugames = works.filter((w) => w.type === 'edugame').sort((a, b) => !!b.play - !!a.play);
    const playButton = (w) => (w.play ? `<a class="play" href="${esc(playHref(w))}" aria-label="Play ${esc(w.title)}">Play →</a>`
      : w.links[0] ? `<a class="play" href="${esc(w.links[0].url)}" target="_blank" rel="noopener">${esc(w.links[0].label)} ↗</a>` : '');
    const shelf = (ws) => `<ol class="wlist shelf">${ws.map((w) => `<li data-type="${esc(w.type)}" data-lens="${esc(lensOf(w))}">
    <a href="${href('work', w.id)}">${image(w.cover, 'shot')}<b>${esc(w.title)}</b><span>${fmt(w.description)}</span></a>
    ${playButton(w)}</li>`).join('')}</ol>`;
    return `<section class="band page-head"><h1>Works</h1><p class="sub">Everything I've made or published — products, papers, talks, pictures.</p></section>
<section class="band works">
  <div class="filters">
    <div data-filter-group="type"><button aria-pressed="true" data-value="all">All</button>${types.map((t) => `<button aria-pressed="false" data-value="${esc(t)}">${esc(TYPE_LABEL[t] || t)}</button>`).join('')}</div>
    <div data-filter-group="lens"><button aria-pressed="true" data-value="all">Both lenses</button><button aria-pressed="false" data-value="craft">Craft</button><button aria-pressed="false" data-value="self">Self</button></div>
  </div>
  ${list(works.filter((w) => w.type !== 'edugame'))}
  ${edugames.length ? `<div class="wgroup"><h2 id="edugames">Edugames</h2><p class="sub">Small games that make practice feel like play.</p>
  ${shelf(edugames)}</div>` : ''}
  <p class="empty" hidden>Nothing here yet for that filter.</p>
</section>`;
  };

  const notesView = () => `<section class="band page-head"><h1>Notes</h1><p class="sub">Thinking in public. Short notes, and the occasional essay.</p></section>
<section class="band notes">${notes.length ? `<ol class="nlist">${notes.map((n) => `<li><time datetime="${esc(n.date)}">${longDate(n.date)}</time><a href="${href('note', n.slug)}">${esc(n.title)}</a><span>${n.weight === 'essay' ? 'Essay' : 'Note'}${n.draft ? ' · <i class="draft">draft</i>' : ''}</span></li>`).join('')}</ol>` : '<p class="muted">The first note is being written.</p>'}</section>`;

  const noteView = (n) => {
    const words = n.body.split(/\s+/).filter(Boolean).length;
    return `<article class="band note">
  <p class="kicker"><time datetime="${esc(n.date)}">${longDate(n.date)}</time> · ${n.weight === 'essay' ? 'Essay' : 'Note'} · ${Math.max(1, Math.round(words / 220))} min${n.draft ? ' · <i class="draft">draft</i>' : ''}</p>
  <h1>${esc(n.title)}</h1>
  <div class="prose">${marked.parse(n.body)}</div>
  <p class="small"><a href="${href('notes')}">← All notes</a></p>
</article>`;
  };

  const nowView = () => {
    const [cur, ...past] = now.entries;
    return `<section class="band page-head"><h1>Now</h1><p class="sub">What I'm doing, learning and wrestling with this season.${cur ? ` Updated ${longDate(cur.date)}.` : ''}</p></section>
<section class="band now-cur">
  ${['craft', 'self'].map((l) => `<div><h2>${esc(lensName(l))}</h2><p>${cur?.[l] ? fmt(cur[l]) : '<span class="muted">Being written.</span>'}</p></div>`).join('')}
</section>
${past.length ? `<section class="band now-past"><h2>Earlier</h2>${past.map((e) => `<details><summary>${monthYear(e.date)}</summary>${['craft', 'self'].filter((l) => e[l]).map((l) => `<p><b>${esc(site.lenses[l].short)}.</b> ${fmt(e[l])}</p>`).join('')}</details>`).join('')}</section>` : ''}`;
  };

  const contactView = () => `<section class="band page-head"><h1>Contact</h1><p class="sub">For work, collaboration, or just to say hello.</p></section>
<section class="band contact">
  <p><span>Email</span><a href="mailto:${esc(site.contact.email)}">${esc(site.contact.email)}</a></p>
  <p><span>LinkedIn</span><a href="${esc(site.contact.linkedin)}" target="_blank" rel="noopener">${esc(site.contact.linkedin.replace(/^https?:\/\/(www\.)?/, ''))} ↗</a></p>
  ${site.contact.booking ? `<p><span>Book a call</span><a href="${esc(site.contact.booking)}" target="_blank" rel="noopener">Pick a time ↗</a></p>` : ''}
  <p><span>CV</span>${site.contact.cv && !single ? `<a href="${base}${esc(site.contact.cv)}">Download CV (PDF)</a>` : '<span class="muted">Coming soon.</span>'}</p>
</section>`;

  // ---------- page list ----------
  const pages = [
    { id: 'home', path: '', title: `${site.domain} — ${site.question}`, section: 'craft', lens: 'craft', html: landing('craft') },
    { id: 'self', path: 'self/', title: `${site.domain} — ${site.heroes?.self?.question || site.lenses.self.name}`, section: 'self', lens: 'self', html: landing('self') },
    ...facets.filter(published).map((f) => ({
      id: `f-${f.id}`, path: `facets/${f.id}/`, title: `${f.title} — ${site.name}`, section: f.lens, lens: f.lens, snap: true, html: facetView(f),
    })),
    { id: 'works', path: 'works/', title: `Works — ${site.name}`, section: 'works', html: worksView() },
    ...works.map((w) => ({ id: `w-${w.id}`, path: `works/${w.id}/`, title: `${w.title} — ${site.name}`, section: 'works', html: `<section class="band">${workBody(w)}</section>` })),
    { id: 'notes', path: 'notes/', title: `Notes — ${site.name}`, section: 'notes', html: notesView() },
    ...notes.map((n) => ({ id: `n-${n.slug}`, path: `notes/${n.slug}/`, title: `${n.title} — ${site.name}`, section: 'notes', html: noteView(n) })),
    { id: 'now', path: 'now/', title: `Now — ${site.name}`, section: 'now', html: nowView() },
    { id: 'contact', path: 'contact/', title: `Contact — ${site.name}`, section: 'contact', html: contactView() },
  ];

  // ---------- documents ----------
  const css = fs.readFileSync(path.join(ROOT, 'src/site.css'), 'utf8');
  const wm = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/wordmark.json'), 'utf8'));
  const js = fs.readFileSync(path.join(ROOT, 'src/site.js'), 'utf8');
  const fonts = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..600;1,6..72,300..500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">`;
  const drawer = `<div id="drawer" class="drawer" hidden><div class="drawer-backdrop"></div>
  <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="Details"><button class="drawer-close" type="button" aria-label="Close">×</button><div id="drawer-body"></div></div></div>`;
  const head = (title, desc) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><script>(function(){var seen=false;try{seen=!!sessionStorage.getItem('wm-drawn')}catch(e){}if(!seen&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('wm-draw')})()</script><meta name="description" content="${esc(desc)}">${fonts}<style>${css}</style>`;
  const desc = `${site.name}. ${site.manifesto} ${site.subline}`;

  function renderPage(p) {
    return `<!DOCTYPE html>
<html lang="en" data-mode="pages"${p.snap ? ' class="snap"' : ['home', 'self', '404'].includes(p.id) ? ' class="on-landing over-hero"' : ''}><head>${head(p.title, desc)}
${p.id === 'home' ? `<link rel="alternate" type="application/rss+xml" title="Notes" href="${base}rss.xml">` : ''}</head>
<body>${header(p.section)}<main data-view="${p.id}">${p.html}</main>${footer(p.lens)}${drawer}<script>${js}</script></body></html>`;
  }

  function renderSingle() {
    return `<!DOCTYPE html>
<html lang="en" data-mode="single" class="on-landing over-hero"><head>${head(`${site.domain} — ${site.question}`, desc)}</head>
<body>${header('craft')}
${pages.filter((p) => p.id !== 'self').map((p) => `<main data-view="${p.id}" data-title="${esc(p.title)}" data-section="${p.section}"${p.snap ? ' data-snap="1"' : ''}${p.id === 'home' ? '' : ' hidden'}>${p.html}${footer(p.lens)}</main>`).join('\n')}
${works.map(workTemplate).join('')}
${drawer}<p class="preview-flag">Prototype preview · placeholder images · <mark class="todo"><b>ADD</b></mark> marks text to write</p>
<script>${js}</script></body></html>`;
  }

  function renderRss() {
    const url = `https://${site.domain}${base}`;
    return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(site.name)} — Notes</title><link>${url}</link><description>${esc(site.manifesto)}</description>
${notes.map((n) => `<item><title>${esc(n.title)}</title><link>${url}notes/${n.slug}/</link><guid>${url}notes/${n.slug}/</guid><pubDate>${new Date(n.date + 'T00:00:00Z').toUTCString()}</pubDate></item>`).join('\n')}
</channel></rss>`;
  }

  return { pages, renderPage, renderSingle, renderRss };
}
