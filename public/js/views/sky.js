// Stub: replaced by the real ground view.
// Contract: createSkyView(container, { store, fleet }) returns { resize(), setActive(on), dispose() }.
export function createSkyView(container) {
  container.textContent = 'sky view (stub)';
  return { resize() {}, setActive() {}, dispose() {} };
}
