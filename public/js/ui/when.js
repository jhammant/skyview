// The "When?" controls: the night's date, a noon-to-noon time slider painted
// with that night's real daylight and twilight, jump buttons, play and speed.
// The clock display is refreshed a few times a second straight from the store,
// without calling store.set every frame.
import { nightOf, fromNight, nightEvents, nightGradient, toLocalSolar, formatHM, parseDate } from './time.js';
import { el } from './controls.js';

const HOUR = 3600000;
const SPEEDS = [[1, 'Real time'], [60, '1 min/s'], [600, '10 min/s']];

export function mountWhen({ store }) {
  const date = document.getElementById('night-date');
  const slider = document.getElementById('time-slider');
  const local = document.getElementById('clock-local');
  const utc = document.getElementById('clock-utc');
  const play = document.getElementById('play');
  const speedBox = document.getElementById('speed');
  const quick = document.getElementById('quick');
  const quickNote = document.getElementById('quick-note');

  let dragging = false;
  let cacheKey = '', events = null;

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
  jumpBtns.midnight.addEventListener('click', () => events && store.set({ timeMs: events.midnight }));
  jumpBtns['before-sunrise'].addEventListener('click', () => events?.sunrise != null && store.set({ timeMs: events.sunrise - HOUR }));

  function refreshNight(s) {
    const { night } = nightOf(s.timeMs, s.lon);
    const key = `${night}|${s.lat.toFixed(3)}|${s.lon.toFixed(3)}`;
    if (key === cacheKey) return;
    cacheKey = key;
    events = nightEvents(s.lat, s.lon, night);
    slider.style.setProperty('--track', nightGradient(s.lat, s.lon, night));
    if (document.activeElement !== date) date.value = night;
    const noSet = events.sunset == null, noRise = events.sunrise == null;
    jumpBtns['after-sunset'].disabled = noSet;
    jumpBtns['before-sunrise'].disabled = noRise;
    quickNote.textContent = events.kind === 'midnight-sun' ? 'The Sun does not set here on this night.'
      : events.kind === 'polar-night' ? 'The Sun does not rise here on this date.'
        : noSet || noRise ? 'The Sun only just sets here on this night.' : '';
  }

  function renderControls(s) {
    play.textContent = s.playing ? 'Pause' : 'Play';
    play.setAttribute('aria-pressed', String(s.playing));
    speedInputs.forEach((i) => { i.checked = Number(i.value) === s.rate; });
  }

  let lastShown = '';
  function tickDisplay() {
    const s = store.get();
    refreshNight(s);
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
