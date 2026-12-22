import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeScene, decodeScene, withoutView } from '../public/js/ui/hash.js';
import {
  toLocalSolar, fromLocalSolar, nightOf, fromNight, nightEvents, sunInWords, nightGradient, addDays, parseDate, SUNSET_ALT,
} from '../public/js/ui/time.js';
import { totals, brightnessAssumption } from '../public/js/ui/format.js';
import { sunAltitudeDeg } from '../public/js/core/astro.js';
import { buildFleet, evaluateSky } from '../public/js/core/orbits.js';
import { CATALOGUE } from '../public/js/data/catalogue.js';
import { nightNote } from '../public/js/ui/when.js';
import { mountReadout } from '../public/js/ui/readout.js';
import { mountShare } from '../public/js/ui/share.js';
import { createCounter } from '../public/js/ui/counter.js';
import { createStore } from '../public/js/core/state.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b}±${tol}, got ${a}`);
const MIN = 60000;

test('hash: a scene survives encode then decode', () => {
  // Arrange
  const state = {
    lat: -22.9087, lon: -68.1997, placeName: 'Atacama Desert', timeMs: Date.UTC(2026, 11, 11, 23, 41),
    deploy: 1.37, enabled: { leo: false, ast: false, starlink: true }, skyMode: 'exposure', darkLimit: 6.8,
    magOverride: { starmind: 4.5, ast: 3.25 },
  };
  // Act
  const back = decodeScene(encodeScene(state));
  // Assert
  near(back.lat, state.lat, 0.0001); near(back.lon, state.lon, 0.0001);
  assert.equal(back.placeName, 'Atacama Desert');
  assert.equal(back.timeMs, state.timeMs);
  assert.equal(back.deploy, 1.37);
  assert.deepEqual(back.enabled, { ast: false, leo: false });
  assert.equal(back.skyMode, 'exposure');
  assert.equal(back.darkLimit, 6.8);
  assert.deepEqual(back.magOverride, { ast: 3.25, starmind: 4.5 });
});

test('hash: sky projection and camera framing survive a copied link', () => {
  const state = { lat: 51.5, lon: 0, timeMs: 0, deploy: 1, enabled: {}, skyMode: 'eye', darkLimit: 6, magOverride: {},
    skyView: { proj: 'look', az: 271.25, alt: 42.5, fov: 55 } };
  const hash = encodeScene(state);
  assert.match(hash, /&view=look,271.25,42.5,55(?:&|$)/);
  assert.deepEqual(decodeScene(hash).skyView, state.skyView);
  assert.deepEqual(decodeScene(encodeScene({ ...state, skyView: { proj: 'all' } })).skyView, { proj: 'all' });
  assert.equal(decodeScene('#at=0,0&view=look,20,100,50').skyView, undefined);
  assert.equal(decodeScene('#at=0,0&view=look,20,40,1000').skyView, undefined);
  assert.equal(decodeScene('#at=0,0&view=other').skyView, undefined);
  assert.equal(decodeScene('#at=0,0').skyView, undefined);
});

test('hash: an example is still recognised once the sky view has added its bearing', () => {
  for (const s of buildSkies(Date.UTC(2026, 11, 22, 12))) {
    const opened = encodeScene({ ...s.state, skyView: { proj: 'look', az: 180, alt: 25, fov: 90 } });
    assert.notEqual(opened, s.hash);
    assert.equal(withoutView(opened), s.hash);
    assert.equal(withoutView(encodeScene({ ...s.state, skyView: { proj: 'all' } })), s.hash);
    assert.equal(withoutView(s.hash), s.hash);
  }
});

test('hash: look requires exactly three nonempty camera values', () => {
  const invalid = ['look,,,90', 'look, ,25,90', 'look,180,,90', 'look,180,25', 'look,180,25,90,', 'look,180,25,90,1'];
  for (const view of invalid) {
    const scene = decodeScene(`#at=0,0&view=${view}`);
    assert.equal(scene.skyView, undefined, view);
    assert.equal(scene.lat, 0);
  }
  assert.deepEqual(decodeScene('#view=look,0,0,90').skyView, { proj: 'look', az: 0, alt: 0, fov: 90 });
});

