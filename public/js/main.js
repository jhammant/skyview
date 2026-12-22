// Page entry: starts the worker that builds the fleet, restores the scene from the link (or the
// default scene), starts the clock, mounts both views and wires the controls.
import { CATALOGUE, CATALOGUE_AS_OF } from './data/catalogue.js';
import { fleetMetadata } from './core/orbits.js';
import { createStore, startClock } from './core/state.js';
import { decodeScene } from './ui/hash.js';
import { toLocalSolar, nightEvents, nightfall } from './ui/time.js';
import { PLACES } from './ui/places.js';
import { mountLayout } from './ui/layout.js';
import { mountControls } from './ui/controls.js';
import { mountWhen } from './ui/when.js';
import { mountReadout } from './ui/readout.js';
import { mountShare } from './ui/share.js';
import { createCounter } from './ui/counter.js';
import { mountSkies } from './ui/skies.js';
import { SKY_QUALITY, starsAboveHorizon } from './core/brightness.js';
import { fmt } from './ui/format.js';

/**
 * Default scene: London, everything approved, at tonight's nightfall, eye mode, countryside sky.
 * Nightfall is when the sky first gets fully dark. In a London midsummer it never does, so the
 * scene falls back to the middle of the night.
 */
function defaultScene() {
  const london = PLACES.find((p) => p.name === 'London') ?? PLACES[0];
  const night = toLocalSolar(Date.now(), london.lon).date;
  const ev = nightEvents(london.lat, london.lon, night);
  return {
    lat: london.lat, lon: london.lon, placeName: london.name,
    timeMs: nightfall(london.lat, london.lon, night) ?? ev.midnight,
    deploy: 1, skyMode: 'eye', enabled: {}, magOverride: {},
    darkLimit: (SKY_QUALITY.find((q) => q.id === 'rural') ?? SKY_QUALITY[0]).darkLimit,
  };
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fromLink = decodeScene(location.hash);
const store = createStore({
  ...defaultScene(),
  ...(fromLink ?? {}),
  // A shared link opens paused on its exact moment; so does a reader who prefers less motion.
  playing: !reducedMotion && !fromLink,
});

const asOf = document.getElementById('as-of');
asOf.textContent = new Date(`${CATALOGUE_AS_OF}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
asOf.dateTime = CATALOGUE_AS_OF;

const counter = createCounter();
startClock(store);

const ctx = { store, fleet: fleetMetadata(CATALOGUE), counter };
const layout = mountLayout({ store });
mountControls(ctx);
mountWhen(ctx);
mountReadout(ctx);
mountShare(ctx);
mountSkies(ctx, { starsAboveHorizon, fmt });

// ---------- Views ----------

function hasWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function note(container, text) {
  container.replaceChildren();
  const div = document.createElement('div');
  div.className = 'view-note';
  const p = document.createElement('p');
  p.textContent = text;
  div.append(p);
  container.append(div);
}

async function mountView(id, modulePath, factory) {
  const container = document.getElementById(id);
  try {
    const [mod, fleet] = await Promise.all([import(modulePath), counter.fleetReady]);
    const view = mod[factory](container, { store, fleet });
    layout.register(id, view, container);
  } catch (err) {
    console.warn(`Skyview: the ${id} view could not start.`, err);
    note(container, 'This view could not start in this browser. The numbers and controls still work.');
  }
}

if (hasWebGL2()) {
  mountView('globe', './views/globe.js', 'createGlobeView');
  mountView('sky', './views/sky.js', 'createSkyView');
} else {
  const msg = 'This browser has no WebGL2, which Skyview needs to draw the satellites. Try a recent Chrome, Edge, Firefox or Safari, or turn on hardware acceleration. The live numbers below still work.';
  note(document.getElementById('globe'), msg);
  note(document.getElementById('sky'), msg);
}
