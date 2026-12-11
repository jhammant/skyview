// Stub: replaced by the real globe view.
// Contract: createGlobeView(container, { store, fleet }) returns { resize(), setActive(on), dispose() }.
export function createGlobeView(container) {
  container.textContent = 'globe view (stub)';
  return { resize() {}, setActive() {}, dispose() {} };
}