test('hash: time keeps its seconds, and drops them when zero', () => {
  const base = { lat: 0, lon: 0, placeName: null, deploy: 1, enabled: {}, skyMode: 'eye', darkLimit: 6, magOverride: {} };
  const withSec = Date.UTC(2026, 11, 11, 16, 52, 37);
  assert.match(encodeScene({ ...base, timeMs: withSec }), /t=2026-12-11T16:52:37Z/);
  assert.match(encodeScene({ ...base, timeMs: Date.UTC(2026, 11, 11, 16, 52) }), /t=2026-12-11T16:52Z&/);
  assert.equal(decodeScene(encodeScene({ ...base, timeMs: withSec })).timeMs, withSec);
});

test('hash: a custom sky, no place name and no toggles round-trip too', () => {
  const state = { lat: 12.3456, lon: 170, placeName: null, timeMs: Date.UTC(2027, 5, 1, 4, 5), deploy: 0,
    enabled: {}, skyMode: 'eye', darkLimit: 5.5, magOverride: {} };
  const back = decodeScene(encodeScene(state));
  assert.equal(back.placeName, null);
  assert.equal(back.darkLimit, 5.5);
  assert.deepEqual(back.enabled, {});
  assert.deepEqual(back.magOverride, {});
  assert.equal(back.deploy, 0);
});

test('hash: place names with spaces, ampersands and accents survive', () => {
  const s = { lat: 69.6, lon: 18.9, placeName: 'Tromsø & co', timeMs: 0, deploy: 1, enabled: {}, skyMode: 'eye', darkLimit: 6, magOverride: {} };
  assert.equal(decodeScene(encodeScene(s)).placeName, 'Tromsø & co');
});

test('hash: empty or junk hashes give no scene, bad fields are dropped', () => {
  assert.equal(decodeScene(''), null);
  assert.equal(decodeScene('#'), null);
  assert.equal(decodeScene('#foo=bar'), null);
  const d = decodeScene('#at=95,0&t=nope&d=7&mode=laser&sky=x&mag=Bad!:3,ok:99,good:5&off=a,<b>');
  assert.equal(d.lat, undefined);
  assert.equal(d.timeMs, undefined);
  assert.equal(d.deploy, 2);
  assert.equal(d.skyMode, undefined);
  assert.equal(d.darkLimit, undefined);
  assert.deepEqual(d.magOverride, { good: 5 });
  assert.deepEqual(d.enabled, { a: false });
});

test('local solar time is UTC plus longitude/15 hours, and converts back', () => {
  const ms = Date.UTC(2026, 11, 11, 20, 0);
  assert.deepEqual(toLocalSolar(ms, 90), { date: '2026-12-12', hours: 2 });
  assert.deepEqual(toLocalSolar(ms, -75), { date: '2026-12-11', hours: 15 });
  assert.equal(fromLocalSolar('2026-12-12', 2, 90), ms);
  assert.equal(fromLocalSolar('2026-12-11', 15, -75), ms);
  near(toLocalSolar(ms, -0.1276).hours, 20 - 0.1276 / 15, 1e-9);
});

test('a night runs noon to noon and belongs to its evening date', () => {
  const lon = 18.9553;
  const ms = fromLocalSolar('2026-12-12', 3, lon); // 03:00 on the 12th is the night of the 11th
  assert.deepEqual(nightOf(ms, lon), { night: '2026-12-11', minutes: 15 * 60 });
  assert.equal(fromNight('2026-12-11', 15 * 60, lon), ms);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.ok(Number.isNaN(parseDate('2026-02-30')));
});

test('London in December: sunset about 16:00 UTC, sunrise about 08:00 UTC', () => {
  const e = nightEvents(51.5072, -0.1276, '2026-12-11');
  assert.equal(e.kind, 'normal');
  near((e.sunset - Date.UTC(2026, 11, 11, 15, 52)) / MIN, 0, 6, 'sunset');
  near((e.sunrise - Date.UTC(2026, 11, 12, 7, 59)) / MIN, 0, 6, 'sunrise');
  near(sunAltitudeDeg(51.5072, -0.1276, e.sunset), SUNSET_ALT, 0.05);
  assert.ok(e.sunset < e.midnight && e.midnight < e.sunrise);
});

