// The dock: how many satellites, which constellations, where, sky quality,
// what to draw, and brightness assumptions. Everything is computed from the
// fleet at runtime; nothing about a constellation is hard-coded here.
import { activeCount } from '../core/orbits.js';
import { SKY_QUALITY, apparentMag } from '../core/brightness.js';
import { RE_KM } from '../core/astro.js';
import { PLACES } from './places.js';
import { fmt, rgb, totals, brightnessAssumption } from './format.js';

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter((x) => x != null && x !== false));
  return n;
};
export { el };

export function mountControls({ store, fleet }) {
  const t = totals(fleet);
  mountHowMany(store, fleet, t);
  mountConstellations(store, fleet, t);
  mountWhere(store);
  mountSkyQuality(store);
  mountModes(store);
  mountBrightness(store, fleet);
}

// ---------- How many ----------

function stageWords(d) {
  if (d <= 0) return 'Only the satellites in orbit today.';
  if (d < 1) return `Today's satellites plus ${Math.round(d * 100)}% of the approved ones not yet launched.`;
  if (d === 1) return 'Everything a regulator has approved, as if all of it were launched.';
  if (d < 2) return `Everything approved plus ${Math.round((d - 1) * 100)}% of what has been filed but not approved.`;
  return 'Everything filed with regulators, approved or not.';
}

function mountHowMany(store, fleet) {
  const slider = document.getElementById('deploy');
  const num = document.getElementById('shown-num');
  const words = document.getElementById('stage-words');
  const stopsBox = document.getElementById('stops');
  const STOPS = [[0, 'In orbit today'], [1, 'Everything approved'], [2, 'Everything filed']];
  const stops = STOPS.map(([v, label]) => {
    const b = el('button', { type: 'button', class: 'stop', style: `left:${(v / 2) * 100}%`, onclick: () => store.set({ deploy: v }) },
      el('b'), label);
    stopsBox.append(b);
    return { v, b };
  });
  slider.addEventListener('input', () => {
    let d = Number(slider.value);
    for (const { v } of stops) if (Math.abs(d - v) < 0.035) d = v; // snap to the labelled stops
    store.set({ deploy: d });
  });
  function render(s) {
    if (document.activeElement !== slider || Number(slider.value) !== s.deploy) slider.value = String(s.deploy);
    const n = activeCount(fleet, s);
    num.textContent = fmt(n);
    words.textContent = stageWords(s.deploy);
    slider.setAttribute('aria-valuetext', `${fmt(n)} satellites. ${stageWords(s.deploy)}`);
    for (const { v, b } of stops) {
      b.firstChild.textContent = fmt(activeCount(fleet, { ...s, deploy: v }));
      b.setAttribute('aria-current', String(s.deploy === v));
      b.setAttribute('aria-label', `${b.lastChild.textContent}: ${b.firstChild.textContent} satellites`);
    }
  }
  render(store.get());
  store.subscribe((s, p) => { if ('deploy' in p || 'enabled' in p) render(s); });
}

// ---------- Constellations ----------

