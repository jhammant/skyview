// Layout: side by side on wide screens. On narrow ones the page is one app
// screen: one view at a time filling the space, with every control in a tabbed
// sheet beneath it, so the picture stays in sight while you change things.
// Keeps each view told its size (ResizeObserver) and whether it should render
// (on screen and, on phones, the chosen one).

const WIDE = '(min-width: 1000px)';

export function mountLayout() {
  const wide = matchMedia(WIDE);
  const views = new Map(); // id -> { view, container, onScreen }
  // A phone opens on the globe, the picture that shows the numbers at a glance.
  // A shared link describes a sky, so it opens on the sky.
  let chosen = location.hash.length > 1 ? 'sky' : 'globe';
  const stage = document.getElementById('stage');
  const panes = document.querySelectorAll('[data-pane]');
  const switchBtns = document.querySelectorAll('.switch-btn');

  function apply() {
    panes.forEach((p) => { p.hidden = !wide.matches && p.dataset.pane !== chosen; });
    switchBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === chosen)));
    stage.dataset.showing = chosen;
    for (const [id, v] of views) {
      const on = (wide.matches || id === chosen) && v.onScreen && !document.hidden;
      if (on !== v.active) { v.active = on; safe(() => v.view.setActive(on)); }
    }
  }

  switchBtns.forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.view; apply(); }));
  wide.addEventListener('change', apply);
  // The suggested skies are views from the ground.
  document.getElementById('skies-list')?.addEventListener('click', (e) => {
    if (e.target.closest?.('.sky-link')) { chosen = 'sky'; apply(); }
  });
  if (matchMedia('(pointer: coarse)').matches) {
    const hint = document.getElementById('globe-hint');
    if (hint) hint.textContent = 'Tap the globe to stand somewhere';
  }
  document.addEventListener('visibilitychange', apply);

  const ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      const v = views.get(e.target.id);
      if (v && e.contentRect.width > 0 && e.contentRect.height > 0) safe(() => v.view.resize());
    }
  });
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = views.get(e.target.id);
      if (v) v.onScreen = e.isIntersecting;
    }
    apply();
  });

  sheet(wide);
  apply();

  return {
    register(id, view, container) {
      views.set(id, { view, container, onScreen: true, active: undefined });
      ro.observe(container);
      io.observe(container);
      apply();
    },
  };
}

function safe(f) {
  try { f(); } catch (err) { console.warn('Skyview view error', err); }
}

/**
 * The phone sheet. Each control section carries data-panel; the tabs choose
 * which one shows. The clock, the live sentence and the suggested skies live
 * elsewhere on a wide screen, so they are moved into the sheet on a narrow one
 * and put back when the window widens. The grip makes the sheet taller.
 */
function sheet(wide) {
  const dock = document.getElementById('dock');
  const handle = document.getElementById('sheet-handle');
  const label = document.getElementById('sheet-label');
  const tabs = [...document.querySelectorAll('.tab')];
  const movers = ['.sky-words', '.when', '.skies'].map((sel) => {
    const node = document.querySelector(sel);
    return { node, parent: node.parentNode, next: node.nextElementSibling };
  });

  function place() {
    for (const m of movers) {
      if (!wide.matches) dock.append(m.node);
      else if (m.node.parentNode !== m.parent) m.parent.insertBefore(m.node, m.next?.parentNode === m.parent ? m.next : null);
    }
  }

  const setOpen = (open) => {
    dock.classList.toggle('open', open);
    handle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Make the controls shorter' : 'Make the controls taller';
  };
  let tab = 'sats';
  const setTab = (t) => {
    tab = t;
    dock.dataset.tab = t;
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === t)));
    dock.scrollTop = 0;
  };
  // A second tap on the chosen tab does what the grip does.
  tabs.forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tab === tab) setOpen(!dock.classList.contains('open')); else setTab(b.dataset.tab);
  }));
  handle.addEventListener('click', () => setOpen(!dock.classList.contains('open')));
  dock.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dock.classList.contains('open')) { setOpen(false); handle.focus(); }
  });
  // "Constellations" beside the count opens the list beneath the slider.
  document.getElementById('more-sats')?.addEventListener('click', () => {
    setOpen(true);
    document.getElementById('cons-title')?.scrollIntoView({ block: 'start' });
  });
  // The skip link lands in the dock: make the sheet tall so the controls are there.
  document.querySelector('.skip')?.addEventListener('click', () => setOpen(true));
  wide.addEventListener('change', place);
  place();
  setTab(tab);
}