test('Tromsø: polar night in December, midnight sun in June', () => {
  const winter = nightEvents(69.6492, 18.9553, '2026-12-21');
  assert.equal(winter.kind, 'polar-night');
  assert.equal(winter.sunset, null);
  assert.equal(winter.sunrise, null);
  const summer = nightEvents(69.6492, 18.9553, '2026-06-21');
  assert.equal(summer.kind, 'midnight-sun');
  assert.equal(summer.sunset, null);
  assert.equal(summer.sunrise, null);
});

test('Tromsø: sunrise is detected on the first night after polar night', () => {
  const before = nightEvents(69.6492, 18.9553, '2026-01-13');
  assert.equal(before.kind, 'polar-night');
  assert.equal(before.sunrise, null);
  const first = nightEvents(69.6492, 18.9553, '2026-01-14');
  assert.equal(first.kind, 'normal');
  assert.equal(first.sunset, null);
  near((first.sunrise - Date.UTC(2026, 0, 15, 10, 29)) / MIN, 0, 6, 'first sunrise');
  assert.match(nightNote(first), /only just rises/);
  const next = nightEvents(69.6492, 18.9553, '2026-01-15');
  assert.ok(next.sunset < next.sunrise);
});

test('a brief rise after noon does not send the before-sunrise jump to the previous night', () => {
  const night = '2026-01-07';
  const { sunset, sunrise } = nightEvents(68.5, 0, night);

  near((sunset - Date.UTC(2026, 0, 7, 12, 11)) / MIN, 0, 1, 'sunset');
  near((sunrise - Date.UTC(2026, 0, 8, 11, 40)) / MIN, 0, 1, 'following sunrise');
  assert.equal(nightOf(sunrise - 60 * MIN, 0).night, night);
});

test('Tromsø: polar-night and midnight-sun boundaries retain their crossings', () => {
  const cases = [
    ['2026-11-26', true, true],
    ['2026-11-27', false, false],
    ['2026-05-17', true, true],
    ['2026-05-18', false, false],
    ['2026-07-24', false, false],
    ['2026-07-25', true, true],
  ];
  for (const [night, sets, rises] of cases) {
    const e = nightEvents(69.6492, 18.9553, night);
    assert.equal(e.sunset != null, sets, `${night} sunset`);
    assert.equal(e.sunrise != null, rises, `${night} sunrise`);
  }
});

test('sun in words follows twilight bands and knows dusk from dawn', () => {
  const e = nightEvents(51.5072, -0.1276, '2026-12-11');
  assert.match(sunInWords(51.5072, -0.1276, e.sunset + 20 * MIN).text, /^Dusk/);
  assert.match(sunInWords(51.5072, -0.1276, e.sunrise - 20 * MIN).text, /^Dawn/);
  assert.equal(sunInWords(51.5072, -0.1276, e.midnight).phase, 'night');
  assert.equal(sunInWords(51.5072, -0.1276, e.sunset - 120 * MIN).phase, 'day');
  assert.match(nightGradient(51.5, 0, '2026-12-11'), /^linear-gradient\(90deg, #/);
});

test('totals and brightness assumptions come from the catalogue', () => {
  const fleet = buildFleet(CATALOGUE);
  const t = totals(fleet);
  assert.equal(t.filed, fleet.count);
  assert.ok(t.inOrbit <= t.approved && t.approved <= t.filed);
  assert.equal(brightnessAssumption({ stdMag: { note: 'Assumed: no data' } }).assumed, true);
  assert.equal(brightnessAssumption({ stdMag: { note: 'Measured' } }).assumed, false);
  assert.deepEqual(brightnessAssumption({ stdMag: { note: '' }, stdMagRange: [7, 4] }).range, [4, 7]);
});

test('the worker transfers the render fleet on startup and keeps a working copy for counts', async (t) => {
  // Arrange: stand in for the worker global, then load the real worker file.
  const replies = [];
  globalThis.self = { postMessage: (m, transfer) => replies.push(structuredClone(m, { transfer })) };
  t.after(() => { delete globalThis.self; });
  await import('../public/js/workers/counts.js');
  const initial = replies.shift();
  const state = {
    timeMs: Date.UTC(2026, 11, 11, 17, 0), lat: 51.5072, lon: -0.1276, deploy: 1, darkLimit: 6,
    enabled: { leo: false }, magOverride: { starmind: 5 },
  };
  // Act
  globalThis.self.onmessage({ data: { id: 7, state } });
  // Assert
  const directFleet = buildFleet(CATALOGUE);
  const direct = evaluateSky(directFleet, state);
  assert.deepEqual(initial.fleet, directFleet);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].id, 7);
  assert.deepEqual(replies[0].result, direct);
  assert.ok(direct.above > 0);
});

