// Schema and sanity checks for the sourced catalogue (public/js/data/catalogue.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUE, CATALOGUE_AS_OF } from '../public/js/data/catalogue.js';
import { buildFleet, activeCount, MAX_SHELLS, MAX_CONSTELLATIONS } from '../public/js/core/orbits.js';

const shells = CATALOGUE.flatMap((c) => c.shells.map((s) => ({ ...s, con: c.id })));
const sum = (list, k) => list.reduce((a, s) => a + s[k], 0);
const byId = Object.fromEntries(CATALOGUE.map((c) => [c.id, c]));
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

test('catalogue date is an ISO day', () => {
  assert.match(CATALOGUE_AS_OF, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(!Number.isNaN(Date.parse(CATALOGUE_AS_OF)));
});

test('every constellation matches the schema', () => {
  for (const c of CATALOGUE) {
    const where = `constellation ${c.id}`;
    assert.match(c.id, /^[a-z0-9-]+$/, where);
    for (const k of ['name', 'operator', 'country', 'purpose', 'status']) {
      assert.equal(typeof c[k], 'string', `${where}: ${k}`);
      assert.ok(c[k].trim().length > 0, `${where}: ${k} is empty`);
    }
    assert.ok(Array.isArray(c.color) && c.color.length === 3, `${where}: color`);
    for (const v of c.color) assert.ok(isNum(v) && v >= 0 && v <= 1, `${where}: color channel ${v}`);
    assert.ok(isNum(c.stdMag?.value), `${where}: stdMag.value`);
    assert.ok(c.stdMag.value > -2 && c.stdMag.value < 10, `${where}: stdMag.value ${c.stdMag.value}`);
    assert.ok(typeof c.stdMag.note === 'string' && c.stdMag.note.length > 10, `${where}: stdMag.note`);
    assert.match(c.stdMag.source, /^https:\/\//, `${where}: stdMag.source`);
    if (c.stdMagRange) {
      const [bright, faint] = c.stdMagRange;
      assert.ok(isNum(bright) && isNum(faint) && bright < faint, `${where}: stdMagRange order`);
      assert.ok(bright <= c.stdMag.value && c.stdMag.value <= faint, `${where}: stdMag.value inside stdMagRange`);
    }
    assert.ok(Array.isArray(c.shells) && c.shells.length > 0, `${where}: shells`);
  }
});

test('ids are unique and the ids other parts rely on are present', () => {
  const ids = CATALOGUE.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['starlink', 'starmind', 'ast']) assert.ok(byId[id], `missing ${id}`);
});

test('every constellation cites at least one https source', () => {
  for (const c of CATALOGUE) {
    assert.ok(Array.isArray(c.sources) && c.sources.length > 0, `${c.id}: no sources`);
    for (const s of c.sources) {
      assert.ok(typeof s.label === 'string' && s.label.length > 5, `${c.id}: source label`);
      assert.match(s.url, /^https:\/\/[^\s]+$/, `${c.id}: source url ${s.url}`);
    }
  }
});

test('every shell is a sane low orbit with inOrbit <= approved <= count', () => {
  for (const s of shells) {
    const where = `${s.con} ${s.altKm} km/${s.incDeg}°`;
    assert.ok(isNum(s.altKm) && s.altKm >= 200 && s.altKm <= 2000, `${where}: altitude`);
    assert.ok(isNum(s.incDeg) && s.incDeg >= 0 && s.incDeg <= 180, `${where}: inclination`);
    for (const k of ['count', 'approved', 'inOrbit']) {
      assert.ok(Number.isInteger(s[k]) && s[k] >= 0, `${where}: ${k} must be a whole number`);
    }
    assert.ok(s.count > 0, `${where}: empty shell`);
    assert.ok(s.inOrbit <= s.approved, `${where}: inOrbit ${s.inOrbit} > approved ${s.approved}`);
    assert.ok(s.approved <= s.count, `${where}: approved ${s.approved} > count ${s.count}`);
    if (s.planes != null) assert.ok(Number.isInteger(s.planes) && s.planes >= 1 && s.planes <= s.count, `${where}: planes`);
    if (s.stdMag != null) assert.ok(isNum(s.stdMag) && s.stdMag > -2 && s.stdMag < 10, `${where}: stdMag`);
    if (s.ltanH != null) {
      assert.ok(isNum(s.ltanH) && s.ltanH >= 0 && s.ltanH < 24, `${where}: ltanH`);
      assert.ok(isNum(s.ltanSpreadH) && s.ltanSpreadH >= 0 && s.ltanSpreadH <= 24, `${where}: ltanSpreadH`);
      assert.ok(s.incDeg > 95 && s.incDeg < 105, `${where}: ltanH on a shell that is not sun-synchronous`);
    } else {
      assert.equal(s.ltanSpreadH, undefined, `${where}: ltanSpreadH without ltanH`);
    }
  }
});

test('totals fit the shader limits', () => {
  assert.ok(CATALOGUE.length <= MAX_CONSTELLATIONS, `${CATALOGUE.length} constellations`);
  assert.ok(shells.length <= MAX_SHELLS, `${shells.length} shells`);
});

test('buildFleet accepts the catalogue and the three stages add up', () => {
  const fleet = buildFleet(CATALOGUE);
  assert.equal(fleet.count, sum(shells, 'count'));
  assert.equal(activeCount(fleet, { deploy: 0, enabled: {} }), sum(shells, 'inOrbit'));
  assert.equal(activeCount(fleet, { deploy: 1, enabled: {} }), sum(shells, 'approved'));
  assert.equal(activeCount(fleet, { deploy: 2, enabled: {} }), sum(shells, 'count'));
});

test('Starmind: exactly 1,000,000 approved, none in orbit, six shells inside the licensed 500-1,002 km', () => {
  const sm = byId.starmind.shells;
  assert.equal(sum(sm, 'approved'), 1_000_000);
  assert.equal(sum(sm, 'count'), 1_000_000);
  assert.equal(sum(sm, 'inOrbit'), 0);
  assert.equal(sm.length, 6);
  for (const s of sm) assert.ok(s.altKm >= 500 && s.altKm <= 1002, `${s.altKm} km`);
  assert.ok(byId.starmind.stdMagRange, 'unbuilt Starmind must offer the reader a brightness range');
});

test('headline regulatory figures match the cited orders', () => {
  const t = (id, k) => sum(byId[id].shells, k);
  // Starlink: 4,408 Gen1 + 15,000 Gen2 licensed (DA 26-36); 4,408 + 29,988 filed (FCC 22-91).
  assert.equal(t('starlink', 'approved'), 4408 + 15000);
  assert.equal(t('starlink', 'count'), 4408 + 29988);
  assert.equal(t('starlink', 'inOrbit'), 11171); // McDowell, 8 Dec 2026
  assert.equal(t('starlink-mobile', 'approved'), 15000); // DA 26-1078
  assert.equal(t('ast', 'approved'), 248); // DA 26-391
  assert.equal(t('leo', 'approved'), 3232 + 4504); // Gen1 + DA 26-553
  assert.equal(t('leo', 'count'), 3232 + 4504 + 5105); // + D2D filing (DA 26-866)
  assert.equal(t('oneweb', 'approved'), 720); // FCC 17-77: 720 authorised by the UK
  assert.equal(t('logos', 'approved'), 4178);
  assert.equal(t('ctc', 'count'), 166896); // low-orbit part of 2 x 96,714
  assert.equal(t('cinnamon', 'count'), 327320);
});

test('no ITU-only or pending filing is counted as approved', () => {
  for (const id of ['honghu3', 'ctc', 'cinnamon', 'terawave', 'sunrise', 'starcloud', 'orbital-odc']) {
    assert.equal(sum(byId[id].shells, 'approved'), 0, id);
  }
  // Chinese systems: only what has been launched counts as approved.
  for (const id of ['guowang', 'qianfan']) {
    assert.equal(sum(byId[id].shells, 'approved'), sum(byId[id].shells, 'inOrbit'), id);
  }
});

test('today\'s total is close to the tracked number of working satellites in low orbit', () => {
  // McDowell: 16,274 active payloads in low orbit (26 Nov 2026).
  const today = sum(shells, 'inOrbit');
  assert.ok(Math.abs(today - 16274) < 500, `in orbit ${today}`);
});

// Colours: the headline constellations must stay tellable apart for the
// commonest colour-vision deficiencies (Machado et al. 2009 simulation, full
// severity) and must stand out on the near-black sky.
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => { const x = Math.min(1, Math.max(0, c)); return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; };
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const simulate = (rgb, m) => { const l = rgb.map(lin); return m.map((r) => gam(r[0] * l[0] + r[1] * l[1] + r[2] * l[2])); };
function lab(rgb) {
  const [r, g, b] = rgb.map(lin);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const deltaE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const luminance = (rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

test('headline colours stay distinct under colour-blindness simulation', () => {
  const headline = ['starlink', 'starlink-mobile', 'starmind', 'leo', 'ast', 'oneweb', 'guowang', 'qianfan'];
  for (const [kind, m] of Object.entries(CVD)) {
    for (let i = 0; i < headline.length; i++) {
      for (let j = i + 1; j < headline.length; j++) {
        const a = byId[headline[i]].color, b = byId[headline[j]].color;
        const d = deltaE(simulate(a, m), simulate(b, m));
        assert.ok(d >= 15, `${kind}: ${headline[i]} vs ${headline[j]} only ΔE ${d.toFixed(1)} apart`);
      }
    }
  }
});

test('every colour reads on a near-black background', () => {
  const bg = luminance([0.02, 0.027, 0.04]);
  for (const c of CATALOGUE) {
    const contrast = (luminance(c.color) + 0.05) / (bg + 0.05);
    assert.ok(contrast >= 4.5, `${c.id}: contrast ${contrast.toFixed(1)}`);
  }
});
