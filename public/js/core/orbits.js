// The fleet: every satellite as four numbers, propagated on the GPU.
//
// Each satellite is on a circular orbit in a "shell" (altitude + inclination).
// Per satellite we store (raan0, u0, shellIndex, deploy):
//   raan0      right ascension of its orbital plane at the epoch, radians
//   u0         its angle along the orbit at the epoch, radians
//   shellIndex which shell it belongs to (index into fleet.shells)
//   deploy     0 = in orbit today, (0,1] = approved but not launched,
//              (1,2] = filed but not approved. Shown when deploy <= state.deploy.
// Per shell, per frame, the CPU sends two small angles (computed in double
// precision so nothing drifts over years): how far satellites have moved along
// the orbit, and how far the plane has turned (J2 precession, or tracking the
// Sun for sun-synchronous shells).

import { RE_KM, MU_KM3_S2, J2, DEG, TAU, EPOCH_MS, mod, sunMeanRa, observerEci, sunEci, moonInfo } from './astro.js';
import { apparentMag, limitingMag } from './brightness.js';

export const MAX_SHELLS = 96;
export const MAX_CONSTELLATIONS = 32;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mean motion (rad/s) and J2 nodal precession (rad/s) of a circular orbit. */
export function orbitRates(altKm, incDeg) {
  const a = RE_KM + altKm;
  const n = Math.sqrt(MU_KM3_S2 / (a * a * a));
  const raanDot = -1.5 * n * J2 * (RE_KM / a) ** 2 * Math.cos(incDeg * DEG);
  return { n, raanDot, periodMin: TAU / n / 60 };
}

/** The controls only need shell metadata, available before the worker finishes. */
export function fleetMetadata(catalogue) {
  const shells = [];
  const constellations = [];
  catalogue.forEach((c, ci) => {
    if (ci >= MAX_CONSTELLATIONS) throw new Error('too many constellations');
    constellations.push({ ...c, index: ci, shellIndices: [] });
    c.shells.forEach((s) => {
      const count = Math.round(s.count);
      const approved = Math.min(Math.round(s.approved ?? 0), count);
      const inOrbit = Math.min(Math.round(s.inOrbit ?? 0), approved);
      const planes = Math.max(1, Math.round(s.planes ?? Math.sqrt(count)));
      shells.push({
        ...s, count, approved, inOrbit, planes,
        con: ci, conId: c.id, index: shells.length,
        radius: (RE_KM + s.altKm) / RE_KM,
        inc: s.incDeg * DEG,
        stdMag: s.stdMag ?? c.stdMag?.value ?? 7,
        ...orbitRates(s.altKm, s.incDeg),
      });
      constellations[ci].shellIndices.push(shells.length - 1);
    });
  });
  if (shells.length > MAX_SHELLS) throw new Error(`too many shells (${shells.length} > ${MAX_SHELLS})`);

  const total = shells.reduce((a, s) => a + s.count, 0);
  return { count: total, shells, constellations };
}

function prepareFleet(catalogue) {
  const fleet = fleetMetadata(catalogue);
  fleet.attrs = new Float32Array(fleet.count * 4);
  fleet.shellStart = new Uint32Array(fleet.shells.length);
  fleet.shellCount = new Uint32Array(fleet.shells.length);
  return fleet;
}

