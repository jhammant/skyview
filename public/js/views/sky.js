// The ground view: stand at state.lat/lon at state.timeMs and see the sky as it
// would really look, stars and satellites judged by one rule, under the real Moon.
// Contract: createSkyView(container, { store, fleet }) returns { resize(), setActive(on), dispose() }.
//
// Optional extras (used by dev-sky.html): opts.view = { proj: 'look'|'all', az, alt, fov }
// sets the starting view; opts.census = true logs GPU counts of what the shader sees.

import * as THREE from 'three';
import { DEG, gmst, sunEci, moonEci, moonInfo, precessionAngle } from '../core/astro.js';
import { shellUniforms, MAX_SHELLS } from '../core/orbits.js';
import { limitingMag, moonSkyNl } from '../core/brightness.js';
import { createBackground, skyUniforms } from './sky/background.js';
import { createMoon } from './sky/moon.js';
import { createStars, parseStars, STAR_CATALOGUE_LIMIT } from './sky/stars.js';
import { createSatellites, MODE } from './sky/satellites.js';
import { createOverlay, compassWord } from './sky/overlay.js';
import { projectEnu } from './sky/glsl.js';
import { showAssetWarning } from './asset-warning.js';

const STAR_URL = new URL('../../assets/stars/bsc5.bin', import.meta.url);
const CAMERA_GAIN_MAG = 4;           // a camera reaches about 4 magnitudes fainter than the eye
const TRAIL_FADE_S = 240;            // trails fade with an e-folding time of 4 simulated minutes
const TRAIL_MIN_STEP_S = 0.25;          // draw a trail segment once at least this much time has passed
const TRAIL_SUBSTEP_S = 10;          // longer steps are split so curved paths stay curved
const TRAIL_MAX_JUMP_S = 20 * 60;    // a bigger jump in time starts a fresh exposure
const DISC_MARGIN = 26;              // CSS px round the whole-sky disc for N/E/S/W
const MOON_MIN_RADIUS_PX = 3.5;      // CSS px: at wide fields the Moon is drawn at least this big
const MOON_REFRESH_MS = 60000;       // the Moon moves 0.008° against the stars in a minute
// Just above the -18° where twilight ends. The page opens at nightfall, found to within
// half a minute, and that already counts as dark: otherwise loading speed picks the bearing.
const TWILIGHT_FACING_ALT = -17.9;
const ECLIPTIC_OBLIQUITY = 23.44 * DEG;

const phaseWords = (name) => name.charAt(0).toLowerCase() + name.slice(1); // 'Full Moon' -> 'full Moon'

export function twilightWord(sunAltDeg) {
  if (sunAltDeg >= 0) return 'Daylight';
  if (sunAltDeg >= -6) return 'Civil twilight';
  if (sunAltDeg >= -12) return 'Nautical twilight';
  if (sunAltDeg >= -18) return 'Astronomical twilight';
  return 'Night';
}