test('a worker startup message does not consume a pending count or start a second one', async (t) => {
  const requests = [];
  let worker;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(job) { requests.push(job); }
  };
  t.after(() => { delete globalThis.Worker; });
  const counter = createCounter();
  const first = counter.count({ deploy: 0 });
  const second = counter.count({ deploy: 1 });
  const fleet = buildFleet([]);

  worker.onmessage({ data: { fleet } });

  assert.equal(await counter.fleetReady, fleet);
  assert.equal(requests.length, 1);
  worker.onmessage({ data: { id: requests[0].id, result: 42 } });
  assert.equal(await first, 42);
  assert.equal(requests.length, 2);
  worker.onmessage({ data: { id: requests[1].id, result: 84 } });
  assert.equal(await second, 84);
});

test('if the worker cannot start, the view and pending count use the fallback fleet', async (t) => {
  let worker;
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage() {}
    terminate() {}
  };
  t.after(() => { delete globalThis.Worker; });
  const counter = createCounter();
  const state = createStore({ deploy: 0, playing: false }).get();
  const count = counter.count(state);

  worker.onerror({});

  const fleet = await counter.fleetReady;
  assert.ok(fleet.attrs.length > 0);
  assert.deepEqual(await count, evaluateSky(fleet, state));

  // Each count also lets the page breathe instead of running in one block.
  const oldScheduler = globalThis.scheduler;
  t.after(() => { globalThis.scheduler = oldScheduler; });
  let pauses = 0;
  globalThis.scheduler = { yield: async () => { pauses++; } };
  await counter.count(state);
  assert.ok(pauses > 5, `${pauses} pauses`);
});

// ---- The Moon ----
import { nextMoonPhase, jumpToMoonPhase, moonIcon, moonWords, moonUpLayer } from '../public/js/ui/moon.js';
import { moonInfo } from '../public/js/core/astro.js';

const HOURS = 3600000;

test('next new and full Moon match published dates (Dec 2026, Aug 2026 eclipse)', () => {
  // Published instants (UTC): new Moon 9 Dec 2026 00:52, full Moon 24 Dec 2026 01:28,
  // new Moon 12 Aug 2026 17:37 (the total solar eclipse).
  const newDec = nextMoonPhase(Date.UTC(2026, 11, 1), 0);
  near((newDec - Date.UTC(2026, 11, 9, 0, 52)) / HOURS, 0, 2, 'new Moon Dec');
  const fullDec = nextMoonPhase(Date.UTC(2026, 11, 11), 180);
  near((fullDec - Date.UTC(2026, 11, 24, 1, 28)) / HOURS, 0, 2, 'full Moon Dec');
  const newAug = nextMoonPhase(Date.UTC(2026, 7, 1), 0);
  near((newAug - Date.UTC(2026, 7, 12, 17, 37)) / HOURS, 0, 2, 'new Moon Aug');
  // "Next" means strictly after: starting just past full Moon finds the following one, about a month on.
  const after = nextMoonPhase(fullDec + 2 * HOURS, 180);
  near((after - fullDec) / (24 * HOURS), 29.5, 1.2, 'one lunation later');
});

