import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeScene, decodeScene } from '../public/js/ui/hash.js';
import {
  toLocalSolar, fromLocalSolar, nightOf, fromNight, nightEvents, sunInWords, nightGradient, addDays, parseDate, SUNSET_ALT,
} from '../public/js/ui/time.js';
import { totals, brightnessAssumption } from '../public/js/ui/format.js';
import { sunAltitudeDeg } from '../public/js/core/astro.js';
import { buildFleet, evaluateSky } from '../public/js/core/orbits.js';
import { CATALOGUE } from '../public/js/data/catalogue.js';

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

test('the counts worker gives the same numbers as evaluateSky for a fixed scene', async () => {
  // Arrange: stand in for the worker global, then load the real worker file.
  const replies = [];
  globalThis.self = { postMessage: (m) => replies.push(m) };
  await import('../public/js/workers/counts.js');
  const state = {
    timeMs: Date.UTC(2026, 11, 11, 17, 0), lat: 51.5072, lon: -0.1276, deploy: 1, darkLimit: 6,
    enabled: { leo: false }, magOverride: { starmind: 5 },
  };
  // Act
  globalThis.self.onmessage({ data: { id: 7, state } });
  // Assert
  const direct = evaluateSky(buildFleet(CATALOGUE), state);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].id, 7);
  assert.deepEqual(replies[0].result, direct);
  assert.ok(direct.above > 0);
  delete globalThis.self;
});
