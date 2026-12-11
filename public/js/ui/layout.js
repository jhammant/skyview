// Layout: side by side on wide screens, one view at a time on narrow ones.
// Keeps each view told its size (ResizeObserver) and whether it should render
// (on screen and, on phones, the chosen one).

const WIDE = '(min-width: 1000px)';

export function mountLayout() {
  const wide = matchMedia(WIDE);
  const views = new Map(); // id -> { view, container, onScreen }
  let chosen = 'sky';
  const panes = document.querySelectorAll('[data-pane]');
  const switchBtns = document.querySelectorAll('.switch-btn');

  function apply() {
    panes.forEach((p) => { p.hidden = !wide.matches && p.dataset.pane !== chosen; });
    switchBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === chosen)));
    for (const [id, v] of views) {
      const on = (wide.matches || id === chosen) && v.onScreen && !document.hidden;
      if (on !== v.active) { v.active = on; safe(() => v.view.setActive(on)); }
    }
  }

  switchBtns.forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.view; apply(); }));
  wide.addEventListener('change', apply);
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

  sheet();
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

/** The phone bottom sheet: collapsed shows the "how many" slider, open shows every control. */
function sheet() {
  const dock = document.getElementById('dock');
  const handle = document.getElementById('sheet-handle');
  const label = document.getElementById('sheet-label');
  const set = (open) => {
    dock.classList.toggle('open', open);
    handle.setAttribute('aria-expanded', String(open));
    label.textContent = open ? 'Fewer controls' : 'More controls';
  };
  handle.addEventListener('click', () => set(!dock.classList.contains('open')));
  dock.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dock.classList.contains('open')) { set(false); handle.focus(); }
  });
  // The skip link lands in the dock: open the sheet so the controls are there.
  document.querySelector('.skip')?.addEventListener('click', () => set(true));
}
