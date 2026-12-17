// The globe view: the Earth from space with every active satellite on its orbit.
// Contract: createGlobeView(container, { store, fleet }) returns { resize(), setActive(on), dispose() }.
//
// Pipeline per frame (no allocations of our own, only uniforms change):
//   1. satellites are summed into a half-float buffer, depth-tested against the Earth
//   2. stars, Earth and atmosphere are drawn to the canvas
//   3. the satellite buffer is tone-mapped on top (hue kept, never clipped to white)
//   4. the observer's marker and horizon rings go on last
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { gmst, sunEci } from '../core/astro.js';
import { shellUniforms, activeCount } from '../core/orbits.js';
import { createEarth } from './globe/earth.js';
import { createSatellites, createComposite } from './globe/satellites.js';
import { createObserver, createMarker } from './globe/observer.js';
import { createStars } from './globe/stars.js';
import { latLonToScene, sceneToLatLon, eciToSceneMatrix } from './globe/frames.js';
import { showAssetWarning } from './asset-warning.js';

const FOV = 40;
const MIN_DIST = 1.12;   // ~765 km above the ground: inside the upper shells
const MAX_DIST = 14;
const GLIDE_MS = 1400;
const nf = new Intl.NumberFormat('en-GB');

const CSS = `
.skyg-root{position:absolute;inset:0;overflow:hidden;background:#020409}
.skyg-root canvas{display:block;width:100%;height:100%;outline:none;cursor:grab}
.skyg-root canvas:active{cursor:grabbing}
.skyg-root canvas:focus-visible{box-shadow:inset 0 0 0 2px var(--sky-fg,#dfe6f3)}
.skyg-ui{position:absolute;right:10px;bottom:10px;display:flex;gap:6px;pointer-events:none}
.skyg-ui button{pointer-events:auto;font:inherit;font-size:12px;line-height:1;padding:7px 10px;border-radius:6px;
  color:var(--sky-fg,#dfe6f3);background:var(--sky-panel,rgba(10,14,24,.72));border:1px solid rgba(255,255,255,.16);
  cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.skyg-ui button:hover{border-color:rgba(255,255,255,.4)}
.skyg-ui button:focus-visible{outline:2px solid var(--sky-fg,#dfe6f3);outline-offset:2px}
.skyg-ui button[aria-pressed=true]{border-color:var(--sky-fg,#dfe6f3)}
.skyg-msg{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:var(--sky-muted,#9aa6bb)}
`;

function injectCss() {
  if (document.getElementById('skyg-css')) return;
  const el = document.createElement('style');
  el.id = 'skyg-css';
  el.textContent = CSS;
  document.head.appendChild(el);
}

/** Camera distance that fits the outer shells in view for this aspect ratio. */
function fitDistance(aspect) {
  const halfV = (FOV / 2) * Math.PI / 180;
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  const half = Math.min(halfV, halfH);
  return Math.min(MAX_DIST, Math.max(2.2, 1.22 / Math.sin(half * 0.82)));
}

/**
 * @param {HTMLElement} container
 * @param {{ store, fleet, textureTier?: 'hi'|'lo', noHdr?: boolean }} ctx
 *   textureTier and noHdr are optional overrides for testing; by default the
 *   view picks the texture size from the screen and uses HDR when it can.
 */
