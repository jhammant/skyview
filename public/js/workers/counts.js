// Counts worker: builds its own copy of the fleet and answers "what is overhead
// right now?" with core evaluateSky, off the main thread.
//   in:  { id, state }   (state needs timeMs, lat, lon, deploy, darkLimit, enabled, magOverride)
//   out: { id, result }  or { id, error }
import { CATALOGUE } from '../data/catalogue.js';
import { buildFleet, evaluateSky } from '../core/orbits.js';

let fleet = null;

self.onmessage = (e) => {
  const { id, state } = e.data ?? {};
  try {
    fleet ??= buildFleet(CATALOGUE);
    self.postMessage({ id, result: evaluateSky(fleet, state) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
};
