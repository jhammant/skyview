// How bright a satellite looks, and how faint the eye can see.
// The same formulas exist in GLSL (see GLSL_BRIGHTNESS) so the picture and
// the counted numbers always agree. tests/core.test.mjs checks both copies
// against each other by evaluating the JS one only; keep them in step by hand.

import { RE_KM, DEG } from './astro.js';

/** Extinction coefficient, magnitudes per airmass (clear sea-level site). */
export const EXTINCTION_K = 0.25;

/**
 * Diffuse-sphere phase function, normalised so F(90°) = 1.
 * phase = angle at the satellite between the Sun and the observer (0 = fully lit face).
 */
export function phaseFactor(phaseRad) {
  const f = (Math.sin(phaseRad) + (Math.PI - phaseRad) * Math.cos(phaseRad)); // F(90°)=1
  return Math.max(f, 0.03);
}

/** Relative airmass (Kasten & Young 1989); altitude in degrees. */
export function airmass(altDeg) {
  const h = Math.max(altDeg, 0);
  return 1 / (Math.sin(h * DEG) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
}

/**
 * Apparent visual magnitude of a sunlit satellite.
 * @param stdMag  standard magnitude: at 1000 km range, phase angle 90° (half lit)
 * @param rangeRe distance observer→satellite in Earth radii
 * @param phaseRad phase angle
 * @param altDeg  altitude above the horizon (for extinction relative to the zenith)
 */
export function apparentMag(stdMag, rangeRe, phaseRad, altDeg) {
  const rangeKm = rangeRe * RE_KM;
  return stdMag + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(phaseFactor(phaseRad))
    + EXTINCTION_K * (airmass(altDeg) - 1);
}

// Faintest magnitude the unaided eye can pick out at the zenith as twilight
// deepens. Piecewise-linear in the Sun's altitude; capped by the site's
// dark-sky limit (light pollution). Moonlight is not modelled.
const TWILIGHT = [
  [0, -3.0], [-3, 0.0], [-6, 2.5], [-9, 4.2], [-12, 5.5], [-15, 6.3], [-18, 7.2],
];

// Naked-eye limit <-> sky surface brightness (V magnitudes per square arcsecond),
// the usual Schaefer / Garstang relation, and its inverse.
const nelmFromSky = (v) => 7.93 - 5 * Math.log10(Math.pow(10, 4.316 - v / 5) + 1);
const skyFromNelm = (m) => 5 * (4.316 - Math.log10(Math.pow(10, (7.93 - m) / 5) - 1));
// Sky brightness in nanolamberts <-> V magnitudes per square arcsecond.
const nlFromSky = (v) => 34.08 * Math.exp(20.7233 - 0.92104 * v);
const skyFromNl = (b) => (20.7233 - Math.log(b / 34.08)) / 0.92104;

/**
 * Moonlight scattered into the sky at the zenith, in nanolamberts
 * (Krisciunas & Schaefer 1991, "A model of the brightness of moonlight").
 * @param phaseAngleDeg 0 = full Moon, 180 = new
 * @param moonAltDeg    Moon's altitude; no moonlight when it is below the horizon
 */
export function moonSkyNl(phaseAngleDeg, moonAltDeg) {
  if (!(moonAltDeg > 0)) return 0;
  const a = Math.abs(phaseAngleDeg);
  const istar = Math.pow(10, -0.4 * (3.84 + 0.026 * a + 4e-9 * a ** 4));
  const rho = 90 - moonAltDeg; // angle between the Moon and the zenith
  const f = Math.pow(10, 5.36) * (1.06 + Math.cos(rho * DEG) ** 2) + Math.pow(10, 6.15 - rho / 40);
  const xMoon = 1 / Math.sqrt(1 - 0.96 * Math.sin(rho * DEG) ** 2);
  return f * istar * Math.pow(10, -0.4 * EXTINCTION_K * xMoon) * (1 - Math.pow(10, -0.4 * EXTINCTION_K));
}

/**
 * Faintest magnitude the unaided eye can see overhead.
 * @param sunAltDeg  Sun's altitude (twilight)
 * @param darkLimit  the site's limit on a clear moonless night (light pollution)
 * @param moon       optional { altDeg, phaseAngleDeg } (see moonInfo): moonlight brightens
 *                   the sky and lowers the limit. Glare close to the Moon itself is not modelled.
 */
export function limitingMag(sunAltDeg, darkLimit = 6.5, moon = null) {
  if (sunAltDeg >= 0) return -3.0 - Math.min(sunAltDeg, 10) * 0.1;
  let v = TWILIGHT[TWILIGHT.length - 1][1];
  for (let i = 1; i < TWILIGHT.length; i++) {
    const [a0, m0] = TWILIGHT[i - 1], [a1, m1] = TWILIGHT[i];
    if (sunAltDeg >= a1) { v = m0 + (m1 - m0) * (sunAltDeg - a0) / (a1 - a0); break; }
  }
  let site = darkLimit;
  const moonNl = moon ? moonSkyNl(moon.phaseAngleDeg, moon.altDeg) : 0;
  if (moonNl > 0) {
    const dark = Math.min(darkLimit, 7.6); // the relation has no meaning beyond ~7.9
    site = Math.min(darkLimit, nelmFromSky(skyFromNl(nlFromSky(skyFromNelm(dark)) + moonNl)));
  }
  return Math.min(v, site);
}

/** Site presets: faintest star visible overhead on a clear moonless night. */
export const SKY_QUALITY = [
  { id: 'city', label: 'City centre', darkLimit: 4.0 },
  { id: 'suburb', label: 'Suburb', darkLimit: 5.0 },
  { id: 'rural', label: 'Countryside', darkLimit: 6.0 },
  { id: 'dark', label: 'Dark-sky site', darkLimit: 6.8 },
];

export const GLSL_BRIGHTNESS = /* glsl */ `
const float SKY_RE_KM = 6378.137;
const float SKY_EXT_K = 0.25;
float skyPhaseFactor(float phase) {
  return max(sin(phase) + (3.14159265 - phase) * cos(phase), 0.03);
}
float skyAirmass(float altRad) {
  float hDeg = max(degrees(altRad), 0.0);
  return 1.0 / (sin(radians(hDeg)) + 0.50572 * pow(hDeg + 6.07995, -1.6364));
}
// stdMag: magnitude at 1000 km and 90 deg phase. rangeRe in Earth radii.
float skyApparentMag(float stdMag, float rangeRe, float phase, float altRad) {
  float rangeKm = rangeRe * SKY_RE_KM;
  return stdMag + 5.0 * log(rangeKm / 1000.0) / log(10.0)
    - 2.5 * log(skyPhaseFactor(phase)) / log(10.0)
    + SKY_EXT_K * (skyAirmass(altRad) - 1.0);
}
`;

// Stars over the whole sky brighter than a given visual magnitude (cumulative
// counts from the Yale Bright Star Catalogue; beyond 6.5 extrapolated).
const STAR_COUNTS = [[-1.5, 0], [0, 4], [1, 15], [2, 48], [3, 171], [4, 513], [5, 1602], [6, 4800], [6.5, 8768], [7, 14000]];

/** Roughly how many stars an observer can see above the horizon at this limiting magnitude. */
export function starsAboveHorizon(limitMag) {
  if (limitMag <= STAR_COUNTS[0][0]) return 0;
  const last = STAR_COUNTS[STAR_COUNTS.length - 1];
  if (limitMag >= last[0]) return Math.round(last[1] / 2);
  for (let i = 1; i < STAR_COUNTS.length; i++) {
    const [m0, n0] = STAR_COUNTS[i - 1], [m1, n1] = STAR_COUNTS[i];
    if (limitMag <= m1) {
      // interpolate in log space (counts grow roughly exponentially with magnitude)
      const f = (limitMag - m0) / (m1 - m0);
      const n = n0 === 0 ? n1 * f : Math.exp(Math.log(n0) + (Math.log(n1) - Math.log(n0)) * f);
      return Math.round(n / 2);
    }
  }
  return 0;
}
