// "Try these skies": a few real scenes that show what the page can show, each
// a link in the page's own hash format with a one-line reason. The instants are
// found with the sunset and Moon finders, never typed in, so the reasons stay
// true as the dates and the catalogue change; the counts beside them are live.
import { SKY_QUALITY } from '../core/brightness.js';
import { sunAltitudeDeg } from '../core/astro.js';
import { PLACES } from './places.js';
import { toLocalSolar, nightEvents, nightOf, parseDate } from './time.js';
import { nextMoonPhase } from './moon.js';
import { encodeScene, withoutView } from './hash.js';

const HOUR = 3600000;
const place = (name) => PLACES.find((p) => p.name === name);
const sky = (id) => (SKY_QUALITY.find((q) => q.id === id) ?? SKY_QUALITY[SKY_QUALITY.length - 1]).darkLimit;

function scene(p, timeMs, extra = {}) {
  return {
    // Whole seconds, as in every link, so the count shown here is the count the link opens.
    lat: p.lat, lon: p.lon, placeName: p.name, timeMs: Math.round(timeMs / 1000) * 1000, deploy: 1, skyMode: 'eye',
    enabled: {}, magOverride: {}, darkLimit: sky('rural'), ...extra,
  };
}

/** Tonight's events at a place: the night whose evening is the local solar date of `nowMs`. */
function tonight(p, nowMs) {
  return nightEvents(p.lat, p.lon, toLocalSolar(nowMs, p.lon).date);
}

/**
 * The scenes, built for the moment `nowMs`. Each has an id, a title, a reason,
 * the state to apply and its hash. Pure: no DOM.
 * `reasonFor(count)` words the reason once the live count is known.
 */
export function buildSkies(nowMs) {
  const out = [];
  const quito = place('Quito'), london = place('London'), singapore = place('Singapore'), atacama = place('Atacama Desert');

  // 1. The equator an hour after sunset: short twilight, satellites overhead still lit.
  const q = tonight(quito, nowMs);
  if (q.sunset != null) {
    out.push({
      id: 'equator-dusk', title: 'The equator after dusk',
      state: scene(quito, q.sunset + HOUR),
      reason: 'Short twilight: the sky is dark, the satellites overhead are still sunlit.',
    });
  }

  // 2. London at midsummer midnight: the Sun stays shallow, satellites stay lit.
  const y = new Date(nowMs).getUTCFullYear();
  let june = `${y}-06-21`;
  if (parseDate(june) + 86400000 < nowMs) june = `${y + 1}-06-21`;
  const mid = nightEvents(london.lat, london.lon, june).midnight;
  const depth = Math.round(-sunAltitudeDeg(london.lat, london.lon, mid));
  out.push({
    id: 'midsummer', title: 'London at midsummer midnight',
    state: scene(london, mid),
    reason: `The Sun is only ${depth}° down at midnight, so satellites stay lit all night.`,
  });

  // 3. A low-latitude midnight: the Earth's shadow covers the low orbits.
  const sg = tonight(singapore, nowMs);
  out.push({
    id: 'tropic-midnight', title: 'Singapore at midnight',
    state: scene(singapore, sg.midnight),
    reason: 'Midnight near the equator: low orbits are in the Earth’s shadow.',
    reasonFor: (r) => (r.visible === 0 ? ' None can be seen.' : r.visible < 50 ? ' Only a few high ones catch the Sun.' : ''),
  });

  // 4. A full-Moon night: moonlight hides the fainter stars and satellites.
  const full = nextMoonPhase(nowMs, 180);
  if (full != null) {
    const n = nightOf(full, london.lon).night;
    out.push({
      id: 'full-moon', title: 'London on the next full Moon',
      state: scene(london, nightEvents(london.lat, london.lon, n).midnight),
      reason: 'Midnight. Moonlight hides the fainter stars and satellites.',
    });
  }

  // 5. Today's satellites only, from a dark site.
  const a = tonight(atacama, nowMs);
  if (a.sunset != null) {
    out.push({
      id: 'today-dark', title: 'Today’s sky from a dark site',
      state: scene(atacama, a.sunset + HOUR, { deploy: 0, darkLimit: sky('dark') }),
      reason: 'Only what is up now, an hour after sunset in the Atacama Desert.',
    });
  }

  for (const s of out) s.hash = encodeScene(s.state);
  return out;
}

/** Render the links and fill in their live counts. Called once from main. */
export function mountSkies({ store, counter }, { starsAboveHorizon, fmt }) {
  const list = document.getElementById('skies-list');
  if (!list) return;
  const skies = buildSkies(Date.now());
  const items = skies.map((s) => {
    const n = document.createElement('span');
    n.className = 'sky-n';
    n.textContent = 'Counting…';
    const why = document.createElement('span');
    const reason = document.createElement('span');
    reason.textContent = s.reason;
    why.className = 'sky-why';
    why.append(reason, ' ', n);
    const title = document.createElement('span');
    title.className = 'sky-title';
    title.textContent = s.title;
    const a = document.createElement('a');
    a.className = 'sky-link';
    a.href = s.hash;
    a.append(title, why);
    const li = document.createElement('li');
    li.append(a);
    list.append(li);
    return { s, a, n, why: reason };
  });

  const markCurrent = () => {
    // The sky view adds its bearing to the hash after an example opens. Looking around
    // or reloading does not leave the example.
    const h = withoutView(location.hash);
    for (const it of items) {
      if (it.s.hash === h) it.a.setAttribute('aria-current', 'true'); else it.a.removeAttribute('aria-current');
    }
  };
  addEventListener('hashchange', markCurrent);
  let t = 0;
  store.subscribe(() => { clearTimeout(t); t = setTimeout(markCurrent, 400); });
  markCurrent();

  // Count each scene in turn, after the live view has had its first numbers.
  setTimeout(async () => {
    for (const it of items) {
      try {
        const r = await counter.count(it.s.state);
        const stars = starsAboveHorizon(r.limitMag);
        it.n.textContent = `${fmt(r.visible)} ${r.visible === 1 ? 'satellite' : 'satellites'} and ${fmt(stars)} stars visible.`;
        if (it.s.reasonFor) it.why.textContent = it.s.reason + it.s.reasonFor(r);
      } catch {
        it.n.textContent = '';
      }
    }
  }, 1500);
}
