{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const single = root.dataset.mode === 'single';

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
    setTimeout(() => { drawer.hidden = true; }, 260);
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

  // ---- single-file preview: hash routing between views ----
  if (single) {
    const views = $$('main[data-view]');
    const show = () => {
      const h = decodeURIComponent(location.hash.slice(1)) || 'home';
      const [vid, sec] = h.split('--');
      const v = views.find((x) => x.dataset.view === vid) || views[0];
      views.forEach((x) => { x.hidden = x !== v; });
      closeDrawer();
      root.classList.toggle('snap', v.dataset.snap === '1');
      document.title = v.dataset.title;
      $$('[data-nav]').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === v.dataset.section ? 'page' : 'false'));
      const target = sec && $$('[data-sec]', v).find((x) => x.dataset.sec === sec);
      if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
    };
    addEventListener('hashchange', show);
    show();
    views.forEach(wireRail);
  } else {
    wireRail(document);
  }
}
