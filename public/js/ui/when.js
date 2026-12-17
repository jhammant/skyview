// The "When?" controls: the night's date, a noon-to-noon time slider painted
// with that night's real daylight and twilight, jump buttons, play and speed.
// The clock display is refreshed a few times a second straight from the store,
// without calling store.set every frame.
import { nightOf, fromNight, nightEvents, nightfall, nightGradient, toLocalSolar, formatHM, parseDate } from './time.js';
import { el } from './controls.js';
import { moonInfo } from '../core/astro.js';
import { jumpToMoonPhase, moonIcon, moonWords, moonUpLayer } from './moon.js';

const HOUR = 3600000;
const SPEEDS = [[1, 'Real time'], [60, '1 min/s'], [600, '10 min/s']];

export function nightNote(events) {
  if (events.kind === 'midnight-sun') return 'The Sun does not set here on this night.';
  if (events.kind === 'polar-night') return 'The Sun does not rise here on this date.';
  if (events.sunset == null && events.sunrise != null) return 'The Sun only just rises here on this night.';
  if (events.sunset != null && events.sunrise == null) return 'The Sun only just sets here on this night.';
  return '';
}

export function mountWhen({ store }) {
  const date = document.getElementById('night-date');
  const slider = document.getElementById('time-slider');
  const local = document.getElementById('clock-local');
  const utc = document.getElementById('clock-utc');
  const play = document.getElementById('play');
  const speedBox = document.getElementById('speed');
  const quick = document.getElementById('quick');
  const quickNote = document.getElementById('quick-note');
  const moonLit = document.getElementById('moon-lit');
  const moonText = document.getElementById('moon-words');

  let dragging = false;
  let cacheKey = '', events = null, dark = null;

  // ----- date and slider -----
  date.addEventListener('change', () => {
    if (Number.isNaN(parseDate(date.value))) return;
    const s = store.get();
    store.set({ timeMs: fromNight(date.value, nightOf(s.timeMs, s.lon).minutes, s.lon) });
  });
  slider.addEventListener('pointerdown', () => { dragging = true; });
  addEventListener('pointerup', () => { dragging = false; });
  slider.addEventListener('input', () => {
    const s = store.get();
    store.set({ timeMs: fromNight(nightOf(s.timeMs, s.lon).night, Number(slider.value), s.lon) });
  });

  // ----- play and speed -----
  play.addEventListener('click', () => store.set({ playing: !store.get().playing }));
  const speedInputs = SPEEDS.map(([rate, label]) => {
    const input = el('input', { type: 'radio', name: 'speed', value: String(rate), onchange: () => store.set({ rate, playing: true }) });
    speedBox.append(el('label', {}, input, el('span', {}, label)));
    return input;
  });

  // ----- jump buttons -----
  const jumpBtns = Object.fromEntries([...quick.querySelectorAll('[data-jump]')].map((b) => [b.dataset.jump, b]));
  jumpBtns.now.addEventListener('click', () => store.set({ timeMs: Date.now() }));
  jumpBtns['after-sunset'].addEventListener('click', () => events?.sunset != null && store.set({ timeMs: events.sunset + HOUR }));
  jumpBtns.nightfall.addEventListener('click', () => dark != null && store.set({ timeMs: dark }));
  jumpBtns.midnight.addEventListener('click', () => events && store.set({ timeMs: events.midnight }));
  jumpBtns['before-sunrise'].addEventListener('click', () => events?.sunrise != null && store.set({ timeMs: events.sunrise - HOUR }));
  const moonJump = (target) => () => {
    const s = store.get();
    const j = jumpToMoonPhase(s.timeMs, s.lon, target);
    if (j) store.set({ timeMs: j.timeMs });
  };
  jumpBtns['new-moon'].addEventListener('click', moonJump(0));
  jumpBtns['full-moon'].addEventListener('click', moonJump(180));

  function refreshNight(s) {
    const { night } = nightOf(s.timeMs, s.lon);
    const key = `${night}|${s.lat.toFixed(3)}|${s.lon.toFixed(3)}`;
    if (key === cacheKey) return;
    cacheKey = key;
    events = nightEvents(s.lat, s.lon, night);
    dark = nightfall(s.lat, s.lon, night);
    jumpBtns.nightfall.disabled = dark == null;
    // The sky's colour through the night, with a pale strip along the bottom while the Moon is up.
    const moonLayer = moonUpLayer(s.lat, s.lon, night);
    const sky = nightGradient(s.lat, s.lon, night);
    slider.style.setProperty('--track', moonLayer ? `${moonLayer} left bottom / 100% 4px no-repeat, ${sky}` : sky);
    if (document.activeElement !== date) date.value = night;
    const noSet = events.sunset == null, noRise = events.sunrise == null;
    jumpBtns['after-sunset'].disabled = noSet;
    jumpBtns['before-sunrise'].disabled = noRise;
    quickNote.textContent = nightNote(events);
  }

  function renderControls(s) {
    play.textContent = s.playing ? 'Pause' : 'Play';
    play.setAttribute('aria-pressed', String(s.playing));
    speedInputs.forEach((i) => { i.checked = Number(i.value) === s.rate; });
  }

  let lastShown = '', lastMoon = '';
  function renderMoon(s) {
    const m = moonInfo(s.lat, s.lon, s.timeMs);
    const words = moonWords(m);
    const icon = moonIcon(m.illuminated, m.waxing, s.lat < 0);
    const key = `${words}|${icon.d}|${icon.mirror}`;
    if (key === lastMoon) return;
    lastMoon = key;
    moonText.textContent = `Moon: ${words}.`;
    moonLit.setAttribute('d', icon.d);
    moonLit.setAttribute('transform', icon.mirror ? 'matrix(-1 0 0 1 24 0)' : '');
  }

  function tickDisplay() {
    const s = store.get();
    refreshNight(s);
    renderMoon(s);
    const { minutes } = nightOf(s.timeMs, s.lon);
    if (!dragging && document.activeElement !== slider) slider.value = String(Math.floor(minutes));
    const ls = toLocalSolar(s.timeMs, s.lon);
    const d = new Date(s.timeMs);
    const text = `${formatHM(ls.hours)}|${d.getUTCHours()}:${d.getUTCMinutes()}`;
    if (text === lastShown) return;
    lastShown = text;
    local.textContent = formatHM(ls.hours);
    const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
    const dayText = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const utcDate = d.toISOString().slice(0, 10);
    // Show the UTC date only when it differs from the local solar date.
    utc.textContent = utcDate === ls.date ? `, ${hm}` : `, ${hm} on ${dayText}`;
    const utcText = `${hm} on ${dayText}`;
    slider.setAttribute('aria-valuetext', `${formatHM(ls.hours)} local solar time, ${utcText}`);
  }

  renderControls(store.get());
  tickDisplay();
  store.subscribe((s, p) => {
    if ('playing' in p || 'rate' in p) renderControls(s);
    if ('timeMs' in p || 'lat' in p || 'lon' in p) tickDisplay();
  });
  setInterval(tickDisplay, 250);
}
