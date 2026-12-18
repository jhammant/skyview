// Build once, then send the renderers a copy and keep the original for counts.
//   out at startup: { fleet }
//   in:  { id, state }   (state needs timeMs, lat, lon, deploy, darkLimit, enabled, magOverride)
//   out: { id, result }  or { id, error }
import { CATALOGUE } from '../data/catalogue.js';
import { buildFleet, evaluateSky } from '../core/orbits.js';

const fleet = buildFleet(CATALOGUE);
// Copy on the worker so the page can take ownership without copying 30 MB.
const attrs = fleet.attrs.slice();
self.postMessage({ fleet: { ...fleet, attrs } }, [attrs.buffer]);

self.onmessage = (e) => {
  const { id, state } = e.data ?? {};
  try {
    self.postMessage({ id, result: evaluateSky(fleet, state) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
