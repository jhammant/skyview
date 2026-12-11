// Live numbers: the headline sentence, and the face-off between satellites and
// stars you could see right now. Counts come from the counts worker about twice
// a second (or straight away after a change); if a worker cannot start, the same
// core function runs here instead, less often.
import { evaluateSky, activeCount } from '../core/orbits.js';
import { starsAboveHorizon } from '../core/brightness.js';
import { sunInWords } from './time.js';
import { fmt, totals } from './format.js';

const FIELDS = ['timeMs', 'lat', 'lon', 'deploy', 'darkLimit', 'enabled', 'magOverride'];

export function mountReadout({ store, fleet }) {
  const lede = document.getElementById('lede');
  const foSats = document.getElementById('fo-sats');
  const foStars = document.getElementById('fo-stars');
  const foRatio = document.getElementById('fo-ratio');
  const breakdown = document.getElementById('breakdown');
  const sunstate = document.getElementById('sunstate');
  const skySub = document.getElementById('sky-sub');

  // ----- headline sentence (all constellations, independent of toggles) -----
  const t = totals(fleet);
  const b = (n) => `<strong>${fmt(n)}</strong>`;
  const extra = t.filed - t.approved;
  lede.innerHTML = `Regulators have approved ${b(t.approved)} satellites in the constellations here. `
    + `${b(t.inOrbit)} are in orbit today.${extra > 0 ? ` Another ${b(extra)} have been filed but not approved.` : ''}`;

  // ----- counts -----
  let worker = null, busy = false, dirty = true, seq = 0, lastRun = 0;
  try {
    worker = new Worker(new URL('../workers/counts.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      busy = false;
      if (e.data.error) { console.warn('Skyview counts:', e.data.error); return; }
      show(e.data.result);
      if (dirty) request(true);
    };
    worker.onerror = (e) => { e.preventDefault?.(); console.warn('Skyview: counts worker unavailable, counting on the page instead.'); worker = null; busy = false; };
  } catch { worker = null; }

  function snapshot() {
    const s = store.get();
    const out = {};
    for (const k of FIELDS) out[k] = s[k];
    return out;
  }

  function request(force) {
    const now = performance.now();
    if (busy) { dirty = true; return; }
    if (!force && !dirty && !store.get().playing) return;
    if (!worker && now - lastRun < 900 && !force) return;
    dirty = false; lastRun = now;
    if (worker) {
      busy = true;
      worker.postMessage({ id: ++seq, state: snapshot() });
    } else {
      show(evaluateSky(fleet, snapshot()));
    }
  }

  function show(r) {
    const s = store.get();
    const stars = starsAboveHorizon(r.limitMag);
    foSats.textContent = fmt(r.visible);
    foStars.textContent = fmt(stars);
    foRatio.textContent = `Right now: ${ratioWords(r.visible, stars).replace(/^./, (c) => c.toLowerCase())}.`;
    const active = activeCount(fleet, s);
    breakdown.textContent = active === 0
      ? 'No satellites are switched on. Turn some on under Constellations.'
      : `${fmt(r.above)} satellites are above your horizon. ${fmt(r.aboveSunlit)} of them are in sunlight, `
        + `and ${fmt(r.visible)} are bright enough to see with the unaided eye${r.visible > 0 ? ` (brightest magnitude ${r.brightestMag.toFixed(1)})` : ''}.`;
    sunstate.textContent = `${sunInWords(s.lat, s.lon, s.timeMs).text} Faintest star visible overhead: magnitude ${r.limitMag.toFixed(1)}.`;
  }

  function renderPlace(s) {
    skySub.textContent = s.placeName
      ?? `${Math.abs(s.lat).toFixed(2)}° ${s.lat >= 0 ? 'N' : 'S'}, ${Math.abs(s.lon).toFixed(2)}° ${s.lon >= 0 ? 'E' : 'W'}`;
  }

  renderPlace(store.get());
  store.subscribe((s, p) => {
    if ('lat' in p || 'lon' in p || 'placeName' in p) renderPlace(s);
    if (FIELDS.some((k) => k in p)) { dirty = true; request(true); }
  });
  setInterval(() => request(false), 500);
  // The first numbers are counted here so they appear with the page; the worker
  // (which builds its own fleet first) takes over from the next update.
  show(evaluateSky(fleet, snapshot()));
  dirty = false;
}

/** The comparison in words, e.g. "1 satellite for every 6 stars". */
export function ratioWords(sats, stars) {
  if (stars === 0 && sats === 0) return 'Too bright to see either';
  if (stars === 0) return 'Only satellites are bright enough to see';
  if (sats === 0) return 'No satellites bright enough to see';
  if (sats === stars) return 'One satellite for every star';
  const k = sats < stars ? stars / sats : sats / stars;
  const n = k < 10 ? k.toFixed(1).replace(/\.0$/, '') : fmt(k);
  if (n === '1') return 'About one satellite for every star';
  return sats < stars ? `One satellite for every ${n} stars` : `${n} satellites for every star`;
}
