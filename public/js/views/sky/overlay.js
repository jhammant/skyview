// Everything drawn over the WebGL canvas: the projection switch, compass labels,
// the small readout, and pointer/keyboard handling for looking around.

import { projectEnu } from './glsl.js';

const CSS = `
.skv{position:absolute;inset:0;overflow:hidden;background:#05070c;touch-action:none;user-select:none;-webkit-user-select:none}
.skv canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.skv canvas.skv-gl{cursor:grab;outline:none}
.skv canvas.skv-gl.skv-drag{cursor:grabbing}
.skv-labels{pointer-events:none}
.skv-proj{position:absolute;top:10px;right:10px;display:flex;border:1px solid rgba(200,215,240,.28);border-radius:7px;overflow:hidden;background:rgba(6,9,16,.72);font:12px/1 system-ui,sans-serif}
.skv-proj button{all:unset;cursor:pointer;padding:7px 10px;color:#b9c4d8}
.skv-proj button[aria-pressed=true]{background:rgba(150,180,230,.24);color:#fff}
.skv-proj button:focus-visible{outline:2px solid #8fb4ff;outline-offset:-2px}
.skv-read{position:absolute;left:10px;bottom:10px;max-width:calc(100% - 20px);padding:7px 9px;border-radius:7px;background:rgba(6,9,16,.72);color:#dfe6f3;font:12px/1.45 system-ui,sans-serif;pointer-events:none}
.skv-read b{font-weight:600}
.skv-read .skv-note{color:#8e9ab0;font-size:11px}
`;

