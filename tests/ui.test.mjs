// Behaviour tests for the built site (dist/). They guard the feel of the site, not just its markup:
// calm lens transitions, calm scrolling, highlights and the first-screen layout, on desktop and phone.
// Run: npm run build && npm run test:ui   (CI runs them on every push; needs Chrome/Chromium)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROME = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));

const DESKTOP = { width: 1366, height: 768 };
const PHONE = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server, base, browser;
before(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/ is missing — run `npm run build` first');
  if (!CHROME) {
    if (process.env.CI) throw new Error('Chrome not found (set CHROME_PATH)');
    return;
  }
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' };
  server = http.createServer((req, res) => {
    let p = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!p.startsWith(DIST) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }).end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
  browser = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
});
after(async () => { await browser?.close(); server?.close(); });

const skip = () => !CHROME && 'Chrome not available (set CHROME_PATH)';

async function open(url, viewport, { reducedMotion = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  // headless Chrome reports no hover-capable pointer; a desktop reader has a mouse, a phone does not
  const pointer = viewport.hasTouch ? ['none', 'coarse'] : ['hover', 'fine'];
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setEmulatedMedia', { features: [
    { name: 'hover', value: pointer[0] }, { name: 'any-hover', value: pointer[0] },
    { name: 'pointer', value: pointer[1] }, { name: 'any-pointer', value: pointer[1] },
    { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
  ] });
  // Chrome ignores the hover emulation for matchMedia(), which site.js reads — answer it as the device would
  if (!viewport.hasTouch) await page.evaluateOnNewDocument(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/\(\s*hover\s*:\s*none\s*\)/.test(q) ? { ...mm(q), matches: false, media: q } : mm(q));
  });
  await page.goto(base + url, { waitUntil: 'networkidle0' });
  await sleep(300);
  return page;
}

// Opacity as the reader sees it: 0 when not laid out, else the computed opacity of the element.
const shownOpacity = (page, sel) => page.$eval(sel, (el) => {
  const cs = getComputedStyle(el);
  return cs.display === 'none' || el.getClientRects().length === 0 ? 0 : parseFloat(cs.opacity);
});

// Click the lens toggle and sample both texts until things settle.
async function sampleSwitch(page, to, from, attr, ms = 3200) {
  await page.click(`.top [data-lens-link="${to}"]`);
  const t0 = Date.now(), samples = [];
  while (Date.now() - t0 < ms) {
    samples.push({ t: Date.now() - t0, inc: await shownOpacity(page, `[${attr}="${to}"]`), out: await shownOpacity(page, `[${attr}="${from}"]`) });
    await sleep(40);
  }
  return samples;
}

function assertCalmSwitch(samples, label) {
  const last = samples.at(-1);
  assert.equal(last.inc, 1, `${label}: the new text should end fully visible`);
  assert.equal(last.out, 0, `${label}: the old text should end hidden`);
  const early = samples.filter((s) => s.t < 120);
  assert.ok(early.every((s) => s.inc < 0.9), `${label}: the new text appeared at once — the calm transition is gone`);
  const mid = samples.filter((s) => (s.inc > 0.05 && s.inc < 0.95) || (s.out > 0.05 && s.out < 0.95));
  assert.ok(mid.length >= 3, `${label}: no in-between frames — the text snapped instead of fading`);
  const settle = samples.find((s) => s.inc === 1 && s.out === 0);
  assert.ok(settle && settle.t >= 500, `${label}: the switch finished in ${settle?.t}ms — too fast to feel calm`);
}

