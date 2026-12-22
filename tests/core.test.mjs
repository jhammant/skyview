import test from 'node:test';
import assert from 'node:assert/strict';
import { sunEci, sunAltitudeDeg, gmst, DEG, subSolarPoint, precessionAngle } from '../public/js/core/astro.js';
import { orbitRates, buildFleet, buildFleetAsync, fleetMetadata, shellAngles, satEci, sunlit, evaluateSky, evaluateSkyAsync, activeCount, MAX_SHELLS } from '../public/js/core/orbits.js';
import { apparentMag, limitingMag, phaseFactor, airmass } from '../public/js/core/brightness.js';
import { CATALOGUE } from '../public/js/data/catalogue.js';
import { createStore, DEFAULT_STATE } from '../public/js/core/state.js';
import { GLSL_ORBIT } from '../public/js/core/orbits.js';
import { GLSL_ORBIT_PREV } from '../public/js/views/sky/glsl.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b}±${tol}, got ${a}`);

test('orbital period at 550 km is about 95.6 minutes', () => {
  near(orbitRates(550, 53).periodMin, 95.6, 0.3);
});

test('a 97.6° orbit at 560 km precesses with the Sun (≈0.9856°/day)', () => {
  const perDay = orbitRates(560, 97.6).raanDot * 86400 / DEG;
  near(perDay, 0.9856, 0.03);
});

test('Sun declination: +23.4° at the June solstice, about 0 at the March equinox', () => {
  near(Math.asin(sunEci(Date.UTC(2026, 5, 21, 8))[2]) / DEG, 23.44, 0.05);
  near(Math.asin(sunEci(Date.UTC(2026, 2, 20, 14, 46))[2]) / DEG, 0, 0.1);
});

test('Sun is near due south and ~62° up at London local noon on the June solstice', () => {
  near(sunAltitudeDeg(51.5072, -0.1276, Date.UTC(2026, 5, 21, 12, 2)), 61.9, 0.5);
  near(subSolarPoint(Date.UTC(2026, 5, 21, 12, 2)).lon, 0, 1.5);
});

test('GMST at J2000 epoch is 280.46°', () => {
  near(gmst(Date.UTC(2000, 0, 1, 12)) / DEG, 280.46, 0.01);
});

test('star precession follows the selected date from J2000', () => {
  assert.equal(precessionAngle(Date.UTC(2000, 0, 1, 12)), 0);
  const from2026 = precessionAngle(Date.UTC(2026, 0, 1));
  const from2126 = precessionAngle(Date.UTC(2126, 0, 1));
  near((from2126 - from2026) / DEG, 100 * 50.29 / 3600, 0.001);
});

test('fleet has one record per satellite, within shader limits', () => {
  const fleet = buildFleet(CATALOGUE);
  const total = CATALOGUE.flatMap((c) => c.shells).reduce((a, s) => a + s.count, 0);
  assert.equal(fleet.count, total);
  assert.equal(fleet.attrs.length, total * 4);
  assert.ok(fleet.shells.length <= MAX_SHELLS);
});

