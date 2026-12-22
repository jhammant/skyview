// One shared state object. Views read store.get() every frame; the page shell
// writes to it. `set` notifies subscribers; `tick` (the clock) changes the
// time without notifying, so nothing re-renders 60 times a second by accident.

export const DEFAULT_STATE = {
  timeMs: Date.now(),   // simulated instant, UTC milliseconds
  playing: true,
  rate: 60,             // simulated seconds per real second
  lat: 51.5072,         // observer
  lon: -0.1276,
  placeName: 'London',
  darkLimit: 6.0,       // faintest star visible overhead at this site (light pollution)
  deploy: 1,            // 0 = in orbit today, 1 = everything approved, 2 = everything filed
  enabled: {},          // constellation id -> false to hide (missing = shown)
  magOverride: {},      // constellation id -> standard magnitude chosen by the reader
  skyMode: 'eye',       // 'eye' what you would see | 'all' everything overhead | 'exposure' camera trails
  skyView: null,         // projection and camera framing; no az = choose the default for the scene
};

// A bearing belongs to the place it was made for. Projection and zoom are the reader's.
const withoutBearing = ({ proj, fov }) => (proj === 'all' ? { proj } : { proj, fov });

export function createStore(initial = {}) {
  let state = { ...DEFAULT_STATE, ...initial };
  const subs = new Set();
  return {
    get: () => state,
    /**
     * Merge a patch and notify subscribers with (state, patch). A new place without its own
     * framing drops the old place's bearing here, not in the sky view, which may not have
     * loaded yet. The sky view then faces the new place's default direction.
     */
    set(patch) {
      if (('lat' in patch || 'lon' in patch) && !('skyView' in patch) && state.skyView) {
        patch = { ...patch, skyView: withoutBearing(state.skyView) };
      }
      state = { ...state, ...patch };
      subs.forEach((f) => f(state, patch));
    },
    /** Advance the clock without notifying. */
    tick(timeMs) { state.timeMs = timeMs; },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
}

/** Drives state.timeMs from requestAnimationFrame. Call once from the shell. */
export function startClock(store) {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(now - last, 250);
    last = now;
    const s = store.get();
    if (s.playing) store.tick(s.timeMs + dt * s.rate);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
