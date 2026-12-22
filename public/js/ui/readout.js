// Live numbers: the headline sentence, and the face-off between satellites and
// stars you could see right now. Counts come from the counts worker about twice
// a second (or straight away after a change); if a worker cannot start, the same
// core function runs here instead, less often.
import { activeCount } from '../core/orbits.js';
import { starsAboveHorizon, limitingMag } from '../core/brightness.js';
import { sunInWords, toLocalSolar, formatHM } from './time.js';
import { fmt, totals } from './format.js';

const FIELDS = ['timeMs', 'lat', 'lon', 'deploy', 'darkLimit', 'enabled', 'magOverride'];

export function mountReadout({ store, fleet, counter }) {
  const lede = document.getElementById('lede');
  const foAbove = document.getElementById('fo-above');
  const foSats = document.getElementById('fo-sats');
  const foStars = document.getElementById('fo-stars');
  const foRatio = document.getElementById('fo-ratio');
  const breakdown = document.getElementById('breakdown');
  const sunstate = document.getElementById('sunstate');
  const skySub = document.getElementById('sky-sub');
  const notePlace = document.getElementById('note-place');
  const noteWhen = document.getElementById('note-when');

  // ----- headline sentence (all constellations, independent of toggles) -----
  const t = totals(fleet);
  const b = (n) => `<strong>${fmt(n)}</strong>`;
  const extra = t.filed - t.approved;
  // A phone has room for one line: the two numbers, in fewer words (wide-only / narrow-only).
  const w = (text) => `<span class="wide-only">${text}</span>`;
  lede.innerHTML = `${w('Regulators have approved ')}${b(t.approved)} satellites${w(' in the constellations here')}<span class="narrow-only"> approved</span>. `
    + `${b(t.inOrbit)} ${w('are ')}in orbit today.${extra > 0 ? w(` Another ${b(extra)} have been filed but not approved.`) : ''}`;

  // ----- counts -----
  let busy = false, dirty = true;

  function snapshot() {
    const s = store.get();
    const out = {};
    for (const k of FIELDS) out[k] = s[k];
    return out;
  }

  function request(force) {
    if (busy) { dirty = true; return; }
    if (!force && !dirty && !store.get().playing) return;
    dirty = false; busy = true;
    const state = snapshot();
    counter.count(state, { priority: true })
      .then((r) => show(r, state))
      .catch((err) => console.warn('Skyview counts:', err.message ?? err))
      .finally(() => { busy = false; if (dirty) request(true); });
  }

  function show(r, s) {
    // The place changed while this was being counted: a recount is already on its way.
    const now = store.get();
    if (now.lat !== s.lat || now.lon !== s.lon) return;
    const stars = starsAboveHorizon(r.limitMag);
    foAbove.textContent = fmt(r.above);
    foSats.textContent = fmt(r.visible);
    foStars.textContent = fmt(stars);
    foRatio.textContent = `Right now: ${ratioWords(r.visible, stars).replace(/^./, (c) => c.toLowerCase())}.`;
    const active = activeCount(fleet, s);
    breakdown.textContent = active === 0
      ? 'No satellites are switched on. Turn some on under Constellations.'
      : `${fmt(r.above)} satellites are above your horizon. ${fmt(r.aboveSunlit)} of them are in sunlight, `
        + `and ${fmt(r.visible)} are bright enough to see with the unaided eye${r.visible > 0 ? ` (brightest magnitude ${r.brightestMag.toFixed(1)})` : ''}.`
        + moonlightWords(r, s);
    const sun = sunInWords(s.lat, s.lon, s.timeMs);
    sunstate.textContent = `${sun.text} Faintest star visible overhead: magnitude ${r.limitMag.toFixed(1)}.`;
    noteWhen.textContent = `${formatHM(toLocalSolar(s.timeMs, s.lon).hours)} · ${skyWord(sun)}`;
  }

  function renderPlace(s) {
    skySub.textContent = s.placeName
      ?? `${Math.abs(s.lat).toFixed(2)}° ${s.lat >= 0 ? 'N' : 'S'}, ${Math.abs(s.lon).toFixed(2)}° ${s.lon >= 0 ? 'E' : 'W'}`;
    notePlace.textContent = skySub.textContent;
  }

  renderPlace(store.get());
  store.subscribe((s, p) => {
    if ('lat' in p || 'lon' in p || 'placeName' in p) renderPlace(s);
    // A pause counts too: the clock has moved on since the last request while it ran.
    if (FIELDS.some((k) => k in p) || 'playing' in p) { dirty = true; request(true); }
  });
  setInterval(() => request(false), 500);
  foAbove.textContent = foSats.textContent = foStars.textContent = '…';
  foRatio.textContent = 'Counting the visible sky…';
  request(true);
}

/** One or two words for how dark it is, for the small label over the picture on a phone. */
export function skyWord(sun) {
  if (sun.phase === 'day') return 'Daytime';
  if (sun.phase === 'civil' || sun.phase === 'nautical') return sun.rising ? 'Dawn' : 'Dusk';
  return sun.phase === 'astronomical' ? 'Nearly dark' : 'Night';
}

/** When moonlight, not twilight or the site's own sky, sets the limit: say so. */
export function moonlightWords(r, s) {
  if (!r.moon || !(r.moon.altDeg > 0)) return '';
  const withoutMoon = limitingMag(r.sunAltDeg, s.darkLimit ?? 6.5);
  if (r.limitMag > withoutMoon - 0.05) return '';
  return ` The Moon is hiding stars fainter than magnitude ${r.limitMag.toFixed(1)} (${withoutMoon.toFixed(1)} without it).`;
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