test('long-exposure orbits can fetch all three shell arrays from a texture', () => {
  assert.match(GLSL_ORBIT, /#ifdef SKY_SHELL_TEXTURE/);
  assert.match(GLSL_ORBIT, /uniform sampler2D uShells/);
  assert.match(GLSL_ORBIT_PREV, /texelFetch\(uShells, ivec2\(i, 2\), 0\)/);
});

test('counting on the page pauses between steps and gives the same numbers as counting in one go', async () => {
  const shell = { altKm: 550, incDeg: 53, count: 50000, approved: 45000, inOrbit: 30000 };
  const fleet = buildFleet([{ id: 'x', stdMag: { value: 5 }, shells: [shell, shell, shell, shell] }]);
  const state = { ...DEFAULT_STATE, timeMs: Date.UTC(2026, 11, 11, 17) };
  let pauses = 0;

  const stepped = await evaluateSkyAsync(fleet, state, {}, () => { pauses++; });

  assert.equal(pauses, 3); // 200,000 satellites, across small shells
  assert.deepEqual(stepped, evaluateSky(fleet, state));
  assert.ok(stepped.above > 0);
});

test('a new place drops the old bearing from the store, whether or not the sky view has loaded', () => {
  const look = { proj: 'look', az: 180, alt: 25, fov: 40 };
  const sydney = { lat: -33.8688, lon: 151.2093, placeName: 'Sydney' };
  const store = createStore({ skyView: look });

  store.set({ timeMs: 0 });
  assert.deepEqual(store.get().skyView, look, 'a new time keeps the bearing');

  let seen;
  store.subscribe((s, patch) => { seen = patch; });
  store.set(sydney);
  assert.deepEqual(store.get().skyView, { proj: 'look', fov: 40 }, 'the zoom stays');
  assert.deepEqual(seen.skyView, { proj: 'look', fov: 40 }, 'views hear about it');

  store.set({ skyView: { proj: 'all' } });
  store.set({ lat: 0 });
  assert.deepEqual(store.get().skyView, { proj: 'all' }, 'the projection stays');

  store.set({ ...sydney, skyView: look });
  assert.deepEqual(store.get().skyView, look, 'a link that carries its own framing wins');
});

test('controls can compute deployment totals without allocating satellite attributes', () => {
  const metadata = fleetMetadata(CATALOGUE);
  const approved = activeCount(metadata, { deploy: 1 });

  assert.equal(metadata.attrs, undefined);
  assert.equal(approved, CATALOGUE.flatMap((c) => c.shells).reduce((n, s) => n + (s.approved ?? 0), 0));
});

test('fallback construction yields every 8192 satellites even across small shells', async () => {
  const shell = { altKm: 550, incDeg: 53, count: 5000, approved: 4500, inOrbit: 3000 };
  const catalogue = [{ id: 'x', shells: [shell, shell, shell, shell] }];
  const sync = buildFleet(catalogue);
  let yields = 0;

  const asyncFleet = await buildFleetAsync(catalogue, () => { yields++; });

  assert.equal(yields, 2);
  assert.deepEqual(asyncFleet, sync);
});

test('deployment stages add up: today, approved, filed', () => {
  const fleet = buildFleet(CATALOGUE);
  const sum = (k) => fleet.shells.reduce((a, s) => a + s[k], 0);
  let today = 0, approved = 0;
  for (let i = 0; i < fleet.count; i++) {
    const d = fleet.attrs[i * 4 + 3];
    if (d === 0) today++;
    if (d <= 1) approved++;
  }
  near(today, sum('inOrbit'), sum('inOrbit') * 0.03 + 30, 'in orbit');
  near(approved, sum('approved'), sum('approved') * 0.01 + 30, 'approved');
  assert.equal(activeCount(fleet, { deploy: 0, enabled: {} }), sum('inOrbit'));
  assert.equal(activeCount(fleet, { deploy: 1, enabled: {} }), sum('approved'));
  assert.equal(activeCount(fleet, { deploy: 2, enabled: {} }), sum('count'));
});

test('satellites sit at their shell radius and never exceed the inclination latitude', () => {
  const fleet = buildFleet(CATALOGUE);
  const t = Date.UTC(2027, 2, 3, 4, 5);
  const angles = fleet.shells.map((s) => shellAngles(s, t));
  for (let i = 0; i < fleet.count; i += 997) {
    const s = fleet.shells[fleet.attrs[i * 4 + 2]];
    const r = satEci(fleet, i, angles);
    near(Math.hypot(...r), s.radius, 1e-6);
    const maxLat = Math.min(s.incDeg, 180 - s.incDeg);
    assert.ok(Math.abs(Math.asin(r[2] / s.radius)) / DEG <= maxLat + 1e-6);
  }
});

test('sun-synchronous dawn-dusk satellites stay in sunlight near the equinox', () => {
  const fleet = buildFleet([{ id: 'x', name: 'x', color: [1, 1, 1], stdMag: { value: 6 },
    shells: [{ altKm: 725, incDeg: 97.2, count: 2000, approved: 2000, inOrbit: 2000, ltanH: 6, ltanSpreadH: 1 }] }]);
  for (const t of [Date.UTC(2026, 2, 20), Date.UTC(2026, 8, 23, 7), Date.UTC(2031, 2, 21, 13)]) {
    const angles = fleet.shells.map((s) => shellAngles(s, t));
    const sun = sunEci(t);
    let lit = 0;
    for (let i = 0; i < fleet.count; i++) lit += sunlit(satEci(fleet, i, angles), sun);
    assert.ok(lit / fleet.count > 0.97, `lit fraction ${lit / fleet.count}`);
  }
});

test('shadow: a point behind the Earth is dark, one beside it is lit', () => {
  assert.equal(sunlit([-1.1, 0, 0], [1, 0, 0]), 0);
  assert.equal(sunlit([-1.1, 1.01, 0], [1, 0, 0]), 1);
  assert.equal(sunlit([1.1, 0, 0], [1, 0, 0]), 1);
});

test('brightness: farther is fainter, fuller phase is brighter, horizon is dimmer', () => {
  near(apparentMag(5, 1000 / 6378.137, Math.PI / 2, 90), 5, 1e-3);
  near(apparentMag(5, 2000 / 6378.137, Math.PI / 2, 90) - 5, 1.505, 0.01);
  assert.ok(apparentMag(5, 0.1, 0.3, 90) < apparentMag(5, 0.1, 2.5, 90));
  assert.ok(apparentMag(5, 0.1, 1, 5) > apparentMag(5, 0.1, 1, 60));
  near(phaseFactor(Math.PI / 2), 1, 1e-12);
  near(airmass(90), 1, 0.001);
});

test('naked-eye limit: daylight hides everything, deep night reaches the site limit', () => {
  assert.ok(limitingMag(20, 6.5) < -3);
  near(limitingMag(-6, 6.5), 2.5, 1e-9);
  assert.equal(limitingMag(-30, 6.5), 6.5);
  assert.equal(limitingMag(-30, 4), 4);
  for (let a = 0; a > -20; a -= 0.5) assert.ok(limitingMag(a - 0.5, 9) >= limitingMag(a, 9));
});

test('London: low satellites are all in shadow at midwinter midnight, many are lit at midsummer midnight', () => {
  const fleet = buildFleet(CATALOGUE);
  const base = { ...DEFAULT_STATE, lat: 51.5072, lon: -0.1276, deploy: 1, enabled: { starmind: false, guowang: false } };
  // 5° minimum elevation: OneWeb at 1,200 km is genuinely sunlit a couple of degrees above the northern horizon.
  const winter = evaluateSky(fleet, { ...base, timeMs: Date.UTC(2026, 11, 21, 0, 0) }, { minAltDeg: 5 });
  const summer = evaluateSky(fleet, { ...base, timeMs: Date.UTC(2026, 5, 21, 0, 0) }, { minAltDeg: 5 });
  assert.ok(winter.above > 100, `above horizon ${winter.above}`);
  assert.equal(winter.aboveSunlit, 0);
  assert.ok(summer.aboveSunlit > summer.above * 0.3, `summer lit ${summer.aboveSunlit}/${summer.above}`);
  assert.ok(summer.visible <= summer.aboveSunlit);
});

test('share of a 550 km, 53° shell above a mid-latitude horizon is a few percent', () => {
  const fleet = buildFleet([{ id: 'x', name: 'x', color: [1, 1, 1], stdMag: { value: 7 },
    shells: [{ altKm: 550, incDeg: 53, count: 40000, approved: 40000, inOrbit: 40000 }] }]);
  const r = evaluateSky(fleet, { ...DEFAULT_STATE, lat: 40, lon: 0, deploy: 0, timeMs: Date.UTC(2026, 3, 1, 22) });
  const share = r.above / r.active;
  assert.ok(share > 0.03 && share < 0.09, `share ${share}`);
});

test('star counts: about 2,400 above the horizon at magnitude 6, none in daylight', async () => {
  const { starsAboveHorizon } = await import('../public/js/core/brightness.js');
  assert.equal(starsAboveHorizon(6), 2400);
  assert.equal(starsAboveHorizon(-3), 0);
  assert.ok(starsAboveHorizon(4) > 200 && starsAboveHorizon(4) < 300);
});

test('Moon: new at the 12 Aug 2026 total solar eclipse, full at the 3 Mar 2026 lunar eclipse', async () => {
  const { moonInfo, moonEci } = await import('../public/js/core/astro.js');
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sep = (ms) => { const m = moonEci(ms); const r = Math.hypot(...m); return Math.acos(dot(m.map((x) => x / r), sunEci(ms))) / DEG; };
  near(sep(Date.UTC(2026, 7, 12, 17, 46)), 0, 1.0, 'solar eclipse separation');
  near(sep(Date.UTC(2026, 2, 3, 11, 34)), 180, 1.0, 'lunar eclipse separation');
  near(Math.hypot(...moonEci(Date.UTC(2026, 5, 1))), 60.3, 4, 'distance in Earth radii');
  const full = moonInfo(0, 0, Date.UTC(2026, 2, 3, 11, 34));
  assert.equal(full.name, 'Full Moon');
  assert.ok(full.illuminated > 0.99);
  const neu = moonInfo(40, -4, Date.UTC(2026, 7, 12, 17, 46));
  assert.equal(neu.name, 'New Moon');
  assert.ok(neu.illuminated < 0.01);
  near(full.angularDiameterDeg, 0.52, 0.05);
});

test('Moon: a week after new it is a waxing half Moon, high in the evening sky', async () => {
  const { moonInfo } = await import('../public/js/core/astro.js');
  const m = moonInfo(51.5, 0, Date.UTC(2026, 7, 20, 3)); // first quarter 20 Aug 2026 02:46 UTC
  assert.equal(m.name, 'First quarter');
  assert.ok(m.waxing);
  near(m.illuminated, 0.5, 0.03);
  // a first-quarter Moon is due south around sunset: 90° east of the Sun
  near(m.elongationDeg, 90, 3);
});

test('moonlight: a full Moon costs a dark site about two magnitudes, a city much less', async () => {
  const { moonSkyNl } = await import('../public/js/core/brightness.js');
  const full = { altDeg: 30, phaseAngleDeg: 0 };
  const dark = limitingMag(-40, 6.8, full);
  assert.ok(dark > 4.0 && dark < 5.0, `dark site under a full Moon: ${dark}`);
  const city = limitingMag(-40, 4.0, full);
  assert.ok(4.0 - city < 0.7 && 4.0 - city < 6.8 - dark, `city under a full Moon: ${city}`);
  assert.equal(limitingMag(-40, 6.8, { altDeg: -5, phaseAngleDeg: 0 }), 6.8); // Moon below the horizon
  assert.equal(limitingMag(-40, 6.8, null), 6.8);
  assert.ok(limitingMag(-40, 6.8, { altDeg: 30, phaseAngleDeg: 135 }) > 6.3, 'a thin crescent barely matters');
  assert.ok(moonSkyNl(0, 60) > moonSkyNl(90, 60) * 5, 'full is far brighter than half');
  // twilight still wins when it is the brighter of the two
  near(limitingMag(-6, 6.8, full), 2.5, 1e-9);
});