let cssAdded = false;
function addCss() {
  if (cssAdded) return;
  cssAdded = true;
  const el = document.createElement('style');
  el.textContent = CSS;
  document.head.appendChild(el);
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COMPASS16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compassWord = (azDeg) => COMPASS16[Math.round((((azDeg % 360) + 360) % 360) / 22.5) % 16];

/**
 * @param root      element that holds the view (position: absolute, fills the container)
 * @param view      shared view record (proj, az, alt, fov, width, height, camR/U/F, scale)
 * @param onChange  called after the reader changes the view (pan, zoom, projection)
 */
export function createOverlay(root, glCanvas, view, onChange) {
  addCss();
  const labels = document.createElement('canvas');
  labels.className = 'skv-labels';
  root.appendChild(labels);
  const ctx2d = labels.getContext('2d');

  const proj = document.createElement('div');
  proj.className = 'skv-proj';
  proj.setAttribute('role', 'group');
  proj.setAttribute('aria-label', 'Projection');
  const btnLook = document.createElement('button');
  btnLook.textContent = 'Look around';
  btnLook.title = 'Drag to look around, scroll or pinch to zoom';
  const btnAll = document.createElement('button');
  btnAll.textContent = 'Whole sky';
  btnAll.title = 'The whole sky in one disc: overhead in the centre, the horizon at the edge';
  proj.append(btnLook, btnAll);
  root.appendChild(proj);

  const read = document.createElement('div');
  read.className = 'skv-read';
  read.setAttribute('aria-live', 'polite');
  root.appendChild(read);

  function syncButtons() {
    btnLook.setAttribute('aria-pressed', String(view.proj === 0));
    btnAll.setAttribute('aria-pressed', String(view.proj === 1));
  }
  btnLook.addEventListener('click', () => { view.proj = 0; syncButtons(); onChange(); });
  btnAll.addEventListener('click', () => { view.proj = 1; syncButtons(); onChange(); });
  syncButtons();

  // ---- looking around: drag to pan, wheel or pinch to zoom, arrows and +/- on the keyboard
  const pointers = new Map();
  let pinch0 = 0, fov0 = 0;
  const degPerPx = () => view.fov / Math.max(view.width, view.height);
  const clampView = () => {
    view.alt = Math.max(-10, Math.min(89.5, view.alt));
    view.fov = Math.max(30, Math.min(120, view.fov));
    view.az = ((view.az % 360) + 360) % 360;
  };
  glCanvas.tabIndex = 0;
  glCanvas.setAttribute('aria-label', 'Sky view. Arrow keys look around, plus and minus zoom.');
  glCanvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { glCanvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    glCanvas.classList.add('skv-drag');
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = view.fov;
    }
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (!pointers.size) glCanvas.classList.remove('skv-drag');
  };
  glCanvas.addEventListener('pointerup', end);
  glCanvas.addEventListener('pointercancel', end);
  glCanvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (view.proj !== 0) return;
    if (pointers.size === 2 && pinch0 > 0) {
      const [a, b] = [...pointers.values()];
      view.fov = fov0 * pinch0 / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    } else if (pointers.size === 1) {
      // grab the sky: dragging right turns the view to the left
      const k = degPerPx();
      view.az -= dx * k;
      view.alt += dy * k;
    }
    clampView(); onChange();
  });
  glCanvas.addEventListener('wheel', (e) => {
    if (view.proj !== 0) return;
    e.preventDefault();
    view.fov *= Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0015));
    clampView(); onChange();
  }, { passive: false });
  glCanvas.addEventListener('keydown', (e) => {
    if (view.proj !== 0) return;
    const step = view.fov / 12;
    const k = { ArrowLeft: [-step, 0, 1], ArrowRight: [step, 0, 1], ArrowUp: [0, step, 1], ArrowDown: [0, -step, 1],
      '+': [0, 0, 0.85], '=': [0, 0, 0.85], '-': [0, 0, 1 / 0.85] }[e.key];
    if (!k) return;
    e.preventDefault();
    view.az += k[0]; view.alt += k[1]; view.fov *= k[2];
    clampView(); onChange();
  });

  // ---- labels
  const pt = { x: 0, y: 0 };
  const DEG = Math.PI / 180;
  function drawLabels() {
    const dpr = view.dpr;
    const W = Math.round(view.width * dpr), H = Math.round(view.height * dpr);
    if (labels.width !== W || labels.height !== H) { labels.width = W; labels.height = H; }
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, view.width, view.height);
    ctx2d.font = '600 12px system-ui, sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    if (view.proj === 0) {
      // ticks every 10 degrees of azimuth just under the horizon, compass points under those
      ctx2d.strokeStyle = 'rgba(190,205,230,0.45)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let a = 0; a < 360; a += 10) {
        if (!projectEnu(view, Math.sin(a * DEG), Math.cos(a * DEG), 0, pt)) continue;
        if (pt.x < -20 || pt.x > view.width + 20) continue;
        const len = a % 45 === 0 ? 7 : 4;
        ctx2d.moveTo(pt.x, pt.y + 1); ctx2d.lineTo(pt.x, pt.y + 1 + len);
      }
      ctx2d.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * 45;
        if (!projectEnu(view, Math.sin(a * DEG), Math.cos(a * DEG), 0, pt)) continue;
        if (pt.x < -20 || pt.x > view.width + 20) continue;
        ctx2d.fillStyle = i % 2 ? 'rgba(190,205,230,0.6)' : 'rgba(225,232,245,0.95)';
        ctx2d.fillText(COMPASS[i], pt.x, Math.min(view.height - 6, pt.y + 18));
      }
    } else {
      // N, E, S, W just outside the rim; 30 and 60 degree rings labelled on the north side
      const R = view.discR;
      const cx = view.width / 2, cy = view.height / 2;
      ctx2d.fillStyle = 'rgba(225,232,245,0.95)';
      const off = R + 11;
      ctx2d.fillText('N', cx, cy - off);
      ctx2d.fillText('S', cx, cy + off);
      ctx2d.fillText('E', cx - off, cy);
      ctx2d.fillText('W', cx + off, cy);
      ctx2d.font = '11px system-ui, sans-serif';
      ctx2d.fillStyle = 'rgba(170,185,210,0.55)';
      ctx2d.fillText('60°', cx + 9, cy - R / 3 + 8);
      ctx2d.fillText('30°', cx + 9, cy - 2 * R / 3 + 8);
    }
  }

  let lastRead = '';
  function setReadout(html) {
    if (html === lastRead) return;
    lastRead = html;
    read.innerHTML = html;
  }

  return {
    drawLabels,
    setReadout,
    syncButtons,
    dispose() { labels.remove(); proj.remove(); read.remove(); },
  };
}