for (const [name, vp] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  test(`${name}: hero text changes calmly between the lenses`, { skip: skip() }, async () => {
    const page = await open('/', vp);
    assertCalmSwitch(await sampleSwitch(page, 'self', 'craft', 'data-hero'), `${name} hero → self`);
    assertCalmSwitch(await sampleSwitch(page, 'craft', 'self', 'data-hero'), `${name} hero → craft`);
    await page.close();
  });

  test(`${name}: beliefs change calmly between the lenses`, { skip: skip() }, async () => {
    const page = await open('/', vp);
    assertCalmSwitch(await sampleSwitch(page, 'self', 'craft', 'data-beliefs'), `${name} beliefs → self`);
    await page.close();
  });

  test(`${name}: a quick double toggle settles on the right lens`, { skip: skip() }, async () => {
    const page = await open('/', vp);
    await page.click('.top [data-lens-link="self"]');
    await sleep(150);
    await page.click('.top [data-lens-link="craft"]');
    await sleep(3000);
    assert.equal(await shownOpacity(page, '[data-hero="craft"]'), 1);
    assert.equal(await shownOpacity(page, '[data-hero="self"]'), 0);
    assert.equal(await shownOpacity(page, '[data-beliefs="craft"]'), 1);
    await page.close();
  });

  test(`${name}: the down arrow glides to the facets`, { skip: skip() }, async () => {
    const page = await open('/', vp);
    await page.click('.next');
    await sleep(350);
    const mid = await page.evaluate(() => scrollY);
    await sleep(3200);
    const end = await page.evaluate(() => scrollY);
    assert.ok(end > 200, 'the arrow should scroll down to the facets');
    assert.ok(mid > 0 && mid < end * 0.9, `scroll jumped (at 350ms: ${mid}px of ${end}px) — it should glide`);
    await page.close();
  });

  test(`${name}: reduced motion switches lenses at once`, { skip: skip() }, async () => {
    const page = await open('/', vp, { reducedMotion: true });
    await page.click('.top [data-lens-link="self"]');
    await sleep(80);
    assert.equal(await shownOpacity(page, '[data-hero="self"]'), 1);
    assert.equal(await shownOpacity(page, '[data-hero="craft"]'), 0);
    await page.close();
  });
}

test('phone: the first screen shows the hero text at the bottom and the beliefs heading', { skip: skip() }, async () => {
  for (const url of ['/', '/self/']) {
    const page = await open(url, PHONE);
    const m = await page.evaluate(() => {
      const hero = document.querySelector('.hero').getBoundingClientRect();
      const h = document.querySelector('.hero'); const text = h.querySelector(`[data-hero="${h.dataset.shown}"]`).getBoundingClientRect();
      const h2 = document.querySelector('.beliefs h2').getBoundingClientRect();
      return { gap: hero.bottom - text.bottom, h2: h2.bottom, vh: innerHeight };
    });
    assert.ok(m.gap <= 48, `${url}: hero text should sit at the bottom of the field (gap ${m.gap}px)`);
    assert.ok(m.h2 <= m.vh, `${url}: "My beliefs" should be visible on the first screen`);
    await page.close();
  }
});

test('desktop: the facet grid fits one screen', { skip: skip() }, async () => {
  for (const url of ['/', '/self/']) {
    const page = await open(url, DESKTOP);
    await page.evaluate(() => { const g = document.getElementById('facets'); scrollTo(0, g.offsetTop - document.querySelector('.top').offsetHeight); });
    await sleep(200);
    const m = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('.lens-panel:not([hidden]) .tile')];
      return { bottom: Math.max(...tiles.map((t) => t.getBoundingClientRect().bottom)), vh: innerHeight };
    });
    assert.ok(m.bottom <= m.vh + 1, `${url}: the last tile ends at ${m.bottom}px, below the ${m.vh}px screen`);
    await page.close();
  }
});

const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 1; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };

test('desktop: the Now card outline appears only on hover', { skip: skip() }, async () => {
  const page = await open('/', DESKTOP);
  const card = '.lens-panel:not([hidden]) .nowcard';
  await page.$eval(card, (el) => el.scrollIntoView({ block: 'center' }));
  await page.mouse.move(5, 5);
  await sleep(2800); // let any colour transition settle
  assert.equal(alpha(await page.$eval(card, (el) => getComputedStyle(el).borderTopColor)), 0, 'outline should be invisible at rest');
  await page.hover(card);
  await sleep(2800);
  assert.ok(alpha(await page.$eval(card, (el) => getComputedStyle(el).borderTopColor)) > 0.5, 'outline should show on hover');
  await page.close();
});