function* fillShell(fleet, s, start) {
  let k = start;
  fleet.shellStart[s.index] = k;
  fleet.shellCount[s.index] = s.count;
  const rnd = mulberry32(0x5ca1ab1e ^ (s.index * 2654435761));
  const P = s.planes;
  const perPlane = Math.ceil(s.count / P);
  // Sun-synchronous shells keep their planes at fixed local times: planes are
  // spread over ltanSpreadH hours around ltanH instead of all the way round.
  const sunSync = s.ltanH != null;
  const spread = sunSync ? (s.ltanSpreadH ?? 0) * 15 * DEG : TAU;
  for (let i = 0; i < s.count; i++) {
    const p = i % P, q = Math.floor(i / P);
    const raan0 = sunSync ? (P > 1 ? (p / (P - 1) - 0.5) * spread : 0) : (p / P) * TAU;
    // Walker-style phasing between neighbouring planes plus a little scatter.
    const u0 = mod((q / perPlane) * TAU + (p / P) * (TAU / perPlane) * 0.5 + (rnd() - 0.5) * (TAU / perPlane) * 0.2, TAU);
    // Deployment order: a random draw decides which satellites exist at each stage.
    const r = rnd() * s.count;
    let deploy;
    if (r < s.inOrbit) deploy = 0;
    else if (r < s.approved) deploy = 0.0001 + 0.9999 * (r - s.inOrbit) / (s.approved - s.inOrbit);
    else deploy = 1.0001 + 0.9999 * (r - s.approved) / (s.count - s.approved);
    fleet.attrs[k * 4] = raan0;
    fleet.attrs[k * 4 + 1] = u0;
    fleet.attrs[k * 4 + 2] = s.index;
    fleet.attrs[k * 4 + 3] = deploy;
    k++;
    if (k % 8192 === 0 && k < fleet.count) yield;
  }
}

/**
 * Build the fleet from the catalogue (see data/catalogue.js for the schema).
 * @returns {{
 *   count:number, attrs:Float32Array, shells:object[], constellations:object[],
 *   shellStart:Uint32Array, shellCount:Uint32Array }}
 * attrs is 4 floats per satellite: raan0, u0, shellIndex, deploy.
 * Satellites of one shell are contiguous: [shellStart[s], shellStart[s]+shellCount[s]).
 */
export function buildFleet(catalogue) {
  const fleet = prepareFleet(catalogue);
  let start = 0;
  for (const s of fleet.shells) {
    for (const _ of fillShell(fleet, s, start)) void _;
    start += s.count;
  }
  return fleet;
}

function yieldToPage() {
  return globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));
}

/** Fallback for browsers without a worker. Chunks span shell boundaries. */
export async function buildFleetAsync(catalogue, yieldTask = yieldToPage) {
  const fleet = prepareFleet(catalogue);
  let start = 0;
  for (const s of fleet.shells) {
    for (const _ of fillShell(fleet, s, start)) await yieldTask();
    start += s.count;
  }
  return fleet;
}

/** Angle moved along the orbit, and plane rotation, for one shell at a time (radians, 0..2π). */
export function shellAngles(shell, timeMs) {
  const t = (timeMs - EPOCH_MS) / 1000;
  const phase = mod(shell.n * t, TAU);
  const raanShift = shell.ltanH != null
    ? mod(sunMeanRa(timeMs) + (shell.ltanH - 12) * 15 * DEG, TAU)
    : mod(shell.raanDot * t, TAU);
  return { phase, raanShift };
}

/**
 * Per-frame shell uniforms for the shaders.
 * @param state  the store state (uses timeMs, enabled, magOverride)
 * @returns {{a:Float32Array, b:Float32Array}}  each MAX_SHELLS*4 floats:
 *   a = radius (RE), inclination, phase, raanShift
 *   b = standard magnitude, enabled (0/1), constellation index, 0
 */
export function shellUniforms(fleet, state, out) {
  const a = out?.a ?? new Float32Array(MAX_SHELLS * 4);
  const b = out?.b ?? new Float32Array(MAX_SHELLS * 4);
  for (const s of fleet.shells) {
    const { phase, raanShift } = shellAngles(s, state.timeMs);
    const i = s.index * 4;
    a[i] = s.radius; a[i + 1] = s.inc; a[i + 2] = phase; a[i + 3] = raanShift;
    b[i] = state.magOverride?.[s.conId] ?? s.stdMag;
    b[i + 1] = state.enabled?.[s.conId] === false ? 0 : 1;
    b[i + 2] = s.con; b[i + 3] = 0;
  }
  return { a, b };
}

/** How many satellites are switched on for the given state (deploy stage + toggles). */
export function activeCount(fleet, state) {
  let n = 0;
  const d = state.deploy;
  for (const s of fleet.shells) {
    if (state.enabled?.[s.conId] === false) continue;
    n += s.inOrbit;
    if (d > 0) n += Math.round((s.approved - s.inOrbit) * Math.min(d, 1));
    if (d > 1) n += Math.round((s.count - s.approved) * Math.min(d - 1, 1));
  }
  return n;
}