test('jumping to a Moon phase keeps the time of night and changes the date', () => {
  const lon = -0.1276;
  const start = fromNight('2026-12-11', 7 * 60, lon); // 19:00 local solar time, night of 11 Dec
  const j = jumpToMoonPhase(start, lon, 180);
  assert.equal(nightOf(j.timeMs, lon).minutes, 7 * 60);
  assert.equal(nightOf(j.timeMs, lon).night, '2026-12-23'); // full Moon 01:28 UTC on the 24th is in the night of the 23rd
  assert.ok(moonInfo(51.5, lon, j.timeMs).illuminated > 0.97);
  // From the full-Moon night itself, the next jump goes about a month on.
  const again = jumpToMoonPhase(j.timeMs, lon, 180);
  assert.ok(nightOf(again.timeMs, lon).night > '2027-01-15');
});

test('Moon icon: lit side, crescent and gibbous shapes, mirrored for the south', () => {
  assert.equal(moonIcon(0, true, false).d, '');
  assert.match(moonIcon(1, true, false).d, /A10\.000 10 0 0 1/); // full: the terminator is the far edge
  assert.match(moonIcon(0.5, true, false).d, /A0\.000 10 0 0 0/); // quarter: a straight terminator
  assert.match(moonIcon(0.25, true, false).d, /A5\.000 10 0 0 0/); // crescent bulges towards the lit side
  assert.match(moonIcon(0.75, true, false).d, /A5\.000 10 0 0 1/); // gibbous bulges into the dark side
  assert.equal(moonIcon(0.5, true, false).mirror, false);
  assert.equal(moonIcon(0.5, false, false).mirror, true);
  assert.equal(moonIcon(0.5, true, true).mirror, true);
  assert.equal(moonIcon(0.5, false, true).mirror, false);
});