test('phone: the Now card outline appears when scrolled to, like the tiles', { skip: skip() }, async () => {
  const page = await open('/', PHONE);
  const card = '.lens-panel:not([hidden]) .nowcard';
  assert.equal(await page.$eval(card, (el) => el.classList.contains('lit')), false);
  await page.$eval(card, (el) => el.scrollIntoView({ block: 'center' }));
  await sleep(600);
  assert.equal(await page.$eval(card, (el) => el.classList.contains('lit')), true, 'the Now card should light up in the middle of the screen');
  await page.close();
});

test('every transition on the landing page uses the motion tokens', { skip: skip() }, async () => {
  const page = await open('/', DESKTOP);
  const bad = await page.evaluate(() => {
    const ok = new Set(['0s', '0.5s', '0.9s', '1.4s', '2.4s', '0.63s']);
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      for (const d of cs.transitionDuration.split(', ')) if (!ok.has(d)) out.push(`${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className} ${d}`);
      for (const d of cs.animationDuration.split(', ')) if (d !== '0s' && cs.animationName !== 'none' && !ok.has(d) && parseFloat(d) < 9) out.push(`${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className} anim ${d}`);
    }
    return [...new Set(out)].slice(0, 10);
  });
  assert.deepEqual(bad, [], 'durations outside the motion tokens (.5s .9s 1.4s 2.4s, or ≥9s ambient)');
  await page.close();
});

test('wide desktop: facet sections keep to the 1320px column', { skip: skip() }, async () => {
  const page = await open('/facets/builder/', { width: 2560, height: 1300 });
  const m = await page.$eval('.sec .sec-visual', (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, vw: innerWidth }; });
  const edge = (m.vw - 1320) / 2;
  assert.ok(m.left >= edge - 1, `the section picture starts at ${m.left}px, outside the ${edge}px column edge`);
  await page.close();
});

for (const [name, url, sel] of [['section photo', '/facets/builder/', '#engineer'], ['timeline photo', '/facets/forge/', '#ti']]) {
  test(`desktop: a ${name} rests in black and white and calmly colours when in focus`, { skip: skip() }, async () => {
    const page = await open(url, DESKTOP);
    const img = `${sel} img`;
    const grey = () => page.$eval(img, (el) => getComputedStyle(el).filter);
    await page.mouse.move(5, 5);
    await page.evaluate(() => scrollTo(0, 0));
    await sleep(2800);
    assert.match(await grey(), /grayscale\(1\)/, 'out of focus the photo should be black and white');
    await page.$eval(sel, (el) => { document.documentElement.style.scrollBehavior = 'auto'; el.scrollIntoView({ block: 'center' }); });
    await sleep(400);
    const mid = await grey();
    assert.match(mid, /grayscale\(0\.\d+\)/, `the colour should arrive gradually (at 400ms: ${mid})`);
    await sleep(2600);
    assert.ok(!/grayscale\(1\)/.test(await grey()) && /none|grayscale\(0\)/.test(await grey()), 'in focus the photo should be in full colour');
    await page.close();
  });
}

test('desktop: the catalyst atom sparks a faint reaction that blooms and fades, and none in the Self lens', { skip: skip() }, async () => {
  const page = await open('/', DESKTOP);
  // Craft: within a while the atom reaches a particle; a glow appears, stays faint, and later fades away
  let peak = 0, seen = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && !seen) {
    const op = await page.$$eval('svg.atom .reactions circle', (cs) => Math.max(0, ...cs.map((c) => +c.getAttribute('opacity') || 0)));
    if (op > 0) { seen = true; peak = op; }
    await sleep(100);
  }
  assert.ok(seen, 'a reaction glow appears in the Craft lens');
  for (let i = 0; i < 12; i++) {
    peak = Math.max(peak, await page.$$eval('svg.atom .reactions circle', (cs) => Math.max(0, ...cs.map((c) => +c.getAttribute('opacity') || 0))));
    await sleep(100);
  }
  assert.ok(peak <= 0.85, `the burst stays soft (peak opacity ${peak})`);
  const outline = await page.$$eval('svg.atom .reactions circle', (cs) => cs.some((c) => getComputedStyle(c).stroke !== 'none'));
  assert.equal(outline, false, 'the burst has no outline');
  // Self: leftover glows fade out and no new reactions start
  await page.click('.top [data-lens-link="self"]');
  await sleep(6000);
  const left = await page.$$eval('svg.atom .reactions circle', (cs) => cs.length);
  assert.equal(left, 0, 'no reactions remain in the Self lens');
  await page.close();
});

