// The constellations Skyview draws.
//
// SEED DATA: placeholder numbers so the views have something to render while
// the sourced catalogue is researched. Every number here gets replaced and cited.
//
// Schema (one entry per constellation):
//   id          short stable id, [a-z0-9-]
//   name        display name
//   operator    who runs it
//   country     licensing country
//   purpose     one short phrase ("broadband", "direct-to-phone", "orbital data centres")
//   color       [r,g,b] 0..1, used by both views and the legend
//   stdMag      { value, note, source }  standard magnitude: brightness at 1000 km, half lit
//   status      one sentence on where it stands with regulators
//   shells[]    { altKm, incDeg, count, approved, inOrbit, planes?, ltanH?, ltanSpreadH?, stdMag?, note? }
//                 count    satellites in this shell if everything filed is built
//                 approved how many of those a regulator has licensed (<= count)
//                 inOrbit  how many are up today (<= approved)
//                 ltanH    for sun-synchronous shells: local time of the ascending node, hours
//                 ltanSpreadH  planes spread over this many hours of local time
//   sources[]   { label, url }

export const CATALOGUE_AS_OF = '2026-12-11';

export const CATALOGUE = [
  {
    id: 'starlink', name: 'Starlink', operator: 'SpaceX', country: 'US', purpose: 'broadband and direct-to-phone',
    color: [0.55, 0.78, 1.0],
    stdMag: { value: 7.3, note: 'SEED', source: '' },
    status: 'SEED',
    shells: [
      { altKm: 550, incDeg: 53, count: 1584, approved: 1584, inOrbit: 1500, planes: 72 },
      { altKm: 540, incDeg: 53.2, count: 1584, approved: 1584, inOrbit: 1500, planes: 72 },
      { altKm: 570, incDeg: 70, count: 720, approved: 720, inOrbit: 400, planes: 36 },
      { altKm: 560, incDeg: 97.6, count: 520, approved: 520, inOrbit: 400, planes: 10 },
      { altKm: 525, incDeg: 53, count: 3360, approved: 3360, inOrbit: 2500, planes: 28 },
      { altKm: 530, incDeg: 43, count: 3360, approved: 3360, inOrbit: 3360, planes: 28 },
      { altKm: 535, incDeg: 33, count: 3360, approved: 3360, inOrbit: 1500, planes: 28 },
      { altKm: 340, incDeg: 53, count: 5280, approved: 1640, inOrbit: 0, planes: 48 },
      { altKm: 345, incDeg: 46, count: 5280, approved: 1640, inOrbit: 0, planes: 48 },
      { altKm: 350, incDeg: 38, count: 5280, approved: 1640, inOrbit: 0, planes: 48 },
      { altKm: 360, incDeg: 96.9, count: 3600, approved: 0, inOrbit: 0, planes: 30 },
    ],
    sources: [],
  },
  {
    id: 'starmind', name: 'Starmind', operator: 'SpaceX', country: 'US', purpose: 'orbital data centres',
    color: [1.0, 0.62, 0.25],
    stdMag: { value: 6.0, note: 'SEED: unknown, reader-adjustable', source: '' },
    status: 'SEED: FCC approved up to 1,000,000 on 25 Nov 2026 (DA 26-1273)',
    shells: [
      { altKm: 559, incDeg: 30, count: 166667, approved: 166667, inOrbit: 0 },
      { altKm: 702, incDeg: 30, count: 166667, approved: 166667, inOrbit: 0 },
      { altKm: 962, incDeg: 30, count: 166666, approved: 166666, inOrbit: 0 },
      { altKm: 575, incDeg: 97.7, count: 166667, approved: 166667, inOrbit: 0, ltanH: 6, ltanSpreadH: 2 },
      { altKm: 725, incDeg: 97.2, count: 166667, approved: 166667, inOrbit: 0, ltanH: 6, ltanSpreadH: 2 },
      { altKm: 985, incDeg: 99.4, count: 166666, approved: 166666, inOrbit: 0, ltanH: 6, ltanSpreadH: 2 },
    ],
    sources: [],
  },
  {
    id: 'leo', name: 'Amazon Leo', operator: 'Amazon', country: 'US', purpose: 'broadband',
    color: [1.0, 0.85, 0.35],
    stdMag: { value: 7.0, note: 'SEED', source: '' },
    status: 'SEED',
    shells: [
      { altKm: 630, incDeg: 51.9, count: 1156, approved: 1156, inOrbit: 432, planes: 34 },
      { altKm: 610, incDeg: 42, count: 1296, approved: 1296, inOrbit: 0, planes: 36 },
      { altKm: 590, incDeg: 33, count: 784, approved: 784, inOrbit: 0, planes: 28 },
    ],
    sources: [],
  },
  {
    id: 'ast', name: 'AST SpaceMobile', operator: 'AST SpaceMobile', country: 'US', purpose: 'direct-to-phone',
    color: [0.45, 1.0, 0.7],
    stdMag: { value: 2.5, note: 'SEED', source: '' },
    status: 'SEED: FCC authorised 248 on 21 Apr 2026 (DA 26-391)',
    shells: [
      { altKm: 690, incDeg: 53, count: 220, approved: 220, inOrbit: 6, planes: 10 },
      { altKm: 520, incDeg: 53, count: 28, approved: 28, inOrbit: 6, planes: 4 },
    ],
    sources: [],
  },
  {
    id: 'guowang', name: 'Guowang', operator: 'China SatNet', country: 'CN', purpose: 'broadband',
    color: [1.0, 0.45, 0.5],
    stdMag: { value: 5.5, note: 'SEED', source: '' },
    status: 'SEED',
    shells: [
      { altKm: 508, incDeg: 55, count: 3600, approved: 3600, inOrbit: 0, planes: 60 },
      { altKm: 600, incDeg: 50, count: 2000, approved: 2000, inOrbit: 0, planes: 40 },
      { altKm: 1145, incDeg: 50, count: 6912, approved: 6912, inOrbit: 240, planes: 64 },
    ],
    sources: [],
  },
  {
    id: 'filed-other', name: 'Other paper filings', operator: 'various', country: 'various', purpose: 'ITU filings not yet licensed',
    color: [0.75, 0.6, 1.0],
    stdMag: { value: 7.0, note: 'SEED', source: '' },
    status: 'SEED',
    shells: [
      { altKm: 600, incDeg: 55, count: 150000, approved: 0, inOrbit: 0 },
      { altKm: 1100, incDeg: 80, count: 150000, approved: 0, inOrbit: 0 },
    ],
    sources: [],
  },
];