function mountConstellations(store, fleet, t) {
  const list = document.getElementById('cons');
  const quick = document.getElementById('cons-quick');
  const ids = fleet.constellations.map((c) => c.id);
  const setAll = (on, keep) => {
    const enabled = {};
    for (const id of ids) if (!(on || keep?.includes(id))) enabled[id] = false;
    store.set({ enabled });
  };
  quick.append(
    el('button', { type: 'button', class: 'btn btn-quiet chip', onclick: () => setAll(true) }, 'All'),
    el('button', { type: 'button', class: 'btn btn-quiet chip', onclick: () => setAll(false) }, 'None'),
  );
  // An "only" button for every operator that runs more than one constellation.
  const byOp = new Map();
  for (const c of fleet.constellations) {
    if (!c.operator || /^various$/i.test(c.operator)) continue;
    byOp.set(c.operator, [...(byOp.get(c.operator) ?? []), c.id]);
  }
  for (const [op, list2] of byOp) {
    if (list2.length > 1) quick.append(el('button', { type: 'button', class: 'btn btn-quiet chip', onclick: () => setAll(false, list2) }, `${op} only`));
  }

  const rows = fleet.constellations.map((c, i) => {
    const tt = t.per[i];
    const colour = rgb(c.color ?? [1, 1, 1]);
    const cbId = `con-${c.id}`;
    const cb = el('input', { type: 'checkbox', id: cbId, class: 'con-toggle',
      onchange: () => store.set({ enabled: { ...store.get().enabled, [c.id]: cb.checked ? undefined : false } }) });
    const count = el('div', { class: 'con-count' });
    const legend = el('div', { class: 'con-legend' });
    const pct = (x) => (tt.filed ? (x / tt.filed) * 100 : 0).toFixed(3);
    const bar = el('div', { class: 'con-bar', style: `--c:${colour}`, 'aria-hidden': 'true' },
      el('i', { class: 'b-orbit', style: `width:${pct(tt.inOrbit)}%` }),
      el('i', { class: 'b-appr', style: `width:${pct(tt.approved - tt.inOrbit)}%` }),
      el('i', { class: 'b-filed', style: `width:${pct(tt.filed - tt.approved)}%` }));
    const sources = (c.sources ?? []).filter((s) => s?.url);
    const details = el('details', {},
      el('summary', {}, 'Status and sources'),
      el('p', {}, c.status || 'No status recorded yet.'),
      c.purpose ? el('p', {}, `Purpose: ${c.purpose}.`) : null,
      sources.length
        ? el('ul', {}, ...sources.map((s) => el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.label || s.url))))
        : el('p', {}, 'Sources are listed on the method page.'));
    const li = el('li', { class: 'con' },
      el('div', { class: 'con-row' },
        cb,
        el('label', { for: cbId, class: 'con-name' },
          el('span', { class: 'swatch', style: `background:${colour}`, 'aria-hidden': 'true' }), c.name,
          el('span', { class: 'con-op' }, c.operator ? ` ${c.operator}` : '')),
        count, bar, legend, details));
    list.append(li);
    const shells = { shells: tt.shells };
    return { c, tt, cb, li, count, legend, shells };
  });

  function render(s) {
    for (const r of rows) {
      const on = s.enabled?.[r.c.id] !== false;
      r.cb.checked = on;
      r.li.classList.toggle('off', !on);
      const shown = activeCount(r.shells, { deploy: s.deploy, enabled: {} });
      r.count.replaceChildren(fmt(on ? shown : 0), el('small', {}, on ? 'shown' : 'hidden'));
      const parts = [`${fmt(r.tt.inOrbit)} in orbit`, `${fmt(r.tt.approved)} approved`];
      if (r.tt.filed > r.tt.approved) parts.push(`${fmt(r.tt.filed)} filed`);
      r.legend.textContent = parts.join(', ');
    }
  }
  render(store.get());
  store.subscribe((s, p) => { if ('deploy' in p || 'enabled' in p) render(s); });
}

// ---------- Where ----------

