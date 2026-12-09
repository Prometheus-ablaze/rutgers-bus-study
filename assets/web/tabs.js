/* Views: the story (#day, #why, #fixes, #more and every anchor inside them) is one scrolling page; the timetable,
   the exam day and how it works (#schedule, #finals, #model) are pages of their own, opened from "More detail".
   Each view draws itself the first time it is shown (charts need a width) and redraws on resize.
   Leaving the story pauses the replay. The nav marks the story section on screen, or "More detail" on a page. */
(function () {
  'use strict';
  const VIEWS = ['story', 'schedule', 'finals', 'model'];
  const TITLES = { story: 'One Wednesday on the New Brunswick buses', schedule: 'The schedule · RU buses', finals: 'Finals week · RU buses', model: 'How it works · RU buses' };
  const SECTIONS = ['day', 'why', 'fixes', 'more'];
  const shown = {};
  let current = null;

  function viewFromHash() {
    const h = (location.hash || '').slice(1);
    if (VIEWS.includes(h)) return h;
    const el = h && document.getElementById(h);
    const v = el && el.closest('.view');
    return v ? v.id.replace('view-', '') : 'story';
  }

  function mark(section) {
    for (const s of SECTIONS) {
      const a = document.getElementById('nav-' + s);
      if (s === section) a.setAttribute('aria-current', current === 'story' ? 'location' : 'page');
      else a.removeAttribute('aria-current');
    }
  }
  // which story section holds the middle of the screen; the question mark counts as "Why late"
  function spy() {
    if (current !== 'story') return;
    const mid = innerHeight / 2;
    let on = 'day';
    for (const s of SECTIONS) { const el = document.getElementById(s); if (el && el.getBoundingClientRect().top <= mid) on = s; }
    mark(on);
  }
  addEventListener('scroll', spy, { passive: true });

  function show(name, fromHash) {
    const h = (location.hash || '').slice(1);
    const target = h && !VIEWS.includes(h) && document.getElementById(h);
    if (name === current) { if (fromHash && target) target.scrollIntoView(); return; }
    if (name !== 'story') {
      const play = document.getElementById('play');
      if (play && play.getAttribute('aria-label') === 'Pause') play.click();
    }
    for (const v of VIEWS) document.getElementById('view-' + v).hidden = v !== name;
    const prev = current;
    current = name;
    document.title = TITLES[name];
    // let the views measure themselves now that they are visible
    if (name === 'story' && prev) dispatchEvent(new Event('resize'));
    document.dispatchEvent(new CustomEvent('viewshown', { detail: { view: name, first: !shown[name] } }));
    shown[name] = true;
    if (fromHash && target) target.scrollIntoView();
    else if (prev) scrollTo(0, 0);
    if (name === 'story') spy(); else mark('more');
  }

  window.RUTabs = { current: () => current, onShow(view, fn) {
    document.addEventListener('viewshown', e => { if (e.detail.view === view) fn(e.detail.first); });
    if (current === view) fn(true);
  } };

  addEventListener('hashchange', () => show(viewFromHash(), true));
  // run after the other scripts have registered their onShow handlers
  setTimeout(() => show(viewFromHash(), true), 0);
})();