/** ECI position (Earth radii) of satellite i. Mirrors the GLSL below. */
export function satEci(fleet, i, angles, out = [0, 0, 0]) {
  const s = fleet.shells[fleet.attrs[i * 4 + 2]];
  const ang = angles[s.index];
  const raan = fleet.attrs[i * 4] + ang.raanShift;
  const u = fleet.attrs[i * 4 + 1] + ang.phase;
  const cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(raan), sO = Math.sin(raan);
  const ci = Math.cos(s.inc), si = Math.sin(s.inc);
  out[0] = s.radius * (cO * cu - sO * su * ci);
  out[1] = s.radius * (sO * cu + cO * su * ci);
  out[2] = s.radius * (su * si);
  return out;
}

/** 1 if the point (Earth radii, ECI) is in sunlight, 0 in Earth's shadow (cylindrical umbra). */
export function sunlit(r, sun) {
  const s = r[0] * sun[0] + r[1] * sun[1] + r[2] * sun[2];
  if (s > 0) return 1;
  const px = r[0] - s * sun[0], py = r[1] - s * sun[1], pz = r[2] - s * sun[2];
  return px * px + py * py + pz * pz > 1 ? 1 : 0;
}

const COUNT_CHUNK = 65536; // satellites between pauses when counting on the page: a few milliseconds

/**
 * Count what an observer has overhead right now. Exact (every active satellite),
 * ~50 ms for a million; run it in a Web Worker or throttle it.
 * @returns {{ active, above, aboveSunlit, visible, brightestMag, limitMag, sunAltDeg, moon,
 *            perConstellation: {id, above, aboveSunlit, visible}[] }}
 *   above       above the horizon (min elevation minAltDeg, default 0)
 *   aboveSunlit above the horizon and in sunlight
 *   visible     ...and brighter than the naked-eye limit for this sky (twilight, light
 *               pollution and moonlight)
 *   moon        moonInfo() for this observer and instant
 */
export function evaluateSky(fleet, state, options) {
  const count = countSky(fleet, state, options);
  let step = count.next();
  while (!step.done) step = count.next();
  return step.value;
}

/** evaluateSky in short steps, for browsers without a worker. `state` must not change meanwhile. */
export async function evaluateSkyAsync(fleet, state, options, yieldTask = yieldToPage) {
  const count = countSky(fleet, state, options);
  let step = count.next();
  while (!step.done) { await yieldTask(); step = count.next(); }
  return step.value;
}

