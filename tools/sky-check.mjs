// Prints what evaluateSky counts for the ground-view test scenes, to compare
// with the GPU census the dev page logs (public/dev-sky.html?census=1).
//   node tools/sky-check.mjs                      all scenes
//   node tools/sky-check.mjs <lat> <lon> <ISO time> [deploy=1] [dark=6.0]
import { CATALOGUE } from '../public/js/data/catalogue.js';
import { buildFleet, evaluateSky, activeCount } from '../public/js/core/orbits.js';
import { starsAboveHorizon, limitingMag } from '../public/js/core/brightness.js';

export const SCENES = [
  { name: 'London midwinter midnight', lat: 51.5072, lon: -0.1276, t: '2026-12-21T00:00:00Z', dark: 6.0 },
  { name: 'London midsummer midnight', lat: 51.5072, lon: -0.1276, t: '2026-06-21T00:00:00Z', dark: 6.0 },
  { name: 'Quito 90 min after sunset', lat: 0, lon: -78.5, t: '2026-12-21T00:42:00Z', dark: 6.0 },
  { name: 'Quito local midnight', lat: 0, lon: -78.5, t: '2026-12-21T05:14:00Z', dark: 6.0 },
  { name: 'Tromso midwinter noon', lat: 69.6, lon: 19, t: '2026-12-21T10:45:00Z', dark: 6.8 },
  { name: 'Atacama local midnight', lat: -24.6, lon: -70.4, t: '2026-12-21T04:42:00Z', dark: 6.8 },
  { name: 'London full Moon', lat: 51.5072, lon: -0.1276, t: '2026-12-24T00:00:00Z', dark: 6.8 },
  { name: 'London crescent at dusk', lat: 51.5072, lon: -0.1276, t: '2026-12-12T16:45:00Z', dark: 6.0 },
  { name: 'London first quarter', lat: 51.5072, lon: -0.1276, t: '2026-08-20T20:30:00Z', dark: 6.0 },
  { name: 'Sydney first quarter', lat: -33.87, lon: 151.21, t: '2026-08-20T09:00:00Z', dark: 6.0 },
];

const fleet = buildFleet(CATALOGUE);
const args = process.argv.slice(2);
const scenes = args.length >= 3
  ? [{ name: 'custom', lat: +args[0], lon: +args[1], t: args[2], deploy: args[3] != null ? +args[3] : 1, dark: args[4] != null ? +args[4] : 6.0 }]
  : SCENES.flatMap((s) => [0, 1, 2].map((deploy) => ({ ...s, deploy })));

for (const sc of scenes) {
  const state = { timeMs: Date.parse(sc.t), lat: sc.lat, lon: sc.lon, deploy: sc.deploy, darkLimit: sc.dark, enabled: {}, magOverride: {} };
  const t0 = performance.now();
  const r = evaluateSky(fleet, state);
  const ms = performance.now() - t0;
  console.log(`${sc.name.padEnd(28)} deploy=${sc.deploy} sunAlt=${r.sunAltDeg.toFixed(1).padStart(6)} limit=${r.limitMag.toFixed(2)}`
    + ` active=${String(activeCount(fleet, state)).padStart(7)} above=${String(r.above).padStart(6)} sunlit=${String(r.aboveSunlit).padStart(6)}`
    + ` visible=${String(r.visible).padStart(5)} brightest=${r.brightestMag === 99 ? '-' : r.brightestMag.toFixed(1)}`
    + ` stars~${starsAboveHorizon(r.limitMag)} (${ms.toFixed(0)} ms)`);
  const m = r.moon;
  const moonless = limitingMag(r.sunAltDeg, sc.dark);
  console.log(`${''.padEnd(28)} Moon ${m.name.toLowerCase()}, ${(m.illuminated * 100).toFixed(0)}% lit, alt ${m.altDeg.toFixed(1)}° az ${m.azDeg.toFixed(1)}°`
    + ` | limit ${r.limitMag.toFixed(2)} with moonlight, ${moonless.toFixed(2)} without${r.limitMag < moonless - 0.05 ? ' (moonlight sets the limit)' : ''}`);
}
