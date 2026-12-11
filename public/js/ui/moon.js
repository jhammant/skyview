// The Moon in the page: next new and full Moon, its phase drawn as a small
// icon, a line of words, and when it is up during a night.
// Pure functions: no DOM, safe to import in node tests.
import { moonInfo, mod } from '../core/astro.js';
import { nightOf, fromNight } from './time.js';

const HOUR = 3600000;
const DAY = 86400000;

/** The Moon's age: its ecliptic longitude ahead of the Sun's, 0..360 (0 new, 180 full). Same for every observer. */
const ageAt = (ms) => moonInfo(0, 0, ms).ageDeg;

/**
 * The first instant after `ms` when the Moon's age passes `targetDeg`
 * (0 = new Moon, 180 = full Moon). Accurate to about a minute against the core
 * Moon model, which is itself good to an hour or so.
 */
export function nextMoonPhase(ms, targetDeg) {
  const f = (t) => mod(ageAt(t) - targetDeg + 180, 360) - 180; // signed distance from the target, -180..180
  const step = 6 * HOUR;
  let t0 = ms + 60000, f0 = f(t0);
  for (let i = 0; i < 140; i++) { // 35 days covers a whole lunation
    const t1 = t0 + step, f1 = f(t1);
    // The age rises about 3° in six hours, so a sign change from - to + is the crossing
    // (the jump from +180 to -180 on the far side is ruled out by its size).
    if (f0 < 0 && f1 >= 0 && f1 - f0 < 90) {
      let a = t0, b = t1;
      while (b - a > 30000) {
        const m = (a + b) / 2;
        if (f(m) < 0) a = m; else b = m;
      }
      return Math.round((a + b) / 2);
    }
    t0 = t1; f0 = f1;
  }
  return null;
}

/**
 * Jump to the night of the next new (0) or full (180) Moon, keeping the time of
 * night. Always moves to a later night than the current one.
 */
export function jumpToMoonPhase(ms, lon, targetDeg) {
  const here = nightOf(ms, lon);
  let from = ms;
  for (let i = 0; i < 3; i++) {
    const ev = nextMoonPhase(from, targetDeg);
    if (ev == null) return null;
    const { night } = nightOf(ev, lon);
    if (night !== here.night) return { eventMs: ev, timeMs: fromNight(night, here.minutes, lon) };
    from = ev + DAY; // the event falls later tonight: go to the next one
  }
  return null;
}

/**
 * SVG path (in a 24×24 box centred on 12,12, radius 10) for the lit part of the
 * Moon's disc. Lit on the right for a waxing Moon seen from the northern
 * hemisphere; `mirror` is true when it should be drawn the other way round.
 */
export function moonIcon(illuminated, waxing, southern) {
  const r = 10, c = 12;
  const k = Math.max(0, Math.min(1, illuminated));
  const rx = Math.abs(1 - 2 * k) * r;
  // Right half of the disc, top to bottom, then back up along the terminator (an ellipse).
  const sweep = k > 0.5 ? 1 : 0; // gibbous: terminator bulges into the dark half
  const d = k <= 0.001 ? ''
    : `M${c} ${c - r}A${r} ${r} 0 0 1 ${c} ${c + r}A${rx.toFixed(3)} ${r} 0 0 ${sweep} ${c} ${c - r}Z`;
  return { d, mirror: !waxing !== !!southern };
}

/** One line about the Moon for this observer, e.g. "Waxing gibbous, 78% lit, 34° above the horizon". */
export function moonWords(info) {
  const pct = Math.round(info.illuminated * 100);
  const where = info.altDeg > 0 ? `${Math.round(info.altDeg)}° above the horizon` : 'below the horizon';
  return `${info.name}, ${pct}% lit, ${where}`;
}

/**
 * A CSS gradient layer marking when the Moon is above the horizon during the
 * night of `night` (noon to noon), or null if it never rises in that window.
 */
export function moonUpLayer(lat, lon, night, colour = 'rgb(236 232 214 / .85)', samples = 96) {
  const start = fromNight(night, 0, lon);
  const stops = [];
  let prevUp = null, any = false;
  for (let i = 0; i <= samples; i++) {
    const up = moonInfo(lat, lon, start + (i / samples) * DAY).altDeg > 0;
    any ||= up;
    const pct = ((i / samples) * 100).toFixed(2);
    if (up !== prevUp) {
      if (prevUp != null) stops.push(`${prevUp ? colour : 'transparent'} ${pct}%`);
      stops.push(`${up ? colour : 'transparent'} ${pct}%`);
      prevUp = up;
    }
  }
  stops.push(`${prevUp ? colour : 'transparent'} 100%`);
  return any ? `linear-gradient(90deg, ${stops.join(', ')})` : null;
}
