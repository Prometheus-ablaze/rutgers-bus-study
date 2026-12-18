/* Views, one per tab: The day (#day), Try It Yourself (#model), Why are trips late (#why, with sub-tabs
   #why/rush, #why/headway, ...) and More detail (#more), which opens the timetable, the exam day and how I built it
   (#schedule, #finals, #built). Old links (#fixes, #lab, any id inside a view) still land in the right place.
   Each view draws itself when shown (charts need a width): listen for the 'viewshown' event, or RUTabs.onShow.
   A sub-tab change inside a view fires 'viewshown' too, with detail.sub. Leaving The day pauses the replay. */
(function () {
  'use strict';
  const VIEWS = ['story', 'model', 'why', 'more', 'schedule', 'finals', 'built'];
  const HASH = { story: 'day' };
  const NAV = { story: 'day', model: 'model', why: 'why', more: 'more', schedule: 'more', finals: 'more', built: 'more' };
  const TITLES = {
    story: 'The rush to class · RU buses', why: 'Why are trips late · RU buses', built: 'How I built it · RU buses',
    more: 'More detail · RU buses', schedule: 'The schedule · RU buses', finals: 'Finals week · RU buses', model: 'Try It Yourself · RU buses',
  };
  // The exam day (not yet rerun with the fitted bus-user share) and How I built it (unfinished) are hidden for now:
  // their links open More detail. Remove them from ALIAS and unhide their cards in index.html to bring them back.
  const ALIAS = { fixes: 'why/fixes', lab: 'why/fixes', finals: 'more', built: 'more' };
  const shown = {};
  let current = null, currentSub = null;

  function parse() {
    let h = decodeURIComponent((location.hash || '').slice(1));
    h = ALIAS[h] || h;
    if (!h || h === 'day') return { view: 'story' };
    const [a, sub] = h.split('/');
    if (VIEWS.includes(a)) return { view: a, sub: sub || null };
    const el = document.getElementById(h), v = el && el.closest('.view');
    if (!v) return { view: 'story' };
    const panel = el.closest('[role="tabpanel"]');
    return { view: v.id.replace('view-', ''), sub: panel ? panel.dataset.sub || panel.id.replace(/^an-/, '') : null, target: el };
  }

  function mark(view) {
    for (const a of document.querySelectorAll('.tablist a')) {
      if (a.id === 'nav-' + NAV[view]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
  }

  function show({ view, sub, target }) {
    if (view === current && sub === currentSub) { if (target) target.scrollIntoView(); return; }
    const sameView = view === current;
    if (!sameView) {
      if (current === 'story') {
        const play = document.getElementById('play');
        if (play && play.getAttribute('aria-label') === 'Pause') play.click();
      }
      for (const v of VIEWS) document.getElementById('view-' + v).hidden = v !== view;
      document.title = TITLES[view];
      mark(view);
    }
    current = view; currentSub = sub;
    document.dispatchEvent(new CustomEvent('viewshown', { detail: { view, sub, first: !shown[view], subOnly: sameView } }));
    shown[view] = true;
    if (target) target.scrollIntoView();
    else if (!sameView) scrollTo(0, 0);
  }

  window.RUTabs = {
    current: () => current,
    sub: () => currentSub,
    // move to a sub-tab without adding a history entry per click
    go(view, sub) { const h = '#' + (HASH[view] || view) + (sub ? '/' + sub : ''); if (location.hash !== h) history.replaceState(null, '', h); show({ view, sub }); },
    onShow(view, fn) {
      document.addEventListener('viewshown', e => { if (e.detail.view === view && !e.detail.subOnly) fn(e.detail.first); });
      if (current === view) fn(true);
    },
  };

  addEventListener('hashchange', () => show(parse()));
  // run after the other scripts have registered their handlers
  setTimeout(() => show(parse()), 0);
})();