// Every page, at the widths people really use: no paragraph may be squeezed into a narrow column.
test('no page squeezes its text on wide or full-HD screens', { skip: skip() }, async () => {
  const pages = ['/', '/self/', '/works/', '/notes/', '/now/', '/contact/',
    ...fs.readdirSync(path.join(DIST, 'facets')).map((f) => `/facets/${f}/`)];
  const problems = [];
  for (const vp of [{ width: 2560, height: 1300 }, { width: 1920, height: 1080 }, DESKTOP]) {
    for (const url of pages) {
      const page = await open(url, vp);
      const bad = await page.evaluate(() => [...document.querySelectorAll('main p, main h1, main h2, main li')]
        .filter((el) => el.getClientRects().length && el.textContent.trim().length > 40)
        .map((el) => ({ w: el.getBoundingClientRect().width, t: el.textContent.trim().slice(0, 40) }))
        .filter((x) => x.w < 280));
      bad.slice(0, 2).forEach((b) => problems.push(`${vp.width}px ${url}: "${b.t}…" is only ${Math.round(b.w)}px wide`));
      await page.close();
    }
  }
  assert.deepEqual(problems, []);
});

// Phone hero: the words wait below the edge; dragging moves them with the finger while the page holds still;
// a flick hands them to a spring that settles and locks them; a short slow drag eases them back; then the page scrolls.
const heroState = (page) => page.evaluate(() => {
  const hero = document.querySelector('.hero'), shown = hero.querySelector(`[data-hero="${hero.dataset.shown}"]`);
  const edge = hero.querySelector('.hero-texts').getBoundingClientRect().bottom;
  const intro = shown.querySelector('.intro').getBoundingClientRect();
  return { introVisible: Math.max(0, Math.min(intro.bottom, edge) - intro.top), introH: intro.height,
    who: parseFloat(getComputedStyle(shown.querySelector('.who')).opacity), y: scrollY,
    beliefs: Math.round(document.querySelector('.beliefs h2').getBoundingClientRect().top),
    revealing: hero.classList.contains('revealing') };
});
// a touch drag through the page's own event handlers (CDP touch events)
async function drag(page, fromY, toY, ms, steps = Math.max(2, Math.round(ms / 16))) {
  const cdp = await page.createCDPSession();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: fromY }] });
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: fromY + ((toY - fromY) * k) / steps }] });
    await sleep(ms / steps);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('phone: hero words follow a slow drag, ease back if let go early, and lock after a flick', { skip: skip() }, async () => {
  for (const url of ['/', '/self/']) {
    const page = await open(url, PHONE);
    const s0 = await heroState(page);
    assert.equal(s0.introVisible, 0, `${url}: the paragraph should wait out of sight on first open`);
    assert.equal(s0.who, 0, `${url}: the question should be hidden on first open`);
    // a short, slow drag: the words follow the finger, the page holds still, and on release they ease back
    await drag(page, 600, 560, 500);
    const s1 = await heroState(page);
    assert.ok(s1.introVisible > 0, `${url}: a slow drag should move the words with the finger`);
    assert.equal(s1.y, 0, `${url}: the page should hold still while the words move`);
    await sleep(1400);
    assert.equal((await heroState(page)).introVisible, 0, `${url}: let go early and slowly, the words should ease back`);
    // a quick flick: the spring carries them the rest of the way and locks them
    await drag(page, 600, 480, 0, 2);                       // two quick moves: a real flick's speed
    await sleep(1600);
    const s2 = await heroState(page);
    assert.equal(s2.revealing, false, `${url}: after a flick the words should settle and lock`);
    assert.ok(Math.abs(s2.introVisible - s2.introH) < 1.5, `${url}: the paragraph should be fully out`);
    assert.equal(s2.who, 1);
    assert.equal(s2.y, 0);
    assert.equal(s2.beliefs, s0.beliefs, `${url}: "My beliefs" should not move during the reveal`);
    // at the top, a small slow swipe down on the hero nudges the words and they spring home …
    await drag(page, 380, 420, 500);
    await sleep(1400);
    const s3 = await heroState(page);
    assert.equal(s3.revealing, false, `${url}: a nudge down should spring the words back into place`);
    // … and a quick swipe down tucks them away again, with the page still at the top
    await drag(page, 380, 520, 0, 2);
    await sleep(1600);
    const s4 = await heroState(page);
    assert.equal(s4.introVisible, 0, `${url}: a swipe down on the hero should push the words back down`);
    assert.equal(s4.y, 0);
    assert.equal(s4.beliefs, s0.beliefs, `${url}: "My beliefs" should not move`);
    // bring them back, then the page scrolls
    await drag(page, 600, 480, 0, 2);
    await sleep(1600);
    assert.equal((await heroState(page)).revealing, false);
    await page.mouse.move(200, 400);
    await page.mouse.wheel({ deltaY: 400 });
    await sleep(700);
    assert.ok((await heroState(page)).y > 100, `${url}: once the words lock, the page should scroll`);
    await page.close();
  }
});

