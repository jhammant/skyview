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

/** General precession in ecliptic longitude from J2000, in radians. */
export function precessionAngle(ms) {
  const years = (julianDate(ms) - 2451545.0) / 365.25;
  return (50.29 / 3600) * years * DEG;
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

// ---- The Moon -------------------------------------------------------------
// Astronomical Almanac low-precision series: about 0.3° in position, which is
// less than the Moon's own width, and 0.2% in distance.

const sind = (d) => Math.sin(d * DEG);
const cosd = (d) => Math.cos(d * DEG);

function sunLongitudeDeg(ms) {
  const n = julianDate(ms) - 2451545.0;
  const g = mod(357.528 + 0.9856003 * n, 360);
  return mod(280.46 + 0.9856474 * n + 1.915 * sind(g) + 0.02 * sind(2 * g), 360);
}

function moonEcliptic(ms) {
  const T = (julianDate(ms) - 2451545.0) / 36525;
  const lon = 218.32 + 481267.881 * T
    + 6.29 * sind(135.0 + 477198.87 * T) - 1.27 * sind(259.3 - 413335.36 * T)
    + 0.66 * sind(235.7 + 890534.22 * T) + 0.21 * sind(269.9 + 954397.74 * T)
    - 0.19 * sind(357.5 + 35999.05 * T) - 0.11 * sind(186.5 + 966404.03 * T);
  const lat = 5.13 * sind(93.3 + 483202.02 * T) + 0.28 * sind(228.2 + 960400.89 * T)
    - 0.28 * sind(318.3 + 6003.15 * T) - 0.17 * sind(217.6 - 407332.21 * T);
  const parallax = 0.9508 + 0.0518 * cosd(135.0 + 477198.87 * T) + 0.0095 * cosd(259.3 - 413335.36 * T)
    + 0.0078 * cosd(235.7 + 890534.22 * T) + 0.0028 * cosd(269.9 + 954397.74 * T);
  return { lon: mod(lon, 360), lat, distRe: 1 / sind(parallax) };
}

/** Geocentric position of the Moon in ECI, in Earth radii (about 60 away). */
export function moonEci(ms) {
  const { lon, lat, distRe } = moonEcliptic(ms);
  const eps = 23.439 - 0.0000004 * (julianDate(ms) - 2451545.0);
  const cb = cosd(lat), sb = sind(lat), cl = cosd(lon), sl = sind(lon), ce = cosd(eps), se = sind(eps);
  return [distRe * cb * cl, distRe * (ce * cb * sl - se * sb), distRe * (se * cb * sl + ce * sb)];
}

const PHASE_NAMES = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous',
  'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

/**
 * The Moon as one observer sees it (parallax included: it shifts the Moon by up to a degree).
 * @returns {{
 *   altDeg:number, azDeg:number,   where it is in the sky (no refraction)
 *   dir:number[],                  unit vector observer→Moon, ECI
 *   distRe:number,                 distance from the observer, Earth radii
 *   angularDiameterDeg:number,     about 0.52
 *   phaseAngleDeg:number,          Sun–Moon–observer angle: 0 = full, 180 = new
 *   illuminated:number,            lit fraction of the disc, 0..1
 *   waxing:boolean, ageDeg:number, ageDeg = Moon's ecliptic longitude ahead of the Sun, 0..360
 *   name:string }}                 'Waxing gibbous' etc.
 */
export function moonInfo(latDeg, lonDeg, ms) {
  const obs = observerEci(latDeg, lonDeg, ms);
  const m = moonEci(ms);
  const d = [m[0] - obs.pos[0], m[1] - obs.pos[1], m[2] - obs.pos[2]];
  const distRe = Math.hypot(d[0], d[1], d[2]);
  const dir = [d[0] / distRe, d[1] / distRe, d[2] / distRe];
  const aa = eciToAltAz(obs, m);
  const sun = sunEci(ms);
  // The Sun is ~390 times farther than the Moon, so the phase angle is very nearly
  // 180° minus the Sun–Moon separation seen from the observer.
  const cosElong = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2];
  const elongationDeg = Math.acos(Math.max(-1, Math.min(1, cosElong))) / DEG;
  const phaseAngleDeg = 180 - elongationDeg;
  const illuminated = (1 + Math.cos(phaseAngleDeg * DEG)) / 2;
  const ageDeg = mod(moonEcliptic(ms).lon - sunLongitudeDeg(ms), 360);
  const waxing = ageDeg < 180;
  // Eight names: the four exact phases get a ±7° window (about half a day either side).
  let idx;
  if (ageDeg < 7 || ageDeg > 353) idx = 0;
  else if (Math.abs(ageDeg - 90) < 7) idx = 2;
  else if (Math.abs(ageDeg - 180) < 7) idx = 4;
  else if (Math.abs(ageDeg - 270) < 7) idx = 6;
  else idx = ageDeg < 90 ? 1 : ageDeg < 180 ? 3 : ageDeg < 270 ? 5 : 7;
  return {
    altDeg: aa.alt, azDeg: aa.az, dir, distRe,
    angularDiameterDeg: 2 * Math.asin(0.2725 / distRe) / DEG,
    phaseAngleDeg, elongationDeg, illuminated, waxing, ageDeg, name: PHASE_NAMES[idx],
  };
}
