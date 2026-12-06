/* Tabs: #day, #why, #fixes, #schedule, #finals, #model. Each view draws itself the first time it is shown (charts need a width),
   and redraws on resize. Leaving "The day" pauses the replay. */
(function () {
  'use strict';
  const VIEWS = ['day', 'why', 'fixes', 'schedule', 'finals', 'model'];
  const shown = {};
  let current = null;

  function viewFromHash() {
    const h = (location.hash || '').slice(1);
    if (VIEWS.includes(h)) return h;
    // anchors inside a view (e.g. #lab, #m-bunch) select that view
    const el = h && document.getElementById(h);
    const v = el && el.closest('.view');
    return v ? v.id.replace('view-', '') : 'day';
  }

  function show(name, fromHash) {
    if (name === current) return;
    if (name !== 'day') {
      const play = document.getElementById('play');
      if (play && play.getAttribute('aria-label') === 'Pause') play.click();
    }
    for (const v of VIEWS) {
      const on = v === name;
      document.getElementById('view-' + v).hidden = !on;
      const tab = document.getElementById('tab-' + v);
      tab.setAttribute('aria-selected', on);
      tab.tabIndex = on ? 0 : -1;
    }
    const prev = current;
    current = name;
    document.title = { day: 'One Wednesday on the New Brunswick buses', why: 'Why students are late · RU buses', fixes: 'Fixes · RU buses', schedule: 'The schedule · RU buses', model: 'How it works · RU buses', finals: 'Finals week · RU buses' }[name];
    // let the views measure themselves now that they are visible
    if (name === 'day' && prev) dispatchEvent(new Event('resize'));
    document.dispatchEvent(new CustomEvent('viewshown', { detail: { view: name, first: !shown[name] } }));
    shown[name] = true;
    const h = (location.hash || '').slice(1);
    if (fromHash && h && !VIEWS.includes(h) && document.getElementById(h)) document.getElementById(h).scrollIntoView();
    else if (prev) scrollTo(0, 0);
  }

  window.RUTabs = { current: () => current, onShow(view, fn) {
    document.addEventListener('viewshown', e => { if (e.detail.view === view) fn(e.detail.first); });
    if (current === view) fn(true);
  } };

  addEventListener('hashchange', () => show(viewFromHash(), true));
  const list = document.querySelector('.tablist');
  list.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = VIEWS.indexOf(current), j = (i + (e.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length;
    location.hash = VIEWS[j];
    document.getElementById('tab-' + VIEWS[j]).focus();
  });
  // run after the other scripts have registered their onShow handlers
  setTimeout(() => show(viewFromHash(), true), 0);
})();
