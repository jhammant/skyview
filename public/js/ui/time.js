// Local solar time and the Sun's evening and morning, for the "When" controls.
// Pure functions: no DOM, safe to import in node tests.
//
// Local solar time here is mean solar time: UTC + longitude / 15 hours. It is
// not the civil time zone, and it differs from sundial time by the equation of
// time (up to about 16 minutes).

import { sunAltitudeDeg } from '../core/astro.js';

const HOUR = 3600000;
const DAY = 86400000;
/** Altitude of the Sun's centre at conventional sunrise and sunset (refraction + semi-diameter). */
export const SUNSET_ALT = -0.833;

export const solarOffsetMs = (lon) => (lon / 15) * HOUR;

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' for a UTC-based Date-like ms value. */
function isoDate(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Parse 'YYYY-MM-DD' to the UTC ms of its midnight, or NaN. */
export function parseDate(dateStr) {
  const m = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(String(dateStr ?? ''));
  if (!m) return NaN;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return isoDate(ms) === `${m[1]}-${m[2]}-${m[3]}` ? ms : NaN;
}

export const addDays = (dateStr, n) => isoDate(parseDate(dateStr) + n * DAY);

/** UTC instant → local solar date and hours (0 ≤ hours < 24). */
export function toLocalSolar(ms, lon) {
  const local = ms + solarOffsetMs(lon);
  const dayStart = Math.floor(local / DAY) * DAY;
  return { date: isoDate(dayStart), hours: (local - dayStart) / HOUR };
}

/** Local solar date + hours → UTC instant. */
export function fromLocalSolar(dateStr, hours, lon) {
  return parseDate(dateStr) + hours * HOUR - solarOffsetMs(lon);
}

/**
 * The night a moment belongs to, astronomers' style: a night runs from local
 * solar noon on its evening date to local solar noon the next day.
 * @returns {{ night: string, minutes: number }} evening date and minutes since that noon (0..1440)
 */
export function nightOf(ms, lon) {
  const { date, hours } = toLocalSolar(ms, lon);
  if (hours >= 12) return { night: date, minutes: (hours - 12) * 60 };
  return { night: addDays(date, -1), minutes: (hours + 12) * 60 };
}

/** Inverse of nightOf. */
export function fromNight(night, minutes, lon) {
  return fromLocalSolar(night, 12 + minutes / 60, lon);
}

function refine(lat, lon, t0, t1, alt0, level = SUNSET_ALT) {
  // Bisection to under a minute on a bracketed crossing of `level`.
  let a = t0, b = t1;
  while (b - a > 30000) {
    const m = (a + b) / 2;
    const above = sunAltitudeDeg(lat, lon, m) >= level;
    if (above === alt0 >= level) a = m; else b = m;
  }
  return Math.round((a + b) / 2);
}

/** Sun altitude at which the sky is fully dark (the end of astronomical twilight). */
export const DARK_ALT = -18;

/**
 * Nightfall: the first moment on the night of `night` when the Sun is 18° below the
 * horizon and the sky is as dark as it gets. Null where it never gets that dark
 * (high-latitude summers) or the night starts already dark (polar night).
 */
export function nightfall(lat, lon, night) {
  const start = fromNight(night, 0, lon);
  const step = 10 * 60000;
  let prevT = start, prevAlt = sunAltitudeDeg(lat, lon, start);
  for (let i = 1; i <= DAY / step; i++) {
    const t = start + i * step;
    const alt = sunAltitudeDeg(lat, lon, t);
    if (prevAlt >= DARK_ALT && alt < DARK_ALT) return refine(lat, lon, prevT, t, prevAlt, DARK_ALT);
    prevT = t; prevAlt = alt;
  }
  return null;
}

/**
 * Sunset and the following sunrise for the night of `night` (evening date) at a place.
 * Searches from local solar noon to the next local solar noon.
 * @returns {{ sunset:number|null, sunrise:number|null, midnight:number,
 *             kind:'normal'|'midnight-sun'|'polar-night' }}
 */
export function nightEvents(lat, lon, night) {
  const start = fromNight(night, 0, lon);
  const step = 10 * 60000;
  const n = DAY / step;
  let sunset = null, sunrise = null, anyAbove = false, anyBelow = false;
  let prevT = start, prevAlt = sunAltitudeDeg(lat, lon, start);
  if (prevAlt >= SUNSET_ALT) anyAbove = true; else anyBelow = true;
  for (let i = 1; i <= n; i++) {
    const t = start + i * step;
    const alt = sunAltitudeDeg(lat, lon, t);
    if (alt >= SUNSET_ALT) anyAbove = true; else anyBelow = true;
    if (sunset == null && prevAlt >= SUNSET_ALT && alt < SUNSET_ALT) {
      sunset = refine(lat, lon, prevT, t, prevAlt);
      // A rise just after noon belongs to the previous night. Keep it only
      // if there is no sunset in this window, as polar night ends.
      sunrise = null;
    }
    if (sunrise == null && prevAlt < SUNSET_ALT && alt >= SUNSET_ALT) sunrise = refine(lat, lon, prevT, t, prevAlt);
    prevT = t; prevAlt = alt;
  }
  const kind = !anyBelow ? 'midnight-sun' : !anyAbove ? 'polar-night' : 'normal';
  return { sunset, sunrise, midnight: fromNight(night, 720, lon), kind };
}

/** Sun altitude in plain words, with whether it is evening or morning twilight. */
export function sunInWords(lat, lon, ms) {
  const alt = sunAltitudeDeg(lat, lon, ms);
  const rising = sunAltitudeDeg(lat, lon, ms + 10 * 60000) > alt;
  const deg = `${Math.abs(alt).toFixed(alt > -10 && alt < 10 ? 1 : 0)}°`;
  let phase, text;
  if (alt >= SUNSET_ALT) { phase = 'day'; text = `The Sun is up, ${deg} above the horizon.`; }
  else if (alt >= -6) { phase = 'civil'; text = `${rising ? 'Dawn' : 'Dusk'}: the Sun is ${deg} below the horizon and the sky is still bright.`; }
  else if (alt >= -12) { phase = 'nautical'; text = `${rising ? 'Dawn' : 'Dusk'}: the Sun is ${deg} below the horizon and the brighter stars are out.`; }
  else if (alt >= -18) { phase = 'astronomical'; text = `Nearly dark: the Sun is ${deg} below the horizon.`; }
  else { phase = 'night'; text = `Full darkness: the Sun is ${deg} below the horizon.`; }
  return { alt, phase, rising, text };
}

/** Sky colour for a Sun altitude, used to paint the time slider's track. */
export function skyColour(alt) {
  if (alt >= 6) return '#5d82b8';
  if (alt >= SUNSET_ALT) return '#4a6a9c';
  if (alt >= -6) return '#7b5f86';
  if (alt >= -12) return '#3b3f72';
  if (alt >= -18) return '#1c2550';
  return '#0b1230';
}

/** CSS linear-gradient for one night (noon to noon) at a place. */
export function nightGradient(lat, lon, night, samples = 96) {
  const start = fromNight(night, 0, lon);
  const stops = [];
  let prev = null;
  for (let i = 0; i <= samples; i++) {
    const c = skyColour(sunAltitudeDeg(lat, lon, start + (i / samples) * DAY));
    const pct = ((i / samples) * 100).toFixed(2);
    if (c !== prev) {
      if (prev != null) stops.push(`${prev} ${pct}%`);
      stops.push(`${c} ${pct}%`);
      prev = c;
    }
  }
  stops.push(`${prev} 100%`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

export const formatHM = (hours) => {
  const m = Math.round(hours * 60) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