export function createSkyView(container, { store, fleet, view: startView, census: wantCensus, hideStars } = {}) {
  // A starting view with its own framing (the dev page) stays put when the observer moves.
  const hasLook = (v) => v && (v.az != null || v.alt != null || v.fov != null);
  const fixedLook = hasLook(startView);
  startView ??= store.get().skyView;
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const root = document.createElement('div');
  root.className = 'skv';
  container.appendChild(root);
  const canvas = document.createElement('canvas');
  canvas.className = 'skv-gl';
  root.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // ---- the view the reader controls
  const view = {
    proj: startView?.proj === 'all' ? 1 : 0,
    az: 180, alt: 25, fov: 90,
    width: 1, height: 1, dpr: 1, discR: 1,
    camR: [1, 0, 0], camU: [0, 0, 1], camF: [0, 1, 0], scale: [1, 1],
  };
  if (startView?.az != null) view.az = +startView.az;
  if (startView?.alt != null) view.alt = +startView.alt;
  // the starting view may zoom past the reader's 30° limit, to inspect the Moon's disc (dev page)
  if (startView?.fov != null) view.fov = Math.max(0.5, Math.min(120, +startView.fov));

  // ---- uniforms shared by every layer (same objects, so one update reaches all)
  const shellNow = { a: new Float32Array(MAX_SHELLS * 4), b: new Float32Array(MAX_SHELLS * 4) };
  const shellT0 = { a: new Float32Array(MAX_SHELLS * 4), b: new Float32Array(MAX_SHELLS * 4) };
  const shellT1 = { a: new Float32Array(MAX_SHELLS * 4), b: new Float32Array(MAX_SHELLS * 4) };
  const U = {
    uObs: { value: new THREE.Vector3() },
    uEast: { value: new THREE.Vector3() },
    uNorth: { value: new THREE.Vector3() },
    uUp: { value: new THREE.Vector3() },
    uProj: { value: 0 },
    uCamR: { value: new THREE.Vector3() },
    uCamU: { value: new THREE.Vector3() },
    uCamF: { value: new THREE.Vector3() },
    uScale: { value: new THREE.Vector2(1, 1) },
    uPx: { value: 1 },
    uDotCap: { value: 8 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uShellA: { value: shellNow.a },
    uShellB: { value: shellNow.b },
    uDeploy: { value: 0 },
    uSun: { value: new THREE.Vector3() },
    uSpin0: { value: new THREE.Vector2(1, 0) },
    uSpin1: { value: new THREE.Vector2(1, 0) },
    uTrailDt: { value: 0 },
    ...skyUniforms(),
  };

  const scene = new THREE.Scene();
  const bg = createBackground(U);
  scene.add(bg.mesh);
  const sats = createSatellites(U, fleet);
  scene.add(sats.points);
  const moonDisc = createMoon(U);
  scene.add(moonDisc.mesh);
  let stars = null;
  let disposed = false;
  let clearStarWarning = null;
  function loadStars() {
    fetch(STAR_URL)
      .then((r) => { if (!r.ok) throw new Error(`star catalogue: HTTP ${r.status}`); return r.arrayBuffer(); })
      .then((buf) => {
        if (disposed) return;
        stars = createStars(U, parseStars(buf));
        if (!hideStars) scene.add(stars.points);
        clearStarWarning?.();
        clearStarWarning = null;
      })
      .catch((e) => {
        if (disposed) return;
        console.warn('sky view:', e);
        clearStarWarning?.();
        clearStarWarning = showAssetWarning(root, 'Star catalogue unavailable. Stars are missing.', loadStars);
      });
  }
  loadStars();

  // ---- per-frame scratch (no allocations in the frame loop)
  const obs = { up: [0, 0, 1], east: [1, 0, 0], north: [0, 1, 0] };
  const sunEnu = [0, 0, -1];
  const subState = { timeMs: 0, enabled: null, magOverride: null };
  const dbSize = new THREE.Vector2();
  let sunAltDeg = -90, eyeLimit = 6, limit = 6, mode = 0;

  function observerAt(lat, lon, ms) {
    const la = lat * DEG, lst = gmst(ms) + lon * DEG;
    const cl = Math.cos(la), sl = Math.sin(la), ct = Math.cos(lst), st = Math.sin(lst);
    obs.up[0] = cl * ct; obs.up[1] = cl * st; obs.up[2] = sl;
    obs.east[0] = -st; obs.east[1] = ct; obs.east[2] = 0;
    obs.north[0] = -sl * ct; obs.north[1] = -sl * st; obs.north[2] = cl;
  }

  function framing() {
    return view.proj === 1 ? { proj: 'all' } : { proj: 'look', az: view.az, alt: view.alt, fov: view.fov };
  }

  function faceDefault() {
    // Twilight: face where the Sun set or will rise. Otherwise face the equator.
    const s = store.get();
    observerAt(s.lat, s.lon, s.timeMs);
    const sun = sunEci(s.timeMs);
    const e = sun[0] * obs.east[0] + sun[1] * obs.east[1] + sun[2] * obs.east[2];
    const n = sun[0] * obs.north[0] + sun[1] * obs.north[1] + sun[2] * obs.north[2];
    const u = sun[0] * obs.up[0] + sun[1] * obs.up[1] + sun[2] * obs.up[2];
    const alt = Math.asin(u) / DEG;
    if (alt < 0 && alt > TWILIGHT_FACING_ALT) view.az = ((Math.atan2(e, n) / DEG) + 360) % 360;
    else view.az = s.lat >= 0 ? 180 : 0;
    view.alt = 25;
    // Time can change without moving the camera, so save the actual bearing for sharing.
    if (view.proj === 0) store.set({ skyView: framing() });
  }
  if (!hasLook(startView)) faceDefault();

  function updateCamera() {
    const w = view.width, h = view.height;
    U.uProj.value = view.proj;
    if (view.proj === 0) {
      const a = view.az * DEG, el = view.alt * DEG;
      const f = view.camF, r = view.camR, u = view.camU;
      f[0] = Math.sin(a) * Math.cos(el); f[1] = Math.cos(a) * Math.cos(el); f[2] = Math.sin(el);
      const rl = Math.hypot(f[1], f[0]) || 1;
      r[0] = f[1] / rl; r[1] = -f[0] / rl; r[2] = 0;          // forward x up: the right-hand side
      u[0] = r[1] * f[2] - r[2] * f[1]; u[1] = r[2] * f[0] - r[0] * f[2]; u[2] = r[0] * f[1] - r[1] * f[0];
      const k = 1 / Math.tan(view.fov * DEG / 2);           // field of view across the longer side
      if (w >= h) { view.scale[0] = k; view.scale[1] = k * w / h; } else { view.scale[1] = k; view.scale[0] = k * h / w; }
    } else {
      view.discR = Math.max(40, Math.min(w, h) / 2 - DISC_MARGIN);
      view.scale[0] = view.discR / (w / 2); view.scale[1] = view.discR / (h / 2);
    }
    U.uCamR.value.fromArray(view.camR); U.uCamU.value.fromArray(view.camU); U.uCamF.value.fromArray(view.camF);
    U.uScale.value.fromArray(view.scale);
  }

  // ---- overlay and interaction
  let labelsDirty = true;
  const overlay = createOverlay(root, canvas, view, () => {
    updateCamera();
    labelsDirty = true;
    store.set({ skyView: framing() });
  });

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.width = w; view.height = h;
    renderer.setPixelRatio(view.dpr);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(dbSize);
    U.uPx.value = view.dpr;
    U.uRes.value.copy(dbSize);
    bg.uniforms.uRes.value.copy(dbSize);
    updateCamera();
    labelsDirty = true;
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  ro?.observe(root);
  resize();

  const unsub = store.subscribe((s, patch) => {
    if ('skyView' in patch) {
      const v = patch.skyView;
      if (v) {
        view.proj = v.proj === 'all' ? 1 : 0;
        if (v.az != null) view.az = +v.az;
        if (v.alt != null) view.alt = +v.alt;
        if (v.fov != null) view.fov = +v.fov;
      } else {
        view.proj = 0; view.fov = 90;
        faceDefault();
      }
      updateCamera(); overlay.syncButtons(); labelsDirty = true;
    } else if (('lat' in patch || 'lon' in patch) && !fixedLook) {
      // A new place without its own framing: face where its satellites are, even if this
      // page came from a link that carried a bearing.
      faceDefault(); updateCamera(); labelsDirty = true;
    }
  });

  // ---- camera trails (exposure mode)
  const trailKey = { lat: NaN, lon: NaN, mode: -1, deploy: NaN, enabled: null, mag: null, dark: NaN,
    proj: -1, az: NaN, alt: NaN, fov: NaN, w: 0, h: 0 };
  let trailT = NaN, trailSegT = NaN, trailClear = true;

  function trailKeyChanged(s) {
    const k = trailKey;
    const changed = k.lat !== s.lat || k.lon !== s.lon || k.mode !== mode || k.deploy !== s.deploy
      || k.enabled !== s.enabled || k.mag !== s.magOverride || k.dark !== s.darkLimit || k.proj !== view.proj
      || k.az !== view.az || k.alt !== view.alt || k.fov !== view.fov || k.w !== dbSize.x || k.h !== dbSize.y;
    if (changed) {
      k.lat = s.lat; k.lon = s.lon; k.mode = mode; k.deploy = s.deploy; k.enabled = s.enabled; k.mag = s.magOverride;
      k.dark = s.darkLimit; k.proj = view.proj; k.az = view.az; k.alt = view.alt; k.fov = view.fov; k.w = dbSize.x; k.h = dbSize.y;
    }
    return changed;
  }

  function spin(out, fromMs, toMs) {
    // the Earth turns between the two instants: rotate the earlier position into the later frame
    const a = gmst(toMs) - gmst(fromMs);
    out.set(Math.cos(a), Math.sin(a));
  }

  function runTrails(s) {
    const tr = sats.ensureTrail();
    if (!tr.rts) {
      const ext = renderer.extensions;
      tr.half = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
      const opt = { type: tr.half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      tr.rts = [new THREE.WebGLRenderTarget(dbSize.x, dbSize.y, opt), new THREE.WebGLRenderTarget(dbSize.x, dbSize.y, opt)];
      trailClear = true;
    }
    if (tr.rts[0].width !== dbSize.x || tr.rts[0].height !== dbSize.y) {
      tr.rts.forEach((rt) => rt.setSize(dbSize.x, dbSize.y));
      trailClear = true;
    }
    if (trailKeyChanged(s)) trailClear = true;
    const now = s.timeMs;
    const dt = (now - trailT) / 1000;
    if (!(dt >= 0 && dt <= TRAIL_MAX_JUMP_S)) trailClear = true;
    if (trailClear) {
      for (const rt of tr.rts) { renderer.setRenderTarget(rt); renderer.clear(); }
      trailClear = false;
      trailT = now; trailSegT = now;
    } else if (dt > 0) {
      trailT = now;
      tr.fadeMat.uniforms.tPrev.value = tr.rts[0].texture;
      tr.fadeMat.uniforms.uFade.value = Math.exp(-dt / TRAIL_FADE_S);
      tr.fadeMat.uniforms.uFloor.value = tr.half ? 0 : 1 / 255;
      renderer.setRenderTarget(tr.rts[1]);
      renderer.render(tr.fadeScene, camera);
      const segDt = (now - trailSegT) / 1000;
      if (segDt >= TRAIL_MIN_STEP_S) {
        const K = Math.min(8, Math.ceil(segDt / TRAIL_SUBSTEP_S));
        subState.enabled = s.enabled; subState.magOverride = s.magOverride;
        for (let k = 1; k <= K; k++) {
          const t0 = trailSegT + (now - trailSegT) * (k - 1) / K;
          const t1 = trailSegT + (now - trailSegT) * k / K;
          subState.timeMs = t0; shellUniforms(fleet, subState, shellT0);
          subState.timeMs = t1; shellUniforms(fleet, subState, shellT1);
          tr.shellData.set(shellT1.a, 0);
          tr.shellData.set(shellT1.b, MAX_SHELLS * 4);
          tr.shellData.set(shellT0.a, MAX_SHELLS * 8);
          tr.shellTex.needsUpdate = true;
          spin(U.uSpin0.value, t0, now); spin(U.uSpin1.value, t1, now);
          U.uTrailDt.value = (t1 - t0) / 1000;
          renderer.render(tr.lineScene, camera);
        }
        trailSegT = now;
      }
      tr.rts.reverse();
    }
    tr.compMat.uniforms.tAccum.value = tr.rts[0].texture;
    renderer.setRenderTarget(null);
  }

  // ---- 'all' mode: thin the dots when the sky is crowded so the structure stays readable.
  // Crowding depends on how many satellites are up and how many pixels each square degree gets.
  function densityScale(s) {
    let est = 0;
    for (const sh of fleet.shells) {
      if (s.enabled?.[sh.conId] === false) continue;
      let n = sh.inOrbit;
      if (s.deploy > 0) n += (sh.approved - sh.inOrbit) * Math.min(s.deploy, 1);
      if (s.deploy > 1) n += (sh.count - sh.approved) * Math.min(s.deploy - 1, 1);
      est += n * (1 - 1 / sh.radius) / 2; // share of a uniform shell above a flat horizon
    }
    const pxPerRad = view.proj === 0
      ? Math.max(view.width, view.height) / 2 / Math.tan(view.fov * DEG / 2)
      : view.discR / (Math.PI / 2);
    const crowd = Math.max(1, est) / (pxPerRad * pxPerRad) / 0.06;
    return Math.max(0.2, Math.min(1, Math.pow(1 / crowd, 0.3)));
  }

  // ---- the Moon
  // moonInfo/moonEci allocate, so they run once a simulated minute (or on a new place);
  // the direction from this observer is recomputed every frame without allocating.
  const moonCache = { t: NaN, lat: NaN, lon: NaN, geo: [0, 0, 60], info: null };
  const moonNow = { altDeg: -90, azDeg: 0, phaseAngleDeg: 180 };   // what limitingMag reads
  const moonEnu = [0, 0, -1];
  const moonDraw = { radDeg: 0.26, realDeg: 0.26, enlarged: 1 };   // angular radii, degrees
  const ecPole = [0, -Math.sin(ECLIPTIC_OBLIQUITY), Math.cos(ECLIPTIC_OBLIQUITY)]; // ECI
  const moonN = [0, 0, 1], moonE = [1, 0, 0];

  function updateMoon(s) {
    const c = moonCache;
    if (!(Math.abs(s.timeMs - c.t) < MOON_REFRESH_MS) || s.lat !== c.lat || s.lon !== c.lon) {
      c.info = moonInfo(s.lat, s.lon, s.timeMs);
      const g = moonEci(s.timeMs);
      c.geo[0] = g[0]; c.geo[1] = g[1]; c.geo[2] = g[2];
      c.t = s.timeMs; c.lat = s.lat; c.lon = s.lon;
    }
    // topocentric direction: from the observer (obs.up is also its position, radius 1)
    const dx = c.geo[0] - obs.up[0], dy = c.geo[1] - obs.up[1], dz = c.geo[2] - obs.up[2];
    const dist = Math.hypot(dx, dy, dz);
    for (let i = 0; i < 3; i++) {
      const ax = i === 0 ? obs.east : i === 1 ? obs.north : obs.up;
      moonEnu[i] = (dx * ax[0] + dy * ax[1] + dz * ax[2]) / dist;
    }
    moonNow.altDeg = Math.asin(Math.max(-1, Math.min(1, moonEnu[2]))) / DEG;
    moonNow.azDeg = ((Math.atan2(moonEnu[0], moonEnu[1]) / DEG) + 360) % 360;
    moonNow.phaseAngleDeg = c.info.phaseAngleDeg;
    moonDraw.realDeg = Math.asin(0.2725 / dist) / DEG;   // radius; the Moon's radius is 0.2725 Earth radii

    // lunar north is close to the ecliptic pole (within 1.5°, plus a few degrees of libration)
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i < 3; i++) {
      const ax = i === 0 ? obs.east : i === 1 ? obs.north : obs.up;
      const v = ecPole[0] * ax[0] + ecPole[1] * ax[1] + ecPole[2] * ax[2];
      if (i === 0) px = v; else if (i === 1) py = v; else pz = v;
    }
    // V points from the Moon to us; north is the pole with V taken out; east = north x V
    const vx = -moonEnu[0], vy = -moonEnu[1], vz = -moonEnu[2];
    const pv = px * vx + py * vy + pz * vz;
    let nx = px - pv * vx, ny = py - pv * vy, nz = pz - pv * vz;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    moonN[0] = nx; moonN[1] = ny; moonN[2] = nz;
    moonE[0] = ny * vz - nz * vy; moonE[1] = nz * vx - nx * vz; moonE[2] = nx * vy - ny * vx;
  }

  function moonUniforms() {
    const up = moonNow.altDeg > 0;
    U.uMoonEnu.value.fromArray(moonEnu);
    U.uMoonUp.value = up ? 1 : 0;
    // moonlit sky: nanolamberts from the core, mapped like the twilight sky (a dark
    // site's ~60 nL is the night floor; brightness grows as about the 2/3 power)
    const nl = moonSkyNl(moonNow.phaseAngleDeg, moonNow.altDeg);
    U.uMoonLift.value = nl > 0 ? 5e-4 * Math.pow(nl / 60, 0.66) : 0;
    const a = moonNow.phaseAngleDeg;
    const rel = Math.pow(10, -0.4 * (0.026 * a + 4e-9 * a ** 4)); // brightness relative to full
    U.uMoonGlow.value = up ? rel : 0;

    // drawn size: real, or a floor of a few pixels so it can be found at wide fields
    const H = dbSize.y || 1;
    let pxAng;   // radians per device pixel at the Moon, along the more squeezed direction
    if (view.proj === 0) {
      const cosT = moonEnu[0] * view.camF[0] + moonEnu[1] * view.camF[1] + moonEnu[2] * view.camF[2];
      pxAng = 2 / (view.scale[1] * H) * Math.max(cosT, 0.05) ** 2;
    } else {
      pxAng = Math.PI / (view.scale[1] * H);
    }
    const realRad = moonDraw.realDeg * DEG;
    const rad = Math.max(realRad, MOON_MIN_RADIUS_PX * view.dpr * pxAng);
    moonDraw.radDeg = rad / DEG;
    moonDraw.enlarged = rad / realRad;
    const mu = moonDisc.uniforms;
    mu.uMoonRad.value = rad;
    mu.uMoonShow.value = moonNow.altDeg > -moonDraw.radDeg ? 1 : 0;
    // quad half-size: the projections stretch a small disc by up to about 1.6 near the rim
    mu.uMoonBoxPx.value = (rad / pxAng) * 1.7 + 3;
    mu.uMoonNorth.value.fromArray(moonN);
    mu.uMoonEast.value.fromArray(moonE);
    mu.uMoonDay.value = 1 - 0.7 * Math.min(1, Math.max(0, (sunAltDeg + 8) / 11));
    // the Earth seen from the Moon is nearly full when the Moon is new
    mu.uEarthshine.value = 0.012 * (1 - Math.cos(a * DEG)) / 2;
  }

  /** Where the Moon should be on screen, from moonInfo's alt/az (an independent route). */
  function debugMoon() {
    const i = moonCache.info;
    const a = i.altDeg * DEG, z = i.azDeg * DEG;
    const pt = projectEnu(view, Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a), { x: 0, y: 0 });
    return { altDeg: i.altDeg, azDeg: i.azDeg, name: i.name, illuminated: i.illuminated, phaseAngleDeg: i.phaseAngleDeg,
      screen: pt && { x: pt.x, y: pt.y }, radiusDeg: moonDraw.radDeg, realRadiusDeg: moonDraw.realDeg };
  }

  // ---- readout
  let lastReadMs = -1e9;
  function updateReadout(s, nowMs) {
    if (nowMs - lastReadMs < 250) return;
    lastReadMs = nowMs;
    const a = Math.round(Math.abs(sunAltDeg));
    const sun = sunAltDeg >= 0 ? `Sun ${a}° up` : `Sun ${a}° below the horizon`;
    // Moonlight sets the limit when the limit without it would be fainter.
    const moonless = limitingMag(sunAltDeg, s.darkLimit ?? 6.5);
    const moonSets = moonNow.altDeg > 0 && eyeLimit < moonless - 0.05;
    let lim;
    if (mode === MODE.exposure) lim = `Camera reaches magnitude ${limit.toFixed(1)} (eye ${eyeLimit.toFixed(1)})`;
    else if (moonSets) lim = `Moonlight hides stars fainter than magnitude ${eyeLimit.toFixed(1)}`;
    else lim = `Faintest visible: magnitude ${eyeLimit.toFixed(1)}`;
    const info = moonCache.info;
    const phase = `${phaseWords(info.name)}, ${Math.round(info.illuminated * 100)}% lit`;
    let moon = moonNow.altDeg > 0
      ? `Moon: ${phase}, ${Math.round(moonNow.altDeg)}° up`
      : `Moon: below the horizon (${phase})`;
    if (moonNow.altDeg > -moonDraw.radDeg && moonDraw.enlarged > 1.15) {
      moon += `, drawn ${moonDraw.enlarged < 10 ? moonDraw.enlarged.toFixed(1) : Math.round(moonDraw.enlarged)} times life size`;
    }
    // Each note carries a class so a small screen can keep only the ones that explain the picture.
    const notes = [];
    if (mode === MODE.exposure && moonSets) notes.push(['limit', `Moonlight limits the eye to magnitude ${eyeLimit.toFixed(1)}.`]);
    if (mode === MODE.all) notes.push(['key', 'Every satellite above the horizon; grey ones are in Earth’s shadow.']);
    if (mode === MODE.exposure) notes.push(['key', `Stars shown to magnitude ${STAR_CATALOGUE_LIMIT}.`]);
    if (moonNow.altDeg > 0 && sunAltDeg < 0) notes.push(['glare', 'Glare close to the Moon is not modelled (the limit is the value overhead).']);
    if (view.proj === 0) notes.push(['facing', `Facing ${compassWord(view.az)}, ${Math.round(view.alt)}° up.`]);
    const noteHtml = notes.map(([kind, text]) => `<span class="skv-n-${kind}">${text}</span>`).join(' ');
    overlay.setReadout(`<span class="skv-main"><b>${twilightWord(sunAltDeg)}</b> · ${sun}<br>${lim}<br>${moon}<br></span><span class="skv-note">${noteHtml}</span>`);
  }

  // ---- the frame
  let raf = 0, active = true, lost = false, lastCensus = -1e9;
  function frame(nowMs) {
    raf = requestAnimationFrame(frame);
    if (lost || !view.width) return;
    const s = store.get();
    observerAt(s.lat, s.lon, s.timeMs);
    U.uObs.value.fromArray(obs.up); U.uUp.value.fromArray(obs.up);
    U.uEast.value.fromArray(obs.east); U.uNorth.value.fromArray(obs.north);
    const sun = sunEci(s.timeMs);
    U.uSun.value.fromArray(sun);
    for (let i = 0; i < 3; i++) {
      const ax = i === 0 ? obs.east : i === 1 ? obs.north : obs.up;
      sunEnu[i] = sun[0] * ax[0] + sun[1] * ax[1] + sun[2] * ax[2];
    }
    sunAltDeg = Math.asin(Math.max(-1, Math.min(1, sunEnu[2]))) / DEG;
    updateMoon(s);
    eyeLimit = limitingMag(sunAltDeg, s.darkLimit ?? 6.5, moonNow);
    mode = MODE[s.skyMode] ?? MODE.eye;
    limit = mode === MODE.exposure ? eyeLimit + CAMERA_GAIN_MAG : eyeLimit;
    U.uDotCap.value = mode === MODE.exposure ? 2.4 : 8;

    shellUniforms(fleet, s, shellNow);
    U.uDeploy.value = s.deploy;
    bg.uniforms.uSunEnu.value.fromArray(sunEnu);
    bg.uniforms.uSunAltDeg.value = sunAltDeg;
    bg.uniforms.uDark.value = s.darkLimit ?? 6.5;
    moonUniforms();
    if (stars) {
      stars.uniforms.uStarLimit.value = limit;
      stars.uniforms.uStarPrecession.value = precessionAngle(s.timeMs);
    }
    sats.uniforms.uMode.value = mode;
    sats.uniforms.uLimit.value = limit;
    sats.uniforms.uDensity.value = mode === MODE.all ? densityScale(s) : 1;

    if (mode === MODE.exposure) {
      runTrails(s);
      if (!sats.trail.composite.parent) scene.add(sats.trail.composite);
    } else if (sats.trail?.composite.parent) {
      scene.remove(sats.trail.composite);
      trailClear = true;
    }

    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(scene, camera);

    if (labelsDirty) { overlay.drawLabels(); labelsDirty = false; }
    updateReadout(s, nowMs);
    if (wantCensus && nowMs - lastCensus > 1000) {
      lastCensus = nowMs;
      const c = sats.census(renderer, camera, eyeLimit);
      window.__skyCensus = { ...c, limitMag: eyeLimit, sunAltDeg, moon: debugMoon() };
      console.log(`[sky census] above=${c.above} sunlit=${c.aboveSunlit} visible=${c.visible} limit=${eyeLimit.toFixed(2)} sunAlt=${sunAltDeg.toFixed(2)} ${c.exact ? 'exact' : 'half-float'}`);
    }
  }

  function start() { if (!raf && active && !lost && !disposed) raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  // ---- context loss: three.js recreates its GPU objects on restore; we rebuild the trail buffers
  const onLost = (e) => { e.preventDefault(); lost = true; stop(); };
  const onRestored = () => {
    lost = false;
    // the old GL objects died with the context; three.js builds fresh ones for the same
    // render targets on next use, so they only need clearing
    trailClear = true; labelsDirty = true;
    start();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  start();

  return {
    resize,
    setActive(on) { active = !!on; if (active) start(); else stop(); },
    dispose() {
      disposed = true;
      stop();
      unsub();
      ro?.disconnect();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      overlay.dispose();
      clearStarWarning?.();
      bg.dispose(); sats.dispose(); moonDisc.dispose(); stars?.dispose();
      renderer.dispose();
      root.remove();
    },
    /** For tests and the dev page. */
    debug: { renderer, view, stars: () => stars, census: () => sats.census(renderer, camera, eyeLimit), moon: debugMoon },
  };
}