function mountWhere(store) {
  const box = document.getElementById('places');
  const why = document.getElementById('place-why');
  const lat = document.getElementById('lat');
  const lon = document.getElementById('lon');
  const geo = document.getElementById('geo');
  const geoNote = document.getElementById('geo-note');
  const chips = PLACES.map((p) => {
    const b = el('button', { type: 'button', class: 'btn btn-quiet chip', 'aria-pressed': 'false',
      onclick: () => store.set({ lat: p.lat, lon: p.lon, placeName: p.name }) }, p.name);
    box.append(b);
    return { p, b };
  });
  const commit = () => {
    const la = Number(lat.value), lo = Number(lon.value);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || lat.value === '' || lon.value === '') return render(store.get());
    const wrapped = ((((lo + 180) % 360) + 360) % 360) - 180;
    store.set({ lat: Math.max(-90, Math.min(90, la)), lon: wrapped, placeName: null });
  };
  lat.addEventListener('change', commit);
  lon.addEventListener('change', commit);
  geo.addEventListener('click', () => {
    if (!navigator.geolocation) { geoNote.textContent = 'This browser cannot share its location. Type a latitude and longitude instead.'; return; }
    geoNote.textContent = 'Asking your browser for your location...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Rounded to about a kilometre: plenty for the sky, and kinder if you share the link.
        const r = (x) => Math.round(x * 100) / 100;
        store.set({ lat: r(pos.coords.latitude), lon: r(pos.coords.longitude), placeName: 'Your location' });
        geoNote.textContent = 'Using your location, rounded to about a kilometre. It stays in this page and any link you copy.';
      },
      (err) => {
        geoNote.textContent = err.code === 1
          ? 'Location permission was declined. Pick a place or type a latitude and longitude.'
          : 'Your location could not be found. Pick a place or type a latitude and longitude.';
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  });
  function render(s) {
    if (document.activeElement !== lat) lat.value = String(Math.round(s.lat * 10000) / 10000);
    if (document.activeElement !== lon) lon.value = String(Math.round(s.lon * 10000) / 10000);
    let match = null;
    for (const { p, b } of chips) {
      const on = s.placeName === p.name && Math.abs(s.lat - p.lat) < 1e-3 && Math.abs(s.lon - p.lon) < 1e-3;
      b.setAttribute('aria-pressed', String(on));
      if (on) match = p;
    }
    const ns = `${Math.abs(s.lat).toFixed(2)}° ${s.lat >= 0 ? 'N' : 'S'}, ${Math.abs(s.lon).toFixed(2)}° ${s.lon >= 0 ? 'E' : 'W'}`;
    why.textContent = match ? match.why : `${s.placeName ?? 'A place you chose'}: ${ns}.`;
  }
  render(store.get());
  store.subscribe((s, p) => { if ('lat' in p || 'lon' in p || 'placeName' in p) render(s); });
}

// ---------- Sky quality ----------

function mountSkyQuality(store) {
  const box = document.getElementById('skyq');
  const note = document.getElementById('skyq-note');
  const inputs = SKY_QUALITY.map((q) => {
    const input = el('input', { type: 'radio', name: 'skyq', value: q.id, onchange: () => store.set({ darkLimit: q.darkLimit }) });
    box.append(el('label', {}, input, el('span', {}, q.label)));
    return { q, input };
  });
  function render(s) {
    let hit = false;
    for (const { q, input } of inputs) { input.checked = q.darkLimit === s.darkLimit; hit ||= input.checked; }
    note.textContent = `On a clear moonless night the faintest star you could see overhead is magnitude ${s.darkLimit.toFixed(1)}${hit ? '' : ' (set by the link you opened)'}. Bigger numbers are fainter. Twilight and moonlight hide the faintest of these.`;
  }
  render(store.get());
  store.subscribe((s, p) => { if ('darkLimit' in p) render(s); });
}

// ---------- What to draw ----------

const MODES = [
  ['eye', 'What your eye would see', 'Only satellites in sunlight and bright enough for the unaided eye under this sky, Moon included.'],
  ['all', 'Everything overhead', 'Every satellite above the horizon, faint or bright. Grey ones are in the Earth\u2019s shadow.'],
  ['exposure', 'Long exposure', 'What a camera on a tripod records: 4 magnitudes fainter than the eye, with trails that fade over about 4 simulated minutes. Stars are drawn only to magnitude 6.5, so a real photo would show many more.'],
];

function mountModes(store) {
  const box = document.getElementById('modes');
  const inputs = MODES.map(([id, title, line]) => {
    const input = el('input', { type: 'radio', name: 'skymode', value: id, onchange: () => store.set({ skyMode: id }) });
    box.append(el('label', { class: 'mode' }, input, el('b', {}, title), el('span', {}, line)));
    return input;
  });
  const render = (s) => inputs.forEach((i) => { i.checked = i.value === s.skyMode; });
  render(store.get());
  store.subscribe((s, p) => { if ('skyMode' in p) render(s); });
}

// ---------- Brightness assumptions ----------