test('Moon words and the Moon-up layer for the time slider', () => {
  const full = moonInfo(51.5072, -0.1276, Date.UTC(2026, 11, 24, 0, 0));
  assert.match(moonWords(full), /^Full Moon, (9[89]|100)% lit, \d+° above the horizon$/);
  assert.match(moonWords({ ...full, altDeg: -5 }), /below the horizon$/);
  assert.match(moonUpLayer(51.5072, -0.1276, '2026-12-23'), /^linear-gradient\(90deg, /);
});

// ---- Try these skies, and the moonlight sentence ----
import { buildSkies } from '../public/js/ui/skies.js';
import { moonlightWords } from '../public/js/ui/readout.js';
import { limitingMag } from '../public/js/core/brightness.js';

test('"Try these skies" scenes are real, whole-second, round-trip through links and keep their reasons true', () => {
  const now = Date.UTC(2026, 11, 11, 12, 0);
  const skies = buildSkies(now);
  const ids = skies.map((s) => s.id);
  assert.deepEqual(ids, ['equator-dusk', 'midsummer', 'tropic-midnight', 'full-moon', 'today-dark']);
  for (const s of skies) {
    assert.equal(s.state.timeMs % 1000, 0, s.id);
    const back = decodeScene(s.hash);
    assert.equal(back.timeMs, s.state.timeMs, s.id);
    assert.equal(back.deploy, s.state.deploy, s.id);
    assert.equal(back.darkLimit, s.state.darkLimit, s.id);
  }
  const by = Object.fromEntries(skies.map((s) => [s.id, s]));
  // An hour after sunset at the equator: the Sun is about 15° down.
  near(sunAltitudeDeg(by['equator-dusk'].state.lat, by['equator-dusk'].state.lon, by['equator-dusk'].state.timeMs), -15, 2);
  // Midsummer midnight in London never reaches astronomical darkness, and the reason quotes the real depth.
  const m = by.midsummer.state;
  const alt = sunAltitudeDeg(m.lat, m.lon, m.timeMs);
  assert.ok(alt > -18 && alt < -10, String(alt));
  assert.match(by.midsummer.reason, new RegExp(`only ${Math.round(-alt)}° down`));
  assert.equal(new Date(m.timeMs).getUTCMonth(), 5);
  // The full-Moon scene really has a full Moon up.
  const f = by['full-moon'].state;
  const moon = moonInfo(f.lat, f.lon, f.timeMs);
  assert.ok(moon.illuminated > 0.97 && moon.altDeg > 0, JSON.stringify(moon.name));
  // Today's sky: in orbit only, darkest preset.
  assert.equal(by['today-dark'].state.deploy, 0);
});

test('readout waits for its first worker count instead of counting on the main thread', async () => {
  const ids = ['lede', 'fo-above', 'fo-sats', 'fo-stars', 'fo-ratio', 'breakdown', 'sunstate', 'sky-sub', 'note-place', 'note-when'];
  const elements = Object.fromEntries(ids.map((id) => [id, { textContent: '', innerHTML: '' }]));
  const oldDocument = globalThis.document, oldSetInterval = globalThis.setInterval;
  globalThis.document = { getElementById: (id) => elements[id] };
  globalThis.setInterval = () => 0;
  let resolve;
  const result = { above: 12, aboveSunlit: 8, visible: 3, brightestMag: 2.5, limitMag: 6, moon: null };
  const counter = {
    now() { throw new Error('synchronous count'); },
    count() { return new Promise((r) => { resolve = r; }); },
  };
  try {
    mountReadout({ store: createStore({ playing: false }), fleet: buildFleet(CATALOGUE), counter });
    assert.equal(elements['fo-sats'].textContent, '…');
    assert.equal(elements['fo-ratio'].textContent, 'Counting the visible sky…');
    resolve(result);
    await new Promise((r) => setImmediate(r));
    assert.equal(elements['fo-sats'].textContent, '3');
    assert.match(elements['fo-ratio'].textContent, /satellite/);
  } finally {
    globalThis.document = oldDocument;
    globalThis.setInterval = oldSetInterval;
  }
});

test('a count for the place the reader has left is not shown under the new place', async () => {
  const ids = ['lede', 'fo-above', 'fo-sats', 'fo-stars', 'fo-ratio', 'breakdown', 'sunstate', 'sky-sub', 'note-place', 'note-when'];
  const elements = Object.fromEntries(ids.map((id) => [id, { textContent: '', innerHTML: '' }]));
  const oldDocument = globalThis.document, oldSetInterval = globalThis.setInterval;
  globalThis.document = { getElementById: (id) => elements[id] };
  globalThis.setInterval = () => 0;
  const jobs = [];
  const counter = { count: (state) => new Promise((resolve) => { jobs.push({ state, resolve }); }) };
  const result = { above: 12, aboveSunlit: 8, visible: 3, brightestMag: 2.5, limitMag: 6, moon: null };
  const settle = () => new Promise((r) => setImmediate(r));
  try {
    const store = createStore({ playing: false });
    mountReadout({ store, fleet: buildFleet([]), counter });
    store.set({ lat: -33.8688, lon: 151.2093, placeName: 'Sydney' });

    jobs[0].resolve(result);
    await settle();
    assert.equal(elements['note-place'].textContent, 'Sydney');
    assert.equal(elements['fo-sats'].textContent, '…');

    assert.equal(jobs.length, 2);
    assert.equal(jobs[1].state.lat, -33.8688);
    jobs[1].resolve({ ...result, visible: 5 });
    await settle();
    assert.equal(elements['fo-sats'].textContent, '5');
  } finally {
    globalThis.document = oldDocument;
    globalThis.setInterval = oldSetInterval;
  }
});

test('opening a link or example without sky framing keeps the projection the reader chose', (t) => {
  // Arrange: just enough page for the share module.
  const names = ['document', 'location', 'history', 'addEventListener', 'setInterval', 'setTimeout'];
  const old = Object.fromEntries(names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]));
  t.after(() => names.forEach((n) => {
    if (old[n]) Object.defineProperty(globalThis, n, old[n]); else delete globalThis[n];
  }));
  let hashchange;
  const stubs = {
    document: { getElementById: () => ({ addEventListener() {} }) },
    location: { hash: '' },
    history: { replaceState: (a, b, hash) => { stubs.location.hash = hash; } },
    addEventListener: (type, f) => { hashchange = f; },
    setInterval: () => 0, setTimeout: () => 0,
  };
  for (const n of names) Object.defineProperty(globalThis, n, { value: stubs[n], configurable: true, writable: true });
  const store = createStore({ playing: false, skyView: { proj: 'all' } });
  mountShare({ store });
  const open = (hash) => { stubs.location.hash = hash; hashchange(); return store.get().skyView; };

  // Act and assert
  assert.deepEqual(open('#at=-0.1807,-78.4678&place=Quito&t=2026-12-19T00:00Z'), { proj: 'all' });
  assert.equal(store.get().placeName, 'Quito');
  assert.deepEqual(open('#at=0,0&view=look,20,30,50'), { proj: 'look', az: 20, alt: 30, fov: 50 });
  assert.deepEqual(open('#at=10,10'), { proj: 'look', fov: 50 });
});