function* countSky(fleet, state, { minAltDeg = 0 } = {}) {
  const { timeMs, lat, lon, deploy } = state;
  const obs = observerEci(lat, lon, timeMs);
  const sun = sunEci(timeMs);
  const sunAltDeg = Math.asin(obs.up[0] * sun[0] + obs.up[1] * sun[1] + obs.up[2] * sun[2]) / DEG;
  const moon = moonInfo(lat, lon, timeMs);
  const limitMag = limitingMag(sunAltDeg, state.darkLimit ?? 6.5, moon);
  const sinMin = Math.sin(minAltDeg * DEG);
  const per = fleet.constellations.map((c) => ({ id: c.id, above: 0, aboveSunlit: 0, visible: 0 }));
  let active = 0, above = 0, aboveSunlit = 0, visible = 0, brightestMag = 99;
  const A = fleet.attrs;
  const r = [0, 0, 0];
  for (const s of fleet.shells) {
    if (state.enabled?.[s.conId] === false) continue;
    const { phase, raanShift } = shellAngles(s, timeMs);
    const ci = Math.cos(s.inc), si = Math.sin(s.inc), R = s.radius;
    const stdMag = state.magOverride?.[s.conId] ?? s.stdMag;
    const pc = per[s.con];
    // A satellite can only be above the horizon if it is within this angle of the observer.
    const cosMax = 1 / R;
    const end = fleet.shellStart[s.index] + fleet.shellCount[s.index];
    for (let i = fleet.shellStart[s.index]; i < end; i++) {
      if ((i + 1) % COUNT_CHUNK === 0) yield;
      if (A[i * 4 + 3] > deploy) continue;
      active++;
      const raan = A[i * 4] + raanShift, u = A[i * 4 + 1] + phase;
      const cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(raan), sO = Math.sin(raan);
      const x = cO * cu - sO * su * ci, y = sO * cu + cO * su * ci, z = su * si; // unit vector
      const cosSep = x * obs.up[0] + y * obs.up[1] + z * obs.up[2];
      if (cosSep < cosMax) continue; // below the horizon
      r[0] = x * R; r[1] = y * R; r[2] = z * R;
      const dx = r[0] - obs.pos[0], dy = r[1] - obs.pos[1], dz = r[2] - obs.pos[2];
      const range = Math.hypot(dx, dy, dz);
      const sinAlt = (dx * obs.up[0] + dy * obs.up[1] + dz * obs.up[2]) / range;
      if (sinAlt < sinMin) continue;
      above++; pc.above++;
      if (!sunlit(r, sun)) continue;
      aboveSunlit++; pc.aboveSunlit++;
      // phase angle at the satellite between Sun and observer
      const cosPhase = -(dx * sun[0] + dy * sun[1] + dz * sun[2]) / range;
      const mag = apparentMag(stdMag, range, Math.acos(Math.max(-1, Math.min(1, cosPhase))), Math.asin(sinAlt) / DEG);
      if (mag < brightestMag) brightestMag = mag;
      if (mag <= limitMag) { visible++; pc.visible++; }
    }
  }
  return { active, above, aboveSunlit, visible, brightestMag, limitMag, sunAltDeg, moon, perConstellation: per };
}

// GLSL shared by both views. Declare `in vec4 aSat;` yourself and call
// skySatEci(aSat) for the ECI position in Earth radii (z = north pole).
// three.js is y-up: convert with vec3(p.x, p.z, -p.y).
export const GLSL_ORBIT = /* glsl */ `
#define MAX_SHELLS ${MAX_SHELLS}
#ifdef SKY_SHELL_TEXTURE
uniform sampler2D uShells; // rows: shell A, shell B, previous shell A
vec4 skyShellA(int i) { return texelFetch(uShells, ivec2(i, 0), 0); }
vec4 skyShellB(int i) { return texelFetch(uShells, ivec2(i, 1), 0); }
#else
uniform vec4 uShellA[MAX_SHELLS]; // radius (RE), inclination, phase, raanShift
uniform vec4 uShellB[MAX_SHELLS]; // standard magnitude, enabled, constellation index, 0
vec4 skyShellA(int i) { return uShellA[i]; }
vec4 skyShellB(int i) { return uShellB[i]; }
#endif
uniform float uDeploy;            // 0 today .. 1 everything approved .. 2 everything filed

vec3 skySatEci(vec4 sat) {
  vec4 sa = skyShellA(int(sat.z + 0.5));
  float raan = sat.x + sa.w;
  float u = sat.y + sa.z;
  float cu = cos(u), su = sin(u), cO = cos(raan), sO = sin(raan);
  float ci = cos(sa.y), si = sin(sa.y);
  return sa.x * vec3(cO * cu - sO * su * ci, sO * cu + cO * su * ci, su * si);
}
float skyStdMag(vec4 sat) { return skyShellB(int(sat.z + 0.5)).x; }
int skyConstellation(vec4 sat) { return int(skyShellB(int(sat.z + 0.5)).z + 0.5); }
// 1.0 if this satellite is switched on (deployment stage and constellation toggle).
float skyActive(vec4 sat) {
  return (sat.w <= uDeploy && skyShellB(int(sat.z + 0.5)).y > 0.5) ? 1.0 : 0.0;
}
// 1.0 in sunlight, 0.0 in Earth's shadow; a short ramp stands in for the penumbra.
float skySunlit(vec3 r, vec3 sunDir) {
  float s = dot(r, sunDir);
  if (s > 0.0) return 1.0;
  return smoothstep(0.997, 1.003, length(r - s * sunDir)); // centred on the CPU's hard edge at 1.0
}
`;