function mountBrightness(store, fleet) {
  const box = document.getElementById('bright');
  const adjustable = fleet.constellations
    .map((c) => ({ c, ...brightnessAssumption(c), filed: c.shellIndices.reduce((a, i) => a + fleet.shells[i].count, 0) }))
    .filter((x) => x.assumed);
  if (!adjustable.length) {
    box.closest('section').hidden = true;
    return;
  }
  // The reference for "as faint as today's satellites": the brightness of the constellation with the most in orbit.
  const today = fleet.constellations
    .map((c) => ({ c, n: c.shellIndices.reduce((a, i) => a + fleet.shells[i].inOrbit, 0) }))
    .sort((a, b) => b.n - a.n)[0];
  const todayMag = today?.n > 0 && Number.isFinite(today.c.stdMag?.value) ? today.c.stdMag.value : null;
  const NAKED = 4.0; // standard magnitude that reads as an easy naked-eye object when overhead at ~550 km
  const biggest = adjustable.reduce((a, b) => (b.filed > a.filed ? b : a));

  const items = adjustable.map(({ c, range }) => {
    const base = Number.isFinite(c.stdMag?.value) ? c.stdMag.value : 7;
    let lo = Math.min(range?.[0] ?? base - 3, NAKED, base) - 0.5;
    let hi = Math.max(range?.[1] ?? base + 2, todayMag ?? base, base) + 0.5;
    lo = Math.floor(lo * 2) / 2; hi = Math.ceil(hi * 2) / 2;
    const id = `mag-${c.id}`;
    const slider = el('input', { type: 'range', id, min: String(lo), max: String(hi), step: '0.1' });
    const val = el('span', { class: 'bright-val' });
    const what = el('p', { class: 'bright-what' });
    const reset = el('button', { type: 'button', class: 'btn btn-quiet', onclick: () => {
      const mo = { ...store.get().magOverride }; delete mo[c.id]; store.set({ magOverride: mo });
    } }, `Back to the catalogue value (${base.toFixed(1)})`);
    const anchor = (m, text) => {
      const f = (m - lo) / (hi - lo);
      return el('span', { style: `left:${f * 100}%`, class: f < 0.2 ? 'edge-l' : f > 0.8 ? 'edge-r' : '' }, text);
    };
    const anchors = el('div', { class: 'anchors', 'aria-hidden': 'true' },
      anchor(NAKED, 'naked-eye bright'),
      todayMag != null ? anchor(todayMag, `as faint as today's ${today.c.name}`) : null);
    slider.addEventListener('input', () => store.set({ magOverride: { ...store.get().magOverride, [c.id]: Number(slider.value) } }));
    const shells = c.shellIndices.map((i) => fleet.shells[i]);
    const altKm = shells.map((s) => s.altKm).sort((a, b) => a - b)[Math.floor(shells.length / 2)] ?? 550;
    const det = el('details', { class: 'bright-item', open: c === biggest.c },
      el('summary', {}, el('span', { class: 'swatch', style: `background:${rgb(c.color ?? [1, 1, 1])}`, 'aria-hidden': 'true' }), `${c.name} `, val),
      el('label', { for: id, class: 'visually-hidden' }, `${c.name} standard magnitude`),
      slider, anchors, what,
      c.stdMag?.note ? el('p', { class: 'bright-what' }, `Catalogue note: ${c.stdMag.note}`) : null,
      reset);
    box.append(det);
    return { c, base, slider, val, what, reset, altKm };
  });

  function render(s) {
    for (const it of items) {
      const o = s.magOverride?.[it.c.id];
      const m = Number.isFinite(o) ? o : it.base;
      if (document.activeElement !== it.slider) it.slider.value = String(m);
      it.val.textContent = `standard magnitude ${m.toFixed(1)}${Number.isFinite(o) ? ' (your choice)' : ''}`;
      const overhead = apparentMag(m, it.altKm / RE_KM, Math.PI / 2, 90);
      it.slider.setAttribute('aria-valuetext', `standard magnitude ${m.toFixed(1)}`);
      it.what.textContent = `Directly overhead at ${fmt(it.altKm)} km and half lit, one would shine at magnitude ${overhead.toFixed(1)}. `
        + `The faintest star in this sky is ${s.darkLimit.toFixed(1)}.`;
      it.reset.hidden = !Number.isFinite(o);
    }
  }
  render(store.get());
  store.subscribe((s, p) => { if ('magOverride' in p || 'darkLimit' in p) render(s); });
}
