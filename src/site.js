{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const single = root.dataset.mode === 'single';
  root.classList.add('js');

  // ---- MOTION: one calm language (tokens live in site.css :root) ----
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cssTime = (name) => parseFloat(getComputedStyle(root).getPropertyValue(name)) * 1000 || 900;
  // Smootherstep: zero velocity AND zero acceleration at both ends — eases in, glides, settles.
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  let scrollAnim = 0;
  const calmScrollTo = (y, done) => {
    cancelAnimationFrame(scrollAnim);
    const from = scrollY, dist = y - from;
    if (reduceMotion || Math.abs(dist) < 2) { scrollTo(0, y); if (done) done(); return; }
    const dur = Math.min(2800, Math.max(1400, 800 + Math.abs(dist) * 1.1)); // longer trips glide longer
    const hadSnap = root.classList.contains('snap');
    root.classList.remove('snap');                                          // snapping would fight the glide
    let t0 = 0;
    const stop = () => {
      cancelAnimationFrame(scrollAnim);
      if (hadSnap) root.classList.add('snap');
      removeEventListener('wheel', stop); removeEventListener('touchstart', stop); removeEventListener('keydown', stop);
    };
    addEventListener('wheel', stop, { passive: true }); addEventListener('touchstart', stop, { passive: true }); addEventListener('keydown', stop);
    const frame = (t) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / dur);
      scrollTo(0, from + dist * ease(k));
      if (k < 1) scrollAnim = requestAnimationFrame(frame); else { stop(); if (done) done(); }
    };
    scrollAnim = requestAnimationFrame(frame);
  };
  const calmScrollToEl = (el, done) => {
    if (!el) return;
    const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    calmScrollTo(Math.round(el.getBoundingClientRect().top + scrollY - pad), done);
  };
  const calmEnter = (el, cls = 'calm-enter') => {
    if (!el || reduceMotion) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  };
  // Reveal-on-view: standard template for anything that should arrive as it scrolls into sight.
  const REVEAL = '.beliefs li, .nowstrip p, .grid .tile, .nowband, .sec-copy, .facet-intro h1, .facet-intro .sub, .facet-intro .opener, .wlist li, .nlist li, .now-cur > div, .contact p, .facet-end, .recent p';
  const revealObs = !reduceMotion && 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); revealObs.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' })
    : null;
  const armReveal = (scope = document) => {
    if (!revealObs) return;
    const groups = new Map();
    $$(REVEAL, scope).forEach((el) => {
      if (el.classList.contains('in')) return;
      const k = el.parentElement; const i = groups.get(k) || 0; groups.set(k, i + 1);
      el.style.setProperty('--stagger', `${Math.min(i, 6) * 0.12}s`);   // siblings arrive one after another
      el.classList.add('reveal'); revealObs.observe(el);
    });
  };

  // ---- slide-over drawer for internal artifacts ----
  const drawer = $('#drawer');
  const body = $('#drawer-body');
  let lastFocus = null;
  const openDrawer = (id) => {
    const t = $$('template[data-work]').find((x) => x.dataset.work === id);
    if (!t || !drawer) return false;
    body.replaceChildren(t.content.cloneNode(true));
    lastFocus = document.activeElement;
    drawer.hidden = false;
    requestAnimationFrame(() => drawer.classList.add('open'));
    root.classList.add('drawer-open');
    $('.drawer-close', drawer).focus();
    return true;
  };
  const closeDrawer = () => {
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove('open');
    root.classList.remove('drawer-open');
    setTimeout(() => { if (!drawer.classList.contains('open')) drawer.hidden = true; }, cssTime('--t-calm'));
    if (lastFocus) lastFocus.focus();
  };
  document.addEventListener('click', (e) => {
    const trig = e.target.closest('[data-open-work]');
    if (trig && !e.metaKey && !e.ctrlKey && !trig.closest('#drawer')) {
      if (openDrawer(trig.dataset.openWork)) e.preventDefault();
      return;
    }
    if (e.target.closest('.drawer-close') || e.target.classList.contains('drawer-backdrop')) closeDrawer();
    if (e.target.closest('#drawer a[href^="#"]')) closeDrawer();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

  // ---- works filters ----
  $$('.works').forEach((scope) => {
    const state = { type: 'all', lens: 'all' };
    const apply = () => {
      let shown = 0;
      $$('.wlist li', scope).forEach((li) => {
        const ok = (state.type === 'all' || li.dataset.type === state.type) &&
          (state.lens === 'all' || li.dataset.lens.split(' ').includes(state.lens));
        li.hidden = !ok;
        if (ok) shown++;
      });
      $('.empty', scope).hidden = shown > 0;
    };
    $$('[data-filter-group]', scope).forEach((g) => {
      g.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        state[g.dataset.filterGroup] = b.dataset.value;
        $$('button', g).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        apply();
      });
    });
  });

  // ---- touch devices: the tile in the middle of the screen blooms into colour ----
  if (matchMedia('(hover: none)').matches && 'IntersectionObserver' in window) {
    const tileObs = new IntersectionObserver((es) => es.forEach((en) => en.target.classList.toggle('lit', en.isIntersecting)),
      { rootMargin: '-38% 0px -38% 0px' });
    $$('a.tile').forEach((t) => tileObs.observe(t));
  }

  // ---- progress rail + bar on facet pages ----
  const wireRail = (scope) => {
    const secs = $$('.sec', scope);
    const dots = $$('.rail a', scope);
    const bar = $('.progress span', scope);
    if (!secs.length || !('IntersectionObserver' in window)) return;
    const railObs = new IntersectionObserver((es) => es.forEach((en) => {
      if (!en.isIntersecting) return;
      const i = secs.indexOf(en.target);
      dots.forEach((d, j) => d.classList.toggle('on', i === j));
      if (bar) bar.style.width = `${((i + 1) / secs.length) * 100}%`;
    }), { threshold: 0.4 });
    secs.forEach((s) => railObs.observe(s));
  };

  // ---- the wandering atom: a random walk across the whole field ----
  // It drifts toward random waypoints anywhere in the space, on a noisy, never-repeating course,
  // leaves a fading trail, and briefly lights up the particles it passes.
  const wander = (svg) => {
    const me = $('.me', svg);
    const trails = $('.trails', svg);
    const dots = $$('.soup circle', svg).map((c) => ({ el: c, x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), near: false }));
    if (!me || !trails) return;
    const NS = 'http://www.w3.org/2000/svg';
    const SEGS = 8, MAX_PTS = 420, LO = 40, HI = 560;
    const paths = Array.from({ length: SEGS }, (_, i) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('stroke-opacity', (0.04 + 0.34 * ((i + 1) / SEGS) ** 1.6).toFixed(3));
      trails.appendChild(p);
      return p;
    });
    const rand = (a, b) => a + Math.random() * (b - a);
    let x = rand(150, 450), y = rand(150, 450), h = rand(0, Math.PI * 2);
    let tx = 0, ty = 0, nextPick = 0, prev = 0, lastPt = 0, raf = 0, running = false;
    const pts = [[x, y]];
    const pick = (t) => { tx = rand(LO, HI); ty = rand(LO, HI); nextPick = t + rand(5000, 11000); };
    const place = () => me.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const drawTrail = () => {
      const per = Math.ceil(pts.length / SEGS);
      paths.forEach((p, i) => {
        const chunk = pts.slice(Math.max(0, i * per - 1), (i + 1) * per);
        p.setAttribute('d', chunk.length > 1 ? 'M' + chunk.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L') : '');
      });
    };
    const step = (t) => {
      const dt = Math.min(0.05, (t - (prev || t)) / 1000);
      prev = t;
      if (!nextPick || t > nextPick || Math.hypot(tx - x, ty - y) < 30) pick(t);
      let diff = Math.atan2(ty - y, tx - x) - h;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      h += Math.max(-0.9 * dt, Math.min(0.9 * dt, diff)) + (Math.random() - 0.5) * 2.2 * dt; // steer + wobble
      const v = 26 + 10 * Math.sin(t / 4100) + 5 * Math.sin(t / 1700);                     // breathing speed
      x = Math.min(HI + 20, Math.max(LO - 20, x + Math.cos(h) * v * dt));
      y = Math.min(HI + 20, Math.max(LO - 20, y + Math.sin(h) * v * dt));
      place();
      if (t - lastPt > 90) {
        pts.push([x, y]);
        if (pts.length > MAX_PTS) pts.shift();
        drawTrail();
        for (const d of dots) {
          const n = Math.hypot(d.x - x, d.y - y) < 34;
          if (n !== d.near) { d.near = n; d.el.classList.toggle('near', n); }
        }
        lastPt = t;
      }
      raf = requestAnimationFrame(step);
    };
    const start = () => { if (!running) { running = true; prev = 0; raf = requestAnimationFrame(step); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    place();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // stays still, centred-ish
    if ('IntersectionObserver' in window) {
      const atomObs = new IntersectionObserver((es) => es.forEach((en) => (en.isIntersecting ? start() : stop())));
      atomObs.observe(svg);
    } else start();
  };
  $$('svg.atom').forEach(wander);

  // ---- lenses: switch the grid in place; from the top bar, glide down to it ----
  const gridWrap = () => $$('.grid-wrap').find((g) => g.offsetParent !== null);
  const setLens = (lens) => {
    $$('.grid-wrap').forEach((g) => { g.dataset.lens = lens; });
    $$('[data-lens-panel]').forEach((p) => {
      const show = p.dataset.lensPanel === lens;
      if (show && p.hidden) { p.hidden = false; calmEnter(p, 'calm-fade'); armReveal(p); }
      else p.hidden = !show;
    });
    $$('[data-set-lens]').forEach((a) => a.setAttribute('aria-selected', String(a.dataset.setLens === lens)));
    $$('.top [data-lens-link]').forEach((a) => a.setAttribute('aria-current', a.dataset.lensLink === lens ? 'page' : 'false'));
  };
  const toGrid = (smooth = true) => {
    const g = gridWrap();
    if (!g) return;
    if (smooth) calmScrollToEl(g); else g.scrollIntoView({ block: 'start' });
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-set-lens], [data-lens-link]');
    if (!a || e.metaKey || e.ctrlKey || !gridWrap()) return; // not on the landing page: follow the link
    e.preventDefault();
    const lens = a.dataset.setLens || a.dataset.lensLink;
    setLens(lens);
    if (!a.dataset.setLens) toGrid(true);                 // top bar / footer: glide to the grid
    if (!single) history.replaceState(null, '', a.getAttribute('href'));
  });
  if (!single && gridWrap()) setLens(gridWrap().dataset.lens);
  if (!single) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href*="#"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || a.target) return;
      const u = new URL(a.href, location.href);
      if (u.pathname !== location.pathname || !u.hash) return;
      const el = document.getElementById(decodeURIComponent(u.hash.slice(1)));
      if (!el) return;
      e.preventDefault();
      calmScrollToEl(el);
      history.replaceState(null, '', u.hash);
    });
  }

  // ---- single-file preview: hash routing between views ----
  if (single) {
    const views = $$('main[data-view]');
    let currentView = null;
    const show = () => {
      const h = decodeURIComponent(location.hash.slice(1)) || 'home';
      const [rawVid, sec] = h.split('--');
      const lensRoute = rawVid === 'craft' || rawVid === 'self';
      const vid = lensRoute ? 'home' : rawVid;
      const v = views.find((x) => x.dataset.view === vid) || views[0];
      const sameView = currentView === v;
      views.forEach((x) => { x.hidden = x !== v; });
      if (!sameView) { calmEnter(v, 'calm-fade'); armReveal(v); }
      currentView = v;
      closeDrawer();
      root.classList.toggle('snap', v.dataset.snap === '1');
      root.classList.toggle('on-landing', v.dataset.view === 'home');
      document.title = v.dataset.title;
      $$('[data-nav]').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === v.dataset.section ? 'page' : 'false'));
      const target = sec && $$('[data-sec]', v).find((x) => x.dataset.sec === sec);
      if (lensRoute) { if (!sameView) window.scrollTo(0, 0); setLens(rawVid); requestAnimationFrame(() => toGrid(true)); }
      else if (target) { if (sameView) calmScrollToEl(target); else target.scrollIntoView(); }
      else if (!sameView) window.scrollTo(0, 0);
      if (vid === 'home' && !lensRoute) setLens('craft');
      if (vid !== 'home') $$('.top [data-lens-link]').forEach((a) => a.setAttribute('aria-current', a.dataset.lensLink === v.dataset.section ? 'page' : 'false'));
    };
    addEventListener('hashchange', show);
    show();
    views.forEach(wireRail);
  } else {
    wireRail(document);
    armReveal(document);
  }
}