test('phone: a swipe down that starts below the hero never hides the words', { skip: skip() }, async () => {
  const page = await open('/', PHONE);
  await drag(page, 600, 480, 0, 2);
  await sleep(1600);
  const y = await page.$eval('.beliefs', (el) => Math.round(el.getBoundingClientRect().top + 40));
  await drag(page, y, y + 140, 0, 2);
  await sleep(1400);
  assert.equal((await heroState(page)).revealing, false, 'the words should stay in place');
  await page.close();
});

test('phone: the mouse wheel reveals the hero words too', { skip: skip() }, async () => {
  const page = await open('/', PHONE);
  await page.mouse.move(200, 400);
  await page.mouse.wheel({ deltaY: 160 });
  await sleep(1600);
  const s = await heroState(page);
  assert.equal(s.revealing, false);
  assert.equal(s.y, 0, 'the wheel should bring the words in before moving the page');
  await page.close();
});

test('phone: Craft and Self keep the hero the same height', { skip: skip() }, async () => {
  const page = await open('/', PHONE);
  const m = () => page.evaluate(() => [document.querySelector('.hero').offsetHeight, Math.round(document.querySelector('.beliefs').getBoundingClientRect().bottom)]);
  const before = await m();
  await page.click('.top [data-lens-link="self"]');
  await sleep(3000);
  assert.deepEqual(await m(), before, 'switching lenses changed the hero or beliefs height');
  await page.close();
});

test('phone + reduced motion: the hero shows everything at once', { skip: skip() }, async () => {
  const page = await open('/', PHONE, { reducedMotion: true });
  assert.equal(await page.$eval('.hero', (el) => el.classList.contains('revealing')), false);
  assert.equal(await page.$eval('[data-hero="craft"] .who', (el) => getComputedStyle(el).opacity), '1');
  await page.close();
});