export function createGlobeView(container, { store, fleet, textureTier, noHdr = false }) {
  injectCss();
  const root = document.createElement('div');
  root.className = 'skyg-root';
  container.appendChild(root);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('globe: WebGL 2 unavailable', err);
    const msg = document.createElement('div');
    msg.className = 'skyg-msg';
    msg.textContent = 'The globe needs WebGL 2, which this browser does not offer.';
    root.appendChild(msg);
    return { resize() {}, setActive() {}, dispose() { root.remove(); } };
  }
  renderer.autoClear = false;
  renderer.setClearColor(0x020409, 1);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  root.appendChild(canvas);

  const small = textureTier ? textureTier === 'lo'
    : Math.min(screen.width, screen.height) < 700 || renderer.capabilities.maxTextureSize < 4096;

  // --- scenes -------------------------------------------------------------
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.005, 300);
  const scene = new THREE.Scene();          // stars, Earth, atmosphere
  const satScene = new THREE.Scene();       // Earth depth + satellites (HDR pass)
  const overlay = new THREE.Scene();        // observer marker and rings

  const stars = createStars();
  scene.add(stars.points);
  let clearEarthWarning = null;
  const earth = createEarth(renderer, { small,
    onError() {
      if (clearEarthWarning) return;
      clearEarthWarning = showAssetWarning(root, 'The Earth textures could not be loaded, so surface detail and city lights are missing.', () => {
        clearEarthWarning = null;
        earth.retry();
      });
    },
    onReady() { clearEarthWarning?.(); clearEarthWarning = null; },
  });
  scene.add(earth.group);
  const sats = createSatellites(fleet);
  satScene.add(earth.depthMesh, sats.points);
  const overlayRoot = new THREE.Group();    // turns with the Earth
  overlay.add(overlayRoot);
  const observer = createObserver();
  overlayRoot.add(observer.group);
  const comp = createComposite();

  const hdr = !noHdr
    && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  let rt = null;
  if (hdr) {
    rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false,
    });
    comp.uniforms.uHdr.value = rt.texture;
  } else {
    // No float colour buffers: draw satellites straight onto the canvas instead.
    satScene.remove(earth.depthMesh);
  }

  // --- camera -------------------------------------------------------------
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = MIN_DIST;
  controls.maxDistance = MAX_DIST;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.6;

  let earthFixed = true;
  const tmpV = new THREE.Vector3();
  const obsLocal = new THREE.Vector3();     // observer, Earth-fixed scene axes
  const obsWorld = new THREE.Vector3();
  const sunScene = earth.sun;
  const M = sats.uniforms.uEciToScene.value;
  const s0 = store.get();
  let lastLat = NaN, lastLon = NaN;

  function placeCamera(dist) {
    latLonToScene(s0.lat, s0.lon, tmpV);
    camera.position.copy(tmpV).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    controls.update();
  }

  // Glide: turn the camera around the Earth to look down on a place.
  const glide = { on: false, t0: 0, from: new THREE.Vector3(), dist0: 0, dist1: 0 };
  const qFull = new THREE.Quaternion(), qStep = new THREE.Quaternion(), qId = new THREE.Quaternion();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function startGlide() {
    glide.on = true;
    glide.t0 = performance.now();
    glide.from.copy(camera.position).normalize();
    glide.dist0 = camera.position.length();
    glide.dist1 = Math.min(glide.dist0, fitDistance(camera.aspect));
    if (reduceMotion.matches) glide.t0 -= GLIDE_MS;
  }
  function stepGlide(now) {
    if (!glide.on) return;
    const t = Math.min(1, Math.max(0, (now - glide.t0) / GLIDE_MS));
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    tmpV.copy(obsWorld).normalize();
    qFull.setFromUnitVectors(glide.from, tmpV);
    qStep.slerpQuaternions(qId, qFull, e);
    camera.position.copy(glide.from).applyQuaternion(qStep)
      .multiplyScalar(glide.dist0 + (glide.dist1 - glide.dist0) * e);
    if (t >= 1) glide.on = false;
  }
  controls.addEventListener('start', () => { glide.on = false; });

  // --- per-frame update ---------------------------------------------------
  let cssW = 1, cssH = 1, dpr = 1, focalDev = 1;
  let lastActive = -1;
  function update(s, now) {
    const g = gmst(s.timeMs);
    const sun = sunEci(s.timeMs);
    eciToSceneMatrix(g, earthFixed, M);
    sats.uniforms.uSunEci.value.set(sun[0], sun[1], sun[2]);
    sunScene.set(sun[0], sun[1], sun[2]).applyMatrix3(M).normalize();
    const rotY = earthFixed ? 0 : g;
    earth.group.rotation.y = rotY;
    overlayRoot.rotation.y = rotY;

    shellUniforms(fleet, s, sats.shellBuffers);
    sats.uniforms.uDeploy.value = s.deploy;

    if (s.lat !== lastLat || s.lon !== lastLon) {
      lastLat = s.lat; lastLon = s.lon;
      latLonToScene(s.lat, s.lon, obsLocal);
      observer.place(obsLocal);
    }
    obsWorld.copy(obsLocal).applyAxisAngle(THREE.Object3D.DEFAULT_UP, rotY);

    stepGlide(now);
    const d = Math.max(camera.position.length(), 1.001);
    controls.rotateSpeed = Math.min(0.6, Math.max(0.04, (d - 1) * 0.3));
    controls.update();

    // Point size and light per satellite from how crowded the screen is.
    // rho = satellites per CSS pixel² on the shell facing us (~1.1 Earth radii).
    const n = activeCount(fleet, s);
    if (n !== lastActive) { lastActive = n; describe(s, n); }
    const focalCss = focalDev / dpr;
    const dist = Math.max(camera.position.length() - 1.08, 0.04);
    const rho = Math.max(n, 1) / (4 * Math.PI * 1.21) * (dist / focalCss) ** 2 * 2.2;
    const size = Math.min(3.2, Math.max(1.25, 0.8 / Math.sqrt(rho)));
    const energy = Math.min(size * size * 1.7, 0.32 / rho);
    const sizeDev = size * dpr;
    sats.uniforms.uSize.value = sizeDev;
    sats.uniforms.uSoft.value = Math.min(1, Math.max(0, (sizeDev - 2.5) / 1.5));
    sats.uniforms.uEnergy.value = (energy / (size * size)) * (hdr ? 1 : 0.6);
    observer.setScale(focalDev, dpr);
  }

  function render() {
    if (hdr) {
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(satScene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x020409, 1);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.render(comp.scene, comp.camera);
    } else {
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.render(satScene, camera);
    }
    renderer.render(overlay, camera);
  }

  // --- size ---------------------------------------------------------------
  function resize() {
    const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === cssW && h === cssH && renderer.getPixelRatio() === dpr) return;
    cssW = w; cssH = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    focalDev = (h * dpr / 2) / Math.tan((FOV / 2) * Math.PI / 180);
    stars.setDpr(dpr);
    if (rt) rt.setSize(Math.round(w * dpr), Math.round(h * dpr));
  }
  resize();
  placeCamera(fitDistance(camera.aspect));
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  // --- loop ---------------------------------------------------------------
  let raf = 0, active = false, lost = false, warned = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (lost) return;
    try {
      update(store.get(), now);
      render();
    } catch (err) {
      if (!warned) { console.error('globe: render failed', err); warned = true; }
    }
  }
  function setActive(on) {
    if (on === active) return;
    active = on;
    if (on) { resize(); raf = requestAnimationFrame(frame); } else { cancelAnimationFrame(raf); raf = 0; }
  }

  const onLost = (e) => { e.preventDefault(); lost = true; };
  const onRestored = () => { lost = false; cssW = -1; resize(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // --- picking a place ----------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const ndc = new THREE.Vector2();
  let selfSet = false;
  function pickAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.ray.intersectSphere(sphere, new THREE.Vector3());
    if (!hit) return false;
    hit.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -earth.group.rotation.y);
    const { lat, lon } = sceneToLatLon(hit);
    selfSet = true;
    store.set({ lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4, placeName: null });
    selfSet = false;
    return true;
  }
  const downs = new Map();
  const onDown = (e) => { downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), n: downs.size + 1 }); };
  const onUp = (e) => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    if (!d || d.n > 1 || e.button > 0) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 && performance.now() - d.t < 700) pickAt(e.clientX, e.clientY);
  };
  const onCancel = (e) => downs.delete(e.pointerId);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);

  // Keyboard: arrows turn the globe, + and - zoom, Enter sets the place under the centre.
  const sph = new THREE.Spherical();
  const onKey = (e) => {
    const step = 0.06 * Math.min(1, camera.position.length() - 1);
    let handled = true;
    sph.setFromVector3(camera.position);
    if (e.key === 'ArrowLeft') sph.theta -= step;
    else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = Math.max(0.05, sph.phi - step);
    else if (e.key === 'ArrowDown') sph.phi = Math.min(Math.PI - 0.05, sph.phi + step);
    else if (e.key === '+' || e.key === '=') sph.radius = Math.max(MIN_DIST, 1 + (sph.radius - 1) / 1.25);
    else if (e.key === '-' || e.key === '_') sph.radius = Math.min(MAX_DIST, 1 + (sph.radius - 1) * 1.25);
    else if (e.key === 'Enter') {
      const r = canvas.getBoundingClientRect();
      pickAt(r.left + r.width / 2, r.top + r.height / 2);
      handled = true;
    } else handled = false;
    if (!handled) return;
    e.preventDefault();
    glide.on = false;
    if (e.key !== 'Enter') camera.position.setFromSpherical(sph);
  };
  canvas.addEventListener('keydown', onKey);

  // --- in-view buttons ----------------------------------------------------
  const ui = document.createElement('div');
  ui.className = 'skyg-ui';
  const btnCentre = document.createElement('button');
  btnCentre.type = 'button';
  btnCentre.textContent = 'Re-centre';
  btnCentre.title = 'Turn the globe back to your place';
  btnCentre.addEventListener('click', () => startGlide());
  const btnFrame = document.createElement('button');
  btnFrame.type = 'button';
  btnFrame.textContent = 'Let Earth turn';
  btnFrame.title = 'Hold the orbits still and let the Earth turn beneath them';
  btnFrame.setAttribute('aria-pressed', 'false');
  btnFrame.addEventListener('click', () => {
    // Keep the picture continuous: carry the camera across the change of frame.
    const g = gmst(store.get().timeMs);
    camera.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, earthFixed ? g : -g);
    earthFixed = !earthFixed;
    glide.on = false;
    btnFrame.setAttribute('aria-pressed', String(!earthFixed));
  });
  ui.append(btnFrame, btnCentre);
  root.appendChild(ui);

  function describe(s, n) {
    const where = s.placeName || `${Math.abs(s.lat).toFixed(1)}° ${s.lat >= 0 ? 'N' : 'S'}, ${Math.abs(s.lon).toFixed(1)}° ${s.lon >= 0 ? 'E' : 'W'}`;
    canvas.setAttribute('aria-label',
      `Globe showing ${nf.format(n)} satellites on their orbits, with day and night. Your place: ${where}. `
      + 'Arrow keys turn the globe, plus and minus zoom, Enter sets your place to the centre.');
  }

  const unsub = store.subscribe((s, patch) => {
    if (('lat' in patch || 'lon' in patch) && !selfSet) startGlide();
    if ('lat' in patch || 'lon' in patch || 'placeName' in patch) describe(s, activeCount(fleet, s));
  });
  describe(s0, activeCount(fleet, s0));

  setActive(true);

  function dispose() {
    setActive(false);
    unsub();
    ro.disconnect();
    controls.dispose();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('keydown', onKey);
    clearEarthWarning?.();
    earth.dispose(); sats.dispose(); comp.dispose(); observer.dispose(); stars.dispose();
    debugMarkers.forEach((m) => m.dispose());
    if (rt) rt.dispose();
    renderer.dispose();
    root.remove();
  }

  // Hooks for dev-globe.html (fixed scenes, checks, timing). Not part of the contract.
  const debugMarkers = [];
  const debug = {
    renderer, camera, controls, hdr,
    /** Point the camera at a place (Earth-fixed) from a distance in Earth radii. */
    lookAt(lat, lon, dist = camera.position.length()) {
      glide.on = false;
      latLonToScene(lat, lon, tmpV).applyAxisAngle(THREE.Object3D.DEFAULT_UP, earth.group.rotation.y);
      camera.position.copy(tmpV).multiplyScalar(dist);
      controls.update();
    },
    setEarthFixed(on) { if (on !== earthFixed) btnFrame.click(); },
    /** World position of the observer marker (scene axes). */
    observerWorld: () => new THREE.Vector3(0, 1, 0).applyMatrix4(observer.marker.object.matrixWorld),
    /** Frames rendered so far (three's counter). */
    frames: () => renderer.info.render.frame,
    addMarker(lat, lon, color) {
      const m = createMarker(color, 12);
      // The marker's single vertex sits at +y; turn it onto the place.
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), latLonToScene(lat, lon, new THREE.Vector3()));
      m.object.quaternion.copy(q);
      overlayRoot.add(m.object);
      debugMarkers.push(m);
      m.material.uniforms.uSize.value = 12 * dpr;
    },
    /** Run one update + render with a chosen clock (for deterministic tests). */
    step(nowMs) { update(store.get(), nowMs); render(); },
    /** Scene-frame Sun direction the Earth shader is using. */
    sunScene: () => sunScene.clone(),
    /** Render n frames synchronously, forcing the GPU to finish each one. Returns ms per frame. */
    bench(n = 120) {
      const gl = renderer.getContext();
      const px = new Uint8Array(4);
      const times = [];
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        update(store.get(), t0);
        render();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      return { mean: times.reduce((a, b) => a + b, 0) / n, median: times[n >> 1], p90: times[Math.floor(n * 0.9)] };
    },
  };

  return { resize, setActive, dispose, debug };
}