test('the count sentence names the Moon only when moonlight sets the limit', () => {
  const full = { altDeg: 60, phaseAngleDeg: 0 };
  const sunAltDeg = -40;
  const r = { moon: full, sunAltDeg, limitMag: limitingMag(sunAltDeg, 6, full) };
  assert.match(moonlightWords(r, { darkLimit: 6 }), /^ The Moon is hiding stars fainter than magnitude \d\.\d \(6\.0 without it\)\.$/);
  assert.equal(moonlightWords({ ...r, moon: { altDeg: -5, phaseAngleDeg: 0 }, limitMag: 6 }, { darkLimit: 6 }), '');
  // In a city the sky glow already hides more than a thin crescent's light does.
  const thin = { altDeg: 10, phaseAngleDeg: 150 };
  assert.equal(moonlightWords({ moon: thin, sunAltDeg, limitMag: limitingMag(sunAltDeg, 4, thin) }, { darkLimit: 4 }), '');
});

// ---- the small label over the picture on a phone ----
import { skyWord } from '../public/js/ui/readout.js';
import { sunInWords as sunWords } from '../public/js/ui/time.js';

test('the phone label names how dark it is in one or two words', () => {
  assert.equal(skyWord({ phase: 'day', rising: false }), 'Daytime');
  assert.equal(skyWord({ phase: 'civil', rising: false }), 'Dusk');
  assert.equal(skyWord({ phase: 'nautical', rising: true }), 'Dawn');
  assert.equal(skyWord({ phase: 'astronomical', rising: false }), 'Nearly dark');
  assert.equal(skyWord({ phase: 'night', rising: false }), 'Night');
  // London at local midnight in December is night; at local noon it is day.
  assert.equal(skyWord(sunWords(51.5, 0, Date.UTC(2026, 11, 11, 0, 0))), 'Night');
  assert.equal(skyWord(sunWords(51.5, 0, Date.UTC(2026, 11, 11, 12, 0))), 'Daytime');
});

// ---- nightfall: where the page opens ----
import { nightfall, DARK_ALT } from '../public/js/ui/time.js';

test('nightfall is the moment the Sun reaches 18° below the horizon', () => {
  // Arrange: London on 11 December 2026; astronomical twilight ends about 17:55 UTC.
  const lat = 51.5072, lon = -0.1276;
  // Act
  const t = nightfall(lat, lon, '2026-12-11');
  // Assert
  near((t - Date.UTC(2026, 11, 11, 17, 55)) / MIN, 0, 8, 'nightfall');
  near(sunAltitudeDeg(lat, lon, t), DARK_ALT, 0.05);
  assert.equal(sunInWords(lat, lon, t + 5 * MIN).phase, 'night');
  const e = nightEvents(lat, lon, '2026-12-11');
  assert.ok(e.sunset < t && t < e.midnight);
});

test('nightfall is null where the sky never gets fully dark', () => {
  // London at midsummer: the Sun only gets about 15° down.
  assert.equal(nightfall(51.5072, -0.1276, '2026-06-21'), null);
  // Tromsø in midsummer: the Sun never sets.
  assert.equal(nightfall(69.65, 18.96, '2026-06-21'), null);
  // The equator has a nightfall every night, a little over an hour after sunset.
  const q = nightfall(-0.18, -78.47, '2026-06-21');
  const qs = nightEvents(-0.18, -78.47, '2026-06-21').sunset;
  assert.ok(q - qs > 60 * MIN && q - qs < 85 * MIN, `gap ${(q - qs) / MIN} min`);
});
