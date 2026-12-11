// Scaffold entry point: builds the fleet once, starts the clock and mounts both views.
import { CATALOGUE } from './data/catalogue.js';
import { buildFleet } from './core/orbits.js';
import { createStore, startClock } from './core/state.js';
import { createGlobeView } from './views/globe.js';
import { createSkyView } from './views/sky.js';

const store = createStore();
const fleet = buildFleet(CATALOGUE);
startClock(store);
const ctx = { store, fleet };
const globe = createGlobeView(document.getElementById('globe'), ctx);
const sky = createSkyView(document.getElementById('sky'), ctx);
addEventListener('resize', () => { globe.resize(); sky.resize(); });
