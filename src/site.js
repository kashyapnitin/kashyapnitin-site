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
  const REVEAL = '.grid .tile, .nowband, .sec-copy, .facet-intro h1, .facet-intro .sub, .facet-intro .opener, .wlist li, .nlist li, .now-cur > div, .contact p, .facet-end, .recent p';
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
      $$('.wgroup', scope).forEach((g) => { g.hidden = !$('.wlist li:not([hidden])', g); });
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
    $$('a.tile, .nowcard').forEach((t) => tileObs.observe(t));
  }

  // ---- progress rail + bar on facet pages ----
  const wireRail = (scope) => {
    const secs = $$('.sec', scope);
    const dots = $$('.rail a', scope);
    const bar = $('.progress span', scope);
    if (!secs.length) return;
    if (!('IntersectionObserver' in window)) { secs.forEach((s) => s.classList.add('in-view')); return; }
    const railObs = new IntersectionObserver((es) => es.forEach((en) => {
      if (!en.isIntersecting) return;
      const i = secs.indexOf(en.target);
      dots.forEach((d, j) => d.classList.toggle('on', i === j));
      if (bar) bar.style.width = `${((i + 1) / secs.length) * 100}%`;
    }), { threshold: 0.4 });
    secs.forEach((s) => railObs.observe(s));
    // a section's picture takes on colour while the section holds the middle of the screen
    const focusObs = new IntersectionObserver((es) => es.forEach((en) => en.target.classList.toggle('in-view', en.isIntersecting)),
      { rootMargin: '-35% 0px -35% 0px' });
    secs.forEach((s) => focusObs.observe(s));
  };

  // ---- the atom: two states of one scene ----
  // Craft ("wander" — the catalyst): the atom travels from particle to particle on calm, curving paths.
  //   Just before it touches one, the particle reacts — it brightens and a soft halo blooms — and the
  //   atom turns onto a new heading. The glow fades slowly as it moves on; a faint trail lingers.
  // Self ("still"): the atom drifts calmly to the centre and rests, breathing — the eternal —
  //   while every particle of the soup is born, drifts and dissolves — maya, the impermanent.
  const atomScene = (svg) => {
    const me = $('.me', svg), trails = $('.trails', svg), halo = $('.halo', svg);
    const streaks = $('.streaks', svg), meteorsG = $('.meteors', svg), reactG = $('.reactions', svg);
    if (!me || !trails) return null;
    const rand = (a, b) => a + Math.random() * (b - a);
    const dots = $$('.soup circle', svg).map((c) => ({
      el: c, x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), base: +c.getAttribute('opacity') || 0.3,
      r0: +c.getAttribute('r') || 1.5, near: false, age: 0, life: 1, vx: 0, vy: 0, cool: 0, lit: 0,
    }));
    const NS = 'http://www.w3.org/2000/svg';
    const SEGS = 8, MAX_PTS = 420, LO = 40, HI = 560, CX = 300, CY = 300;
    const paths = Array.from({ length: SEGS }, (_, i) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('stroke-opacity', (0.04 + 0.34 * ((i + 1) / SEGS) ** 1.6).toFixed(3));
      trails.appendChild(p);
      return p;
    });
    let x = rand(150, 450), y = rand(150, 450), h = rand(0, Math.PI * 2);
    let tx = 0, ty = 0, nextPick = 0, prev = 0, lastPt = 0, raf = 0, running = false;
    let mode = 'wander', modeT = 0;
    const pts = [[x, y]];
    // The catalyst chooses its next particle: near enough to reach calmly, roughly ahead (no sharp
    // reversals), inside the field, and not one it has just reacted with.
    let target = null;
    const pick = (t) => {
      const ok = (d) => d.x > LO && d.x < HI && d.y > LO && d.y < HI && d.cool < t;
      const ahead = (d) => { let a = Math.atan2(d.y - y, d.x - x) - h; a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a); };
      let pool = dots.filter((d) => ok(d) && Math.hypot(d.x - x, d.y - y) > 60 && Math.hypot(d.x - x, d.y - y) < 180 && ahead(d) < 1.9);
      if (!pool.length) pool = dots.filter((d) => ok(d) && Math.hypot(d.x - x, d.y - y) > 40);
      target = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
      if (target) { tx = target.x; ty = target.y; } else { tx = rand(LO, HI); ty = rand(LO, HI); }
      nextPick = t + rand(9000, 14000);           // if it can't arrive in time, it chooses again
    };
    // A reaction: the particle brightens and a soft halo blooms around it, then both fade over a breath.
    const reactions = [];
    // Like a distant supernova: a quick, soft brightening, then a slow blow-out — the light spreads and
    // thins until it is gone. No outline: the burst is a radial gradient that fades to nothing at its edge.
    const BLOOM = cssTime('--t-touch'), FADE = cssTime('--t-breath') + cssTime('--t-slow');
    const react = (d, t) => {
      d.cool = t + 20000; d.lit = t + BLOOM; d.el.classList.add('react');
      const el = document.createElementNS(NS, 'circle');
      el.setAttribute('cx', d.x.toFixed(1)); el.setAttribute('cy', d.y.toFixed(1));
      reactG.appendChild(el);
      reactions.push({ el, d, t0: t });
    };
    const stepReactions = (t) => {
      for (let i = reactions.length - 1; i >= 0; i--) {
        const q = reactions[i], e = t - q.t0, k = Math.min(1, e / (BLOOM + FADE));
        if (q.d.lit && t > q.d.lit) { q.d.lit = 0; q.d.el.classList.remove('react'); }   // CSS eases the particle back
        if (k >= 1) { q.el.remove(); reactions.splice(i, 1); continue; }
        const spread = 1 - (1 - k) ** 3;                       // expands fast at first, then drifts outward
        const u = (e - BLOOM) / FADE;
        const fade = e < BLOOM ? ease(e / BLOOM) : (1 - u) ** 1.8; // brightens, then thins away slowly
        q.el.setAttribute('r', (q.d.r0 * 2 + 6 + 46 * spread).toFixed(2));
        q.el.setAttribute('opacity', (0.8 * fade).toFixed(3));
      }
    };
    const place = () => me.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const drawTrail = () => {
      const per = Math.ceil(pts.length / SEGS);
      paths.forEach((p, i) => {
        const chunk = pts.slice(Math.max(0, i * per - 1), (i + 1) * per);
        p.setAttribute('d', chunk.length > 1 ? 'M' + chunk.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L') : '');
      });
    };
    // Self: the sky turns slowly around the still atom (the pole star), each star drawing an arc,
    // like a long-exposure night photograph. Stars are born, trail, and dissolve (maya).
    const OMEGA = 0.052;                        // rad/s — about two minutes per turn
    const TRAIL_S = 2.6;                        // seconds of 'exposure' in each arc
    const rebirth = (d, scatter) => {
      d.life = rand(9, 22); d.age = scatter ? rand(0, d.life) : 0;
      if (scatter) { d.r = Math.hypot(d.x - CX, d.y - CY); d.a = Math.atan2(d.y - CY, d.x - CX); }
      else { d.r = 45 + Math.sqrt(Math.random()) * 280; d.a = rand(0, Math.PI * 2); }
      d.w = OMEGA * rand(0.85, 1.15);           // slight differences keep it organic
      if (!d.streak) {
        d.streak = document.createElementNS(NS, 'path');
        streaks.appendChild(d.streak);
      }
    };
    const meteors = [];
    let nextMeteor = 0;
    const spawnMeteor = (t) => {
      const ang = rand(0.35, 1.2) * (Math.random() < 0.5 ? 1 : -1) + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1);
      const len = rand(90, 190), x0 = rand(60, 540), y0 = rand(40, 420);
      const el = document.createElementNS(NS, 'line');
      meteorsG.appendChild(el);
      meteors.push({ el, x0, y0, dx: Math.cos(ang) * len, dy: Math.abs(Math.sin(ang)) * len, t0: t, dur: rand(900, 1400) });
      nextMeteor = t + rand(5000, 12000);
    };
    const stepMeteors = (t) => {
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i], k = (t - m.t0) / m.dur;
        if (k >= 1) { m.el.remove(); meteors.splice(i, 1); continue; }
        const head = ease(Math.min(1, k * 1.25)), tail = Math.max(0, ease(Math.min(1, k * 1.25)) - 0.45);
        m.el.setAttribute('x1', (m.x0 + m.dx * tail).toFixed(1)); m.el.setAttribute('y1', (m.y0 + m.dy * tail).toFixed(1));
        m.el.setAttribute('x2', (m.x0 + m.dx * head).toFixed(1)); m.el.setAttribute('y2', (m.y0 + m.dy * head).toFixed(1));
        m.el.setAttribute('stroke-opacity', (0.75 * Math.sin(Math.PI * Math.min(1, k))).toFixed(3));
      }
    };
    const envelope = (k) => {                   // fade in over the first quarter, out over the last
      const s = (u) => u * u * (3 - 2 * u);
      return k < 0.25 ? s(k / 0.25) : k > 0.75 ? s((1 - k) / 0.25) : 1;
    };
    const stepWander = (t, dt) => {
      const ramp = ease(Math.min(1, (t - modeT) / 3500));     // sets off slowly after resting
      const dist = Math.hypot(tx - x, ty - y);
      if (target && dist < 20) { react(target, t); pick(t); }      // just before contact: the reaction, then a new heading
      else if (!nextPick || t > nextPick || (!target && dist < 30)) pick(t);
      let diff = Math.atan2(ty - y, tx - x) - h;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      h += Math.max(-1.1 * dt, Math.min(1.1 * dt, diff)) + (Math.random() - 0.5) * 0.9 * dt;
      const near = Math.min(1, Math.hypot(tx - x, ty - y) / 60);  // eases a little as it arrives
      const v = (26 + 8 * Math.sin(t / 4100) + 4 * Math.sin(t / 1700)) * ramp * (0.7 + 0.3 * near);
      x = Math.min(HI + 20, Math.max(LO - 20, x + Math.cos(h) * v * dt));
      y = Math.min(HI + 20, Math.max(LO - 20, y + Math.sin(h) * v * dt));
      if (t - lastPt > 90) {
        pts.push([x, y]);
        if (pts.length > MAX_PTS) pts.shift();
        drawTrail();
        lastPt = t;
      }
    };
    const stepStill = (t, dt) => {
      const k = 1 - Math.exp(-0.9 * dt);                      // glides home, slowing as it nears
      x += (CX - x) * k; y += (CY - y) * k;
      const b = 0.5 - 0.5 * Math.cos((2 * Math.PI * (t - modeT)) / 11000); // one breath ≈ 11s
      halo.setAttribute('r', (26 + 12 * b).toFixed(2));
      halo.style.opacity = (0.1 + 0.14 * b).toFixed(3);
      for (const d of dots) {
        d.age += dt;
        if (d.age >= d.life) rebirth(d, false);
        d.a += d.w * dt;
        d.x = CX + Math.cos(d.a) * d.r; d.y = CY + Math.sin(d.a) * d.r;
        const op = d.base * 1.3 * envelope(d.age / d.life);
        d.el.setAttribute('cx', d.x.toFixed(1)); d.el.setAttribute('cy', d.y.toFixed(1));
        d.el.setAttribute('opacity', op.toFixed(3));
        const span = d.w * Math.min(d.age, TRAIL_S);   // the exposure builds from the star's birth
        const a0 = d.a - span;
        d.streak.setAttribute('d', `M${(CX + Math.cos(a0) * d.r).toFixed(1)} ${(CY + Math.sin(a0) * d.r).toFixed(1)}A${d.r.toFixed(1)} ${d.r.toFixed(1)} 0 0 1 ${d.x.toFixed(1)} ${d.y.toFixed(1)}`);
        d.streak.setAttribute('stroke-opacity', (op * 0.7).toFixed(3));
      }
      if (!nextMeteor) nextMeteor = t + rand(2500, 6000);
      if (t > nextMeteor) spawnMeteor(t);
      stepMeteors(t);
      if (t - lastPt > 70) { if (pts.length > 1) { pts.shift(); drawTrail(); } lastPt = t; } // the trail dissolves
    };
    const step = (t) => {
      const dt = Math.min(0.05, (t - (prev || t)) / 1000);
      prev = t;
      if (mode === 'wander') stepWander(t, dt); else stepStill(t, dt);
      stepReactions(t);                         // glows always finish fading, even after a lens switch
      place();
      raf = requestAnimationFrame(step);
    };
    const start = () => { if (!running && !reduceMotion) { running = true; prev = 0; raf = requestAnimationFrame(step); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    const setMode = (m, instant = false) => {
      if (m === mode && !instant) return;
      mode = m; modeT = performance.now();
      svg.classList.toggle('still', m === 'still');
      if (m === 'still') {
        dots.forEach((d) => { if (d.near) { d.near = false; d.el.classList.remove('near'); } d.lit = 0; d.el.classList.remove('react'); rebirth(d, true); });
        if (instant || reduceMotion) { reactions.splice(0).forEach((q) => q.el.remove()); if (glowEl) { glowEl.remove(); glowEl = null; } }
        if (instant || reduceMotion) { x = CX; y = CY; pts.length = 0; pts.push([x, y]); drawTrail(); }
      } else {
        halo.setAttribute('r', 26); halo.style.opacity = '';
        meteors.splice(0).forEach((m) => m.el.remove()); nextMeteor = 0;
        dots.forEach((d) => d.el.setAttribute('opacity', d.base));   // the soup settles (CSS eases it)
        dots.forEach((d) => { d.cool = 0; });
        h = rand(0, Math.PI * 2); nextPick = 0; target = null; pts.length = 0; pts.push([x, y]);
        if (reduceMotion) stillGlow();
      }
      place();
    };
    // Reduced motion: no movement — one particle beside the atom holds a soft, steady glow.
    let glowEl = null;
    const stillGlow = () => {
      const d = dots.filter((q) => q.x > LO && q.x < HI && q.y > LO && q.y < HI)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (!d) return;
      react(d, 0); d.lit = 0;
      const q = reactions[reactions.length - 1];
      q.el.setAttribute('r', (d.r0 * 2 + 16).toFixed(2)); q.el.setAttribute('opacity', '0.35');
      reactions.pop(); glowEl = q.el;             // it stays; nothing animates it
    };
    if (reduceMotion && mode === 'wander') stillGlow();
    place();
    if ('IntersectionObserver' in window) {
      const atomObs = new IntersectionObserver((es) => es.forEach((en) => (en.isIntersecting ? start() : stop())));
      atomObs.observe(svg);
    } else start();
    return { setMode };
  };
  const atoms = $$('svg.atom').map(atomScene).filter(Boolean);

  // ---- the handwritten wordmark draws itself: on the first view of a visit, and on every lens change ----
  // One pen: strokes draw in Nitin's pen order, each waiting for the last, and no ink appears ahead of a
  // steady left-to-right front. Loops that curl back (the y) still follow the pen's own path.
  let wmRaf = 0, wmFade = null;
  const redrawWordmark = () => {             // on a lens change: the old signature fades away calmly, then is rewritten
    const svg = $('.top .wordmark');
    if (!svg || reduceMotion) return;
    cancelAnimationFrame(wmRaf);
    if (wmFade) wmFade.cancel();
    wmFade = svg.animate([{ opacity: getComputedStyle(svg).opacity }, { opacity: 0 }], { duration: cssTime('--t-calm'), easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' });
    wmFade.onfinish = () => { drawWordmark(); wmFade.cancel(); wmFade = null; };
  };
  const drawWordmark = () => {
    const svg = $('.top .wordmark');
    if (!svg || reduceMotion) { root.classList.remove('wm-draw'); return; }
    cancelAnimationFrame(wmRaf);
    const wmPaths = $$('path', svg);
    const FRONT = 112, PEN = 300, DELAY = 450;           // units/s along the line · along a stroke · ms before the pen lands
    let penFree = 0;
    const plans = wmPaths.map((p) => {
      p.style.strokeDasharray = ''; p.style.strokeDashoffset = '';
      const L = p.getTotalLength(), step = 1.5, ts = [], ls = [];
      let t = 0, prev = null;
      for (let l = 0; l <= L + 0.01; l += step) {
        const pt = p.getPointAtLength(Math.min(l, L));
        const tFront = pt.x / FRONT;
        const pace = 0.22 + 0.78 * ease(Math.min(1, l / 55));   // slow touch-down, then the hand gathers speed
        t = prev ? Math.max(t + Math.hypot(pt.x - prev.x, pt.y - prev.y) / (PEN * pace), tFront) : Math.max(tFront, penFree);
        ts.push(t); ls.push(Math.min(l, L)); prev = pt;
      }
      penFree = t + 0.04;                               // the pen lifts for a moment between strokes
      p.style.strokeDasharray = `${L} ${L}`;
      p.style.strokeDashoffset = String(L);
      return { p, L, ts, ls };
    });
    root.classList.remove('wm-draw');
    const T = Math.max(...plans.map((q) => q.ts[q.ts.length - 1]), 0.1);
    const drawn = (q, t) => {
      const { ts, ls } = q;
      if (t <= ts[0]) return 0;
      if (t >= ts[ts.length - 1]) return q.L;
      let i = 1; while (ts[i] < t) i++;
      const k = (t - ts[i - 1]) / ((ts[i] - ts[i - 1]) || 1);
      return ls[i - 1] + k * (ls[i] - ls[i - 1]);
    };
    const DUR = 4600;                                // the whole signature takes the same unhurried time, however it was paced
    let t0 = 0;
    const frame = (now) => {
      if (!t0) t0 = now;
      const u = Math.min(1, Math.max(0, (now - t0 - DELAY) / DUR));
      const t = u <= 0 ? -1 : (0.45 * u + 0.55 * ease(u)) * T;   // gently eased: calm start and finish, steady middle
      plans.forEach((q) => { q.p.style.strokeDashoffset = String(q.L - drawn(q, t)); });
      if (u < 1) wmRaf = requestAnimationFrame(frame);
      else plans.forEach((q) => { q.p.style.strokeDasharray = ''; q.p.style.strokeDashoffset = ''; });
    };
    wmRaf = requestAnimationFrame(frame);
    try { sessionStorage.setItem('wm-drawn', '1'); } catch (e) { /* storage blocked: still draws */ }
  };
  if (root.classList.contains('wm-draw')) drawWordmark();

  // ---- compact header: menu ----
  const top = $('.top'), menuBtn = $('.menu-btn');
  const setMenu = (open) => { if (!top || !menuBtn) return; top.classList.toggle('open', open); menuBtn.setAttribute('aria-expanded', String(open)); };
  if (menuBtn) {
    menuBtn.addEventListener('click', () => setMenu(!top.classList.contains('open')));
    document.addEventListener('click', (e) => { if (top.classList.contains('open') && (!e.target.closest('.top') || e.target.closest('.links a'))) setMenu(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  }
  // ---- the bar is dark only while it sits over the hero ----
  let toneRaf = 0;
  const updateTone = () => {
    toneRaf = 0;
    const hero = $$('.hero').find((h) => h.offsetParent !== null);
    const over = !!hero && hero.getBoundingClientRect().bottom > (top ? top.offsetHeight : 60);
    root.classList.toggle('over-hero', over);
  };
  addEventListener('scroll', () => { if (!toneRaf) toneRaf = requestAnimationFrame(updateTone); }, { passive: true });
  addEventListener('resize', updateTone);
  updateTone();

  // ---- carousels: several photographs in one section ----
  // Crossfade every --t-dwell while the section holds the middle of the screen; pause on hover, when the tab is
  // hidden and for reduced motion. Dots and swipes pick a picture. tests/ui.test.mjs guards it.
  const dwell = cssTime('--t-dwell') || 6500;
  $$('[data-carousel]').forEach((c) => {
    const slides = $$('.slide', c), dots = $$('.cdots button', c), sec = c.closest('.sec');
    let i = 0, timer = 0, hover = false, x0 = null;
    const go = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { s.classList.toggle('on', k === i); if (k === i) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true'); });
      dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    };
    const live = () => !reduceMotion && !hover && !document.hidden && (!sec || sec.classList.contains('in-view'));
    const restart = () => { clearInterval(timer); timer = setInterval(() => { if (live()) go(i + 1); }, dwell); };
    dots.forEach((d, k) => d.addEventListener('click', () => { go(k); restart(); }));
    c.addEventListener('mouseenter', () => { hover = true; });
    c.addEventListener('mouseleave', () => { hover = false; });
    c.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    c.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); restart(); }
    });
    restart();
  });

  // ---- phone hero: the words come in by hand, and physics finishes the job ----
  // On a phone the hero opens with the headline and subline; the question and paragraph wait below the hero's
  // lower edge, and the page holds still until they are in. Dragging (or wheeling) moves the words directly with
  // the gesture — scroll-driven. Letting go hands them to a damped spring that keeps the gesture's speed: a quick
  // flick, or a release past a third of the way, carries them up to settle and lock; a short slow drag eases them
  // back down. Once locked, the page scrolls as normal. At the very top, a downward swipe that starts on the hero
  // pushes the words back down the same way (and springs them home if it was only a nudge). Any other scroll (a
  // link, the arrow) brings them in at once.
  // Transforms only; skipped for reduced motion and wider screens. tests/ui.test.mjs guards it.
  const phone = matchMedia('(max-width: 820px)');
  let held = false, locked = false, x = 0, v = 0, springRaf = 0, settleTimer = 0;
  let touchY = null, lastY = 0, lastT = 0, wheelT = 0, fromLocked = false, onHero = false, topSince = 0;
  const visibleHero = () => $$('.hero').find((h) => h.offsetParent !== null);
  const dropOf = (hero) => {
    const shown = $(`[data-hero="${hero.dataset.shown}"]`, hero);
    const sub = shown && $('.sub', shown), intro = shown && $('.intro', shown);
    return sub && intro ? intro.offsetTop + intro.offsetHeight - (sub.offsetTop + sub.offsetHeight) : 0;
  };
  const paint = (hero) => {
    if (locked) {
      hero.classList.remove('revealing');
      ['--lift', '--who', '--drift'].forEach((p) => hero.style.removeProperty(p));
      return;
    }
    hero.classList.add('revealing');
    hero.style.setProperty('--lift', `${(dropOf(hero) * (1 - x)).toFixed(2)}px`);
    hero.style.setProperty('--who', Math.min(1, Math.max(0, (x - 0.3) / 0.6)).toFixed(3));
    hero.style.setProperty('--drift', `${(-36 * Math.min(1, Math.max(0, x))).toFixed(1)}px`);
  };
  const stopSpring = () => { cancelAnimationFrame(springRaf); springRaf = 0; };
  const lock = (hero) => { stopSpring(); held = false; locked = true; x = 1; v = 0; paint(hero); };
  const spring = (target) => {                 // a gently under-damped spring that starts at the gesture's speed
    const hero = visibleHero(); if (!hero) return;
    stopSpring();
    let last = performance.now();
    const k = 70, c = 2 * Math.sqrt(k) * 0.82;
    const step = (t) => {
      const dt = Math.min(0.032, (t - last) / 1000); last = t;
      v += (-k * (x - target) - c * v) * dt; x += v * dt;
      if (Math.abs(x - target) < 0.002 && Math.abs(v) < 0.02) {
        x = target; v = 0; springRaf = 0;
        fromLocked = false;
        if (target === 1) lock(hero); else paint(hero);
        return;
      }
      paint(hero);
      springRaf = requestAnimationFrame(step);
    };
    springRaf = requestAnimationFrame(step);
  };
  // let go: the gesture's speed decides first; otherwise a third of the way from where it started is enough
  const letGo = () => spring(v > 1.4 ? 1 : v < -1.4 ? 0 : fromLocked ? (x > 0.67 ? 1 : 0) : (x > 0.33 ? 1 : 0));
  const unlock = (hero) => { locked = false; held = true; fromLocked = true; x = 1; v = 0; paint(hero); };
  const moveBy = (px, dtMs) => {               // follow the gesture: px of travel, in the downward-scroll sense
    const hero = visibleHero(); if (!hero) return;
    const drop = dropOf(hero) || 1;
    stopSpring();
    const nx = Math.min(1, Math.max(0, x + px / (drop * 1.1)));
    v = dtMs > 0 ? 0.6 * v + 0.4 * ((nx - x) / (dtMs / 1000)) : v;
    x = nx;
    if (x >= 1 && !fromLocked) { lock(hero); return; }
    paint(hero);
  };
  const start = () => {
    const hero = visibleHero();
    if (!hero || !phone.matches || reduceMotion || scrollY > 4 || !dropOf(hero) || locked) {
      if (hero && !held) { locked = true; paint(hero); }
      return;
    }
    held = true; x = 0; v = 0; paint(hero);
  };
  addEventListener('touchstart', (e) => {
    touchY = lastY = e.touches[0].clientY; lastT = performance.now();
    const hero = visibleHero();
    onHero = !!hero && hero.contains(e.target) && scrollY <= 2;
    if (held) stopSpring();
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (touchY === null || scrollY > 4) return;
    const y = e.touches[0].clientY, t = performance.now();
    const dy = lastY - y;                                   // finger up = words up
    const hero = visibleHero();
    if (!held) {
      // words locked in place: a downward swipe that began on the hero, at the very top, takes them back down
      if (!(locked && onHero && dy < 0 && hero && phone.matches && !reduceMotion)) { lastY = y; lastT = t; return; }
      unlock(hero);
    }
    if (x <= 0 && dy <= 0) { lastY = y; lastT = t; return; } // already tucked away: leave the pull to the browser
    e.preventDefault();
    moveBy(dy, t - lastT);
    lastY = y; lastT = t;
  }, { passive: false });
  addEventListener('touchend', () => { touchY = null; if (held && !springRaf) letGo(); }, { passive: true });
  addEventListener('touchcancel', () => { touchY = null; if (held && !springRaf) letGo(); }, { passive: true });
  addEventListener('wheel', (e) => {
    if (scrollY > 4) return;
    if (!held) {
      // locked: wheeling up at the top takes the words back down, but not the tail of a scroll that just arrived
      const hero = visibleHero();
      if (!(locked && e.deltaY < 0 && hero && phone.matches && !reduceMotion && topSince && performance.now() - topSince > 500)) return;
      unlock(hero);
    }
    if (x <= 0 && e.deltaY <= 0) return;
    e.preventDefault();
    const t = performance.now();
    moveBy(e.deltaY * 0.6, wheelT ? Math.min(120, t - wheelT) : 16); wheelT = t;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { wheelT = 0; if (held && !springRaf) letGo(); }, 140);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!held || !['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key) || e.target.closest?.('input,textarea')) return;
    e.preventDefault(); v = 2; spring(1);
  });
  addEventListener('scroll', () => {
    topSince = scrollY <= 2 ? (topSince || performance.now()) : 0;
    if (held && scrollY > 4) { fromLocked = false; v = Math.max(v, 2); spring(1); }
  }, { passive: true });
  topSince = scrollY <= 2 ? performance.now() : 0;
  addEventListener('resize', () => { const h = visibleHero(); if (h && held) paint(h); });
  phone.addEventListener?.('change', () => { if (!phone.matches) { const h = visibleHero(); held = false; locked = true; stopSpring(); if (h) paint(h); } });
  root.addEventListener('lenschange', () => { const h = visibleHero(); if (h && held) paint(h); });
  start();

  // ---- lenses: switch the grid in place; from the top bar, glide down to it ----
  const gridWrap = () => $$('.grid-wrap').find((g) => g.offsetParent !== null);
  let currentLens = null;
  // Lens-swapped words (hero text, beliefs) always change calmly. Side by side (desktop) the two sets
  // share one cell and CSS cross-fades them. Stacked (mobile) only one is laid out at a time, so the
  // old words fade out first and the new ones then rise in. tests/ui.test.mjs guards both paths.
  const swapText = (box, lens, key, instant) => {
    const from = box.dataset.shown;
    const outEl = box.querySelector(`[data-${key}="${from}"]`);
    if (box._swapping) { box._swapping(); box._swapping = null; }
    if (from === lens) return;
    const inEl = box.querySelector(`[data-${key}="${lens}"]`);
    const stacked = inEl && getComputedStyle(inEl).display === 'none';
    if (!stacked || instant || reduceMotion || !outEl) { box.dataset.shown = lens; root.dispatchEvent(new Event('lenschange')); return; }
    const finish = () => {
      outEl.removeEventListener('animationend', finish);
      outEl.classList.remove('calm-out');
      box._swapping = null;
      box.dataset.shown = lens;
      root.dispatchEvent(new Event('lenschange'));
      calmEnter(inEl);
    };
    box._swapping = () => { outEl.removeEventListener('animationend', finish); outEl.classList.remove('calm-out'); };
    outEl.addEventListener('animationend', finish);
    outEl.classList.add('calm-out');
  };
  const setLens = (lens, instant = false) => {
    if (currentLens && lens !== currentLens && !instant) redrawWordmark();
    currentLens = lens;
    $$('.grid-wrap').forEach((g) => { g.dataset.lens = lens; });
    $$('.foot[data-lens]').forEach((f) => { f.dataset.lens = lens; });
    $$('.beliefs[data-lens]').forEach((b) => {
      b.dataset.lens = lens;
      $$('[data-beliefs]', b).forEach((o) => (o.dataset.beliefs === lens ? o.removeAttribute('aria-hidden') : o.setAttribute('aria-hidden', 'true')));
      swapText(b, lens, 'beliefs', instant);
    });
    $$('.hero').forEach((hero) => {
      hero.dataset.lens = lens;
      $$('[data-hero]', hero).forEach((t) => (t.dataset.hero === lens ? t.removeAttribute('aria-hidden') : t.setAttribute('aria-hidden', 'true')));
      swapText(hero, lens, 'hero', instant);
    });
    atoms.forEach((a) => a.setMode(lens === 'self' ? 'still' : 'wander', instant));
    $$('[data-show-when]').forEach((a) => { a.hidden = a.dataset.showWhen !== lens; });
    $$('[data-lens-panel]').forEach((p) => {
      const show = p.dataset.lensPanel === lens;
      if (show && p.hidden) {
        const out = $$('[data-lens-panel]', p.parentElement).find((x) => x !== p && !x.hidden);
        const reveal = () => { p.hidden = false; if (!instant) calmEnter(p, 'calm-fade'); armReveal(p); };
        if (out && !instant && !reduceMotion) {
          const fade = out.animate([{ opacity: 1 }, { opacity: 0 }], { duration: cssTime('--t-calm') * 0.7, easing: 'cubic-bezier(.45,0,.2,1)' });
          fade.onfinish = () => { out.hidden = true; reveal(); };
        } else { if (out) out.hidden = true; reveal(); }
      } else if (!show && !p.hidden && instant) p.hidden = true;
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
    setLens(lens);                                        // hero text + atom + grid switch in place
    if (a.hasAttribute('data-to-top')) calmScrollTo(0);   // footer: glide up to watch the change
    if (!single) history.replaceState(null, '', a.getAttribute('href'));
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-scroll-grid]');
    if (!a || !gridWrap()) return;
    e.preventDefault();
    toGrid(true);
  });
  if (!single && gridWrap()) setLens(gridWrap().dataset.lens, true);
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
      setMenu(false);
      requestAnimationFrame(updateTone);
      closeDrawer();
      root.classList.toggle('snap', v.dataset.snap === '1');
      root.classList.toggle('on-landing', v.dataset.view === 'home');
      document.title = v.dataset.title;
      $$('[data-nav]').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === v.dataset.section ? 'page' : 'false'));
      const target = sec && $$('[data-sec]', v).find((x) => x.dataset.sec === sec);
      if (lensRoute) {
        if (!sameView) window.scrollTo(0, 0);
        setLens(rawVid, !sameView);
        if (sec === 'grid') requestAnimationFrame(() => (sameView ? toGrid(true) : toGrid(false)));
      }
      else if (target) { if (sameView) calmScrollToEl(target); else target.scrollIntoView(); }
      else if (!sameView) window.scrollTo(0, 0);
      if (vid === 'home' && !lensRoute && !sameView) setLens('craft', true);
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