// A section with several photographs: a calm carousel that moves on by itself while in view, and by the dots.
test('desktop: a photo carousel crossfades on its own while in view, and the dots pick a photo', { skip: skip() }, async () => {
  const page = await open('/facets/forge/', DESKTOP);
  const c = '#pec [data-carousel]';
  const on = () => page.$$eval(`${c} .slide`, (ss) => ss.findIndex((s) => s.classList.contains('on')));
  assert.equal(await on(), 0);
  await page.$eval('#pec', (el) => { document.documentElement.style.scrollBehavior = 'auto'; el.scrollIntoView({ block: 'center' }); });
  await page.mouse.move(5, 5);
  await sleep(7600);
  assert.equal(await on(), 1, 'after one dwell in view, the next photo should be showing');
  await page.click(`${c} .cdots button:nth-child(4)`);
  await sleep(300);
  assert.equal(await on(), 3);
  const op = await page.$eval(`${c} .slide:nth-child(4)`, (el) => parseFloat(getComputedStyle(el).opacity));
  assert.ok(op > 0 && op < 1, `the photo should fade in, not snap (opacity ${op} at 300ms)`);
  assert.equal(await page.$eval(`${c} .cdots button:nth-child(4)`, (b) => b.getAttribute('aria-current')), 'true');
  await page.close();
});

test('the Forge index lists every place and glides to it', { skip: skip() }, async () => {
  const page = await open('/facets/forge/', DESKTOP);
  const n = await page.$$eval('.tl-index li', (l) => l.length);
  assert.equal(n, await page.$$eval('.secs .sec', (l) => l.length), 'every timeline entry should be in the index');
  await page.click('.tl-index li:nth-child(4) a');
  await sleep(350);
  const id = await page.$eval('.tl-index li:nth-child(4) a', (a) => new URL(a.href).hash.slice(1));
  const mid = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, id);
  await sleep(3200);
  const end = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, id);
  assert.ok(end < 220 && end > 0, `the entry should end near the top (at ${end}px)`);
  assert.ok(mid > end + 50, 'the jump should glide, not snap');
  await page.close();
});

test('phone: every Forge index entry stays on one line', { skip: skip() }, async () => {
  for (const width of [390, 360]) {
    const page = await open('/facets/forge/', { ...PHONE, width });
    const tall = await page.$$eval('.tl-index .ti-t', (els) => els.filter((e) => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5).map((e) => e.textContent));
    const cut = await page.$$eval('.tl-index .ti-t', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    assert.deepEqual(tall, [], `${width}px: entries wrap onto two lines`);
    if (width === 390) assert.deepEqual(cut, [], `${width}px: entries are cut short with …`);
    await page.close();
  }
});

test('Works has an Edugames section whose game opens and runs from this site alone', { skip: skip() }, async (t) => {
  // the game draws in 3D; CI machines have no graphics card, so this test's browser draws in software
  const browser3d = await puppeteer.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  t.after(() => browser3d.close());
  const page = await browser3d.newPage();
  await page.setViewport(DESKTOP);
  await page.goto(base + '/works/', { waitUntil: 'networkidle0' });
  assert.equal(await page.$eval('.wgroup h2', (h) => h.textContent), 'Edugames');
  const visible = () => page.$$eval('.wlist li:not([hidden])', (l) => l.map((x) => x.dataset.type));
  const cards = await page.$$eval('.shelf li', (l) => l.map((x) => ({ pic: !!x.querySelector('img.shot'), alt: x.querySelector('img.shot')?.alt.length > 8, go: x.querySelector('a.play')?.href })));
  assert.ok(cards.length >= 3 && cards.every((c) => c.pic && c.alt && c.go), 'every game on the shelf has a picture and a way to play');
  await page.click('[data-filter-group="type"] [data-value="edugame"]');
  assert.deepEqual([...new Set(await visible())], ['edugame']);
  await page.click('[data-filter-group="type"] [data-value="paper"]');
  assert.equal(await page.$eval('.wgroup', (g) => g.hidden), true, 'the section hides when nothing in it matches');
  await page.click('[data-filter-group="type"] [data-value="all"]');

  const outside = [], errors = [];
  page.on('request', (r) => { if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) outside.push(r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const [res] = await Promise.all([page.waitForNavigation(), page.click('.wgroup a.play')]);
  assert.equal(res.status(), 200);
  await page.waitForSelector('#view canvas');
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, [], 'the game must not load anything from other sites');
  await page.close();
});
