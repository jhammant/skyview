// About page: the constellation tables, generated from the same catalogue the
// simulation uses, so they can never disagree with it.
import { CATALOGUE, CATALOGUE_AS_OF } from '../data/catalogue.js';
import { buildFleet } from '../core/orbits.js';
import { fmt, rgb, totals, brightnessAssumption } from './format.js';

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v);
  }
  n.append(...kids.filter((x) => x != null && x !== false));
  return n;
};

const asOf = document.getElementById('as-of');
asOf.textContent = new Date(`${CATALOGUE_AS_OF}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
asOf.setAttribute('datetime', CATALOGUE_AS_OF);

const box = document.getElementById('tables');
try {
  const fleet = buildFleet(CATALOGUE);
  const t = totals(fleet);
  box.append(el('p', { class: 'totals' },
    `All constellations: ${fmt(t.inOrbit)} in orbit, ${fmt(t.approved)} approved, ${fmt(t.filed)} filed, in ${fleet.shells.length} shells.`));

  fleet.constellations.forEach((c, i) => {
    const tt = t.per[i];
    const { assumed } = brightnessAssumption(c);
    const sources = (c.sources ?? []).filter((s) => s?.url);
    const num = (n) => el('td', { class: 'num' }, fmt(n));
    const rows = tt.shells.map((s) => el('tr', {},
      el('td', { class: 'num' }, `${fmt(s.altKm)} km`),
      el('td', { class: 'num' }, `${s.incDeg}°${s.ltanH != null ? ' (Sun-synchronous)' : ''}`),
      el('td', { class: 'num' }, `${s.periodMin.toFixed(1)} min`),
      num(s.inOrbit), num(s.approved), num(s.count),
      el('td', { class: 'num' }, s.stdMag.toFixed(1)),
      el('td', {}, s.note ?? '')));
    const section = el('section', { class: 'con-table', id: `c-${c.id}` },
      el('h3', {}, el('span', { class: 'swatch', style: `background:${rgb(c.color ?? [1, 1, 1])}`, 'aria-hidden': 'true' }), c.name),
      el('p', { class: 'meta' }, [c.operator, c.country, c.purpose].filter(Boolean).join(', ')),
      el('p', {}, c.status || 'No status recorded yet.'),
      el('p', {}, `Standard magnitude ${Number.isFinite(c.stdMag?.value) ? c.stdMag.value.toFixed(1) : 'not set'}`,
        assumed ? ' (an assumption you can change on the main page)' : '',
        c.stdMag?.note ? `. ${c.stdMag.note}` : '',
        c.stdMag?.source ? el('span', {}, ' ', /^https?:/.test(c.stdMag.source) ? el('a', { href: c.stdMag.source }, 'Source') : c.stdMag.source) : null),
      el('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': `${c.name} shells` },
        el('table', {},
          el('caption', { class: 'visually-hidden' }, `${c.name}: shells`),
          el('thead', {}, el('tr', {}, ...['Altitude', 'Inclination', 'Period', 'In orbit', 'Approved', 'Filed', 'Std mag', 'Note']
            .map((h) => el('th', { scope: 'col' }, h)))),
          el('tbody', {}, ...rows),
          el('tfoot', {}, el('tr', {}, el('th', { scope: 'row', colspan: '3' }, 'Total'), num(tt.inOrbit), num(tt.approved), num(tt.filed), el('td'), el('td'))))),
      sources.length
        ? el('ul', { class: 'sources' }, ...sources.map((s) => el('li', {}, el('a', { href: s.url }, s.label || s.url))))
        : el('p', { class: 'small muted' }, 'No sources listed for this constellation yet.'));
    box.append(section);
  });
} catch (err) {
  console.error(err);
  box.append(el('p', {}, 'The constellation tables could not be built in this browser.'));
}
