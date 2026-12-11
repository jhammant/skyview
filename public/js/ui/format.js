// Number and label formatting shared by the page and the about page.
const nf = new Intl.NumberFormat('en-GB');
export const fmt = (n) => nf.format(Math.round(n));
export const rgb = (c) => `rgb(${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(' ')})`;
export const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

/** Totals per constellation and overall, straight from the fleet's shells. */
export function totals(fleet) {
  const per = fleet.constellations.map((c) => {
    const shells = c.shellIndices.map((i) => fleet.shells[i]);
    return {
      id: c.id,
      inOrbit: shells.reduce((a, s) => a + s.inOrbit, 0),
      approved: shells.reduce((a, s) => a + s.approved, 0),
      filed: shells.reduce((a, s) => a + s.count, 0),
      shells,
    };
  });
  const sum = (k) => per.reduce((a, p) => a + p[k], 0);
  return { per, inOrbit: sum('inOrbit'), approved: sum('approved'), filed: sum('filed') };
}

/** Whether a constellation's brightness is an assumption the reader may change, and the range to offer. */
export function brightnessAssumption(c) {
  const note = String(c.stdMag?.note ?? '');
  const r = c.stdMagRange;
  const range = Array.isArray(r) ? [Math.min(...r), Math.max(...r)]
    : r && Number.isFinite(r.min) && Number.isFinite(r.max) ? [r.min, r.max] : null;
  const assumed = /assum|unknown|estimat|adjust|not (yet )?(measured|known)/i.test(note) || !!range;
  return { assumed, range };
}
