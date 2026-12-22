// The scene in the URL hash, so a link reproduces the same sky.
// Pure functions: no DOM, safe to import in node tests.
//
//   #at=51.5072,-0.1276&place=London&t=2026-12-11T16:52Z&d=1&off=leo,ast
//    &mode=eye&sky=rural&mag=starmind:6,ast:3.5
//
// at    latitude,longitude in degrees (4 decimals, about 10 m)
// place place name (omitted for a clicked or typed position)
// t     UTC instant to the second (seconds left out when zero)
// d     deploy stage, 0 (in orbit today) .. 1 (approved) .. 2 (filed)
// off   constellation ids switched off
// mode  eye | all | exposure
// sky   a SKY_QUALITY id, or the faintest visible magnitude as a number
// mag   id:standard magnitude pairs chosen by the reader
// view  all, or look,azimuth,altitude,field-of-view in degrees

import { SKY_QUALITY } from '../core/brightness.js';

const MODES = ['eye', 'all', 'exposure'];
const ID = /^[a-z0-9-]+$/;
const pad = (n) => String(n).padStart(2, '0');
const trim = (x, dp) => String(Number(x.toFixed(dp)));

function isoTime(ms) {
  const d = new Date(Math.round(ms / 1000) * 1000);
  const sec = d.getUTCSeconds() ? `:${pad(d.getUTCSeconds())}` : '';
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${sec}Z`;
}

/** State → hash string (with the leading '#'). */
export function encodeScene(state) {
  const parts = [];
  const put = (k, v) => parts.push(`${k}=${v}`);
  put('at', `${trim(state.lat, 4)},${trim(state.lon, 4)}`);
  if (state.placeName) put('place', encodeURIComponent(state.placeName));
  put('t', isoTime(state.timeMs));
  put('d', trim(state.deploy, 2));
  const off = Object.keys(state.enabled ?? {}).filter((id) => state.enabled[id] === false).sort();
  if (off.length) put('off', off.join(','));
  put('mode', state.skyMode);
  const q = SKY_QUALITY.find((s) => s.darkLimit === state.darkLimit);
  put('sky', q ? q.id : trim(state.darkLimit, 1));
  const mags = Object.keys(state.magOverride ?? {})
    .filter((id) => Number.isFinite(state.magOverride[id])).sort()
    .map((id) => `${id}:${trim(state.magOverride[id], 2)}`);
  if (mags.length) put('mag', mags.join(','));
  const view = state.skyView;
  if (view?.proj === 'all') put('view', 'all');
  else if (view?.proj === 'look' && [view.az, view.alt, view.fov].every(Number.isFinite)) {
    put('view', `look,${trim(view.az, 2)},${trim(view.alt, 2)},${trim(view.fov, 2)}`);
  }
  return `#${parts.join('&')}`;
}

/** A scene's hash without its sky framing, to tell whether two links show the same scene. */
export const withoutView = (hash) => hash.replace(/&view=[^&]*/, '');

/**
 * Hash string → partial state. Anything missing or malformed is left out, so
 * the caller's defaults win for it. Returns null when there is no scene at all.
 */
export function decodeScene(hash) {
  const raw = String(hash ?? '').replace(/^#/, '');
  if (!raw) return null;
  const p = {};
  for (const kv of raw.split('&')) {
    const i = kv.indexOf('=');
    if (i > 0) p[kv.slice(0, i)] = kv.slice(i + 1);
  }
  const out = {};
  if (p.at) {
    const [la, lo] = p.at.split(',').map(Number);
    if (Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180) {
      out.lat = la; out.lon = lo;
      let name = null;
      try { name = p.place ? decodeURIComponent(p.place).slice(0, 80) : null; } catch { name = null; }
      out.placeName = name;
    }
  }
  if (p.t) {
    const ms = Date.parse(p.t);
    if (Number.isFinite(ms)) out.timeMs = ms;
  }
  if (p.d != null) {
    const d = Number(p.d);
    if (Number.isFinite(d)) out.deploy = Math.min(2, Math.max(0, d));
  }
  if (p.off != null) {
    out.enabled = {};
    for (const id of p.off.split(',')) if (ID.test(id)) out.enabled[id] = false;
  }
  if (MODES.includes(p.mode)) out.skyMode = p.mode;
  if (p.sky) {
    const q = SKY_QUALITY.find((s) => s.id === p.sky);
    const n = Number(p.sky);
    if (q) out.darkLimit = q.darkLimit;
    else if (Number.isFinite(n) && n >= 1 && n <= 8) out.darkLimit = n;
  }
  if (p.mag) {
    out.magOverride = {};
    for (const pair of p.mag.split(',')) {
      const [id, v] = pair.split(':');
      const m = Number(v);
      if (ID.test(id ?? '') && Number.isFinite(m) && m > -5 && m < 15) out.magOverride[id] = m;
    }
  }
  if (p.view === 'all') out.skyView = { proj: 'all' };
  else if (p.view) {
    const [proj, ...fields] = p.view.split(',');
    if (proj === 'look' && fields.length === 3 && fields.every((field) => field.trim() !== '')) {
      const [az, alt, fov] = fields.map(Number);
      if (Number.isFinite(az) && alt >= -10 && alt <= 89.5 && fov >= 30 && fov <= 120) {
        out.skyView = { proj, az: ((az % 360) + 360) % 360, alt, fov };
      }
    }
  }
  if (!Object.keys(out).length) return null;
  // A link describes the whole scene: no 'off' means everything on, no 'mag' means no overrides.
  out.enabled ??= {};
  out.magOverride ??= {};
  return out;
}
