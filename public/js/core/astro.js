// Time, Sun and observer geometry. Everything here is plain double-precision
// JavaScript; the GPU only ever receives small, already-reduced angles.
//
// Frames: ECI (Earth-centred inertial, z = north pole, x = vernal equinox).
// Lengths are in Earth radii (RE = 1) unless a name ends in Km.

export const RE_KM = 6378.137;
export const MU_KM3_S2 = 398600.4418;
export const J2 = 1.08262668e-3;
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
/** Epoch that orbital phases are measured from (UTC). */
export const EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

export const mod = (x, m) => ((x % m) + m) % m;

export function julianDate(ms) {
  return ms / 86400000 + 2440587.5;
}

/** Greenwich mean sidereal time, radians, 0..2π. */
export function gmst(ms) {
  const d = julianDate(ms) - 2451545.0;
  return mod(280.46061837 + 360.98564736629 * d, 360) * DEG;
}

/** Mean right ascension of the Sun (mean longitude), radians. Used for sun-synchronous planes. */
export function sunMeanRa(ms) {
  const n = julianDate(ms) - 2451545.0;
  return mod(280.46 + 0.9856474 * n, 360) * DEG;
}

/** Unit vector from Earth to the Sun in ECI (Astronomical Almanac low-precision, ~0.01°). */
export function sunEci(ms) {
  const n = julianDate(ms) - 2451545.0;
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = mod(357.528 + 0.9856003 * n, 360) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * n) * DEG;
  return [Math.cos(lambda), Math.cos(eps) * Math.sin(lambda), Math.sin(eps) * Math.sin(lambda)];
}

/**
 * Observer position and local axes in ECI (spherical Earth, sea level).
 * @returns {{pos:number[], up:number[], east:number[], north:number[], lst:number}}
 */
export function observerEci(latDeg, lonDeg, ms) {
  const lat = latDeg * DEG;
  const lst = mod(gmst(ms) + lonDeg * DEG, TAU);
  const cl = Math.cos(lat), sl = Math.sin(lat), ct = Math.cos(lst), st = Math.sin(lst);
  const up = [cl * ct, cl * st, sl];
  return {
    pos: up.slice(),
    up,
    east: [-st, ct, 0],
    north: [-sl * ct, -sl * st, cl],
    lst,
  };
}

/** Altitude of the Sun above the observer's horizon, degrees (no refraction). */
export function sunAltitudeDeg(latDeg, lonDeg, ms) {
  const o = observerEci(latDeg, lonDeg, ms);
  const s = sunEci(ms);
  return Math.asin(o.up[0] * s[0] + o.up[1] * s[1] + o.up[2] * s[2]) / DEG;
}

/** Sub-solar point (where the Sun is overhead): {lat, lon} in degrees. */
export function subSolarPoint(ms) {
  const s = sunEci(ms);
  const lat = Math.asin(s[2]) / DEG;
  const lon = mod((Math.atan2(s[1], s[0]) - gmst(ms)) / DEG + 180, 360) - 180;
  return { lat, lon };
}

/** Convert an ECI vector to altitude/azimuth (degrees; azimuth from north through east). */
export function eciToAltAz(obs, v) {
  const dx = v[0] - obs.pos[0], dy = v[1] - obs.pos[1], dz = v[2] - obs.pos[2];
  const range = Math.hypot(dx, dy, dz);
  const e = (dx * obs.east[0] + dy * obs.east[1] + dz * obs.east[2]) / range;
  const n = (dx * obs.north[0] + dy * obs.north[1] + dz * obs.north[2]) / range;
  const u = (dx * obs.up[0] + dy * obs.up[1] + dz * obs.up[2]) / range;
  return { alt: Math.asin(u) / DEG, az: mod(Math.atan2(e, n) / DEG, 360), range };
}
