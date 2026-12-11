// The constellations Skyview draws: every low-Earth-orbit system that matters
// for the question "how many satellites have been approved?".
//
// Every number is sourced. docs/SOURCES.md says where each one comes from, when
// it was read and how sure we are; docs/CATALOGUE-NOTES.md explains the
// judgement calls (how shells were merged, what "approved" means for Chinese
// systems, which brightness figures are assumptions).
//
// Schema (one entry per constellation):
//   id          short stable id, [a-z0-9-]
//   name        display name
//   operator    who runs it
//   country     licensing country
//   purpose     one short phrase ("broadband", "direct-to-phone", "orbital data centres")
//   color       [r,g,b] 0..1, used by both views and the legend
//   stdMag      { value, note, source }  standard magnitude: brightness at 1000 km, half lit
//   stdMagRange optional [bright, faint]: for satellites nobody has measured yet, the
//               span a reader may choose from (value sits inside it)
//   status      one sentence on where it stands with regulators
//   shells[]    { altKm, incDeg, count, approved, inOrbit, planes?, ltanH?, ltanSpreadH?, stdMag?, note? }
//                 count    satellites in this shell if everything filed is built
//                 approved how many of those a regulator has licensed (<= count)
//                 inOrbit  how many are up today (<= approved)
//                 ltanH    for sun-synchronous shells: local time of the ascending node, hours
//                 ltanSpreadH  planes spread over this many hours of local time
//               A sun-synchronous shell WITHOUT ltanH has planes at all local times
//               (J2 still turns them with the Sun): used where the filing does not say.
//   sources[]   { label, url }
//
// "Approved" means licensed by the operator's own national regulator (the FCC
// for US systems, the UK for OneWeb). An ITU filing on its own is never counted
// as approval. China publishes no constellation licences, so for Chinese
// systems only satellites the state has actually launched count as approved
// (see docs/CATALOGUE-NOTES.md).
//
// Shader limits: at most 32 constellations and 96 shells (tests/catalogue.test.mjs).

export const CATALOGUE_AS_OF = '2026-12-11';

const MALLAMA_COLE_2025 = { label: 'Mallama & Cole 2025, satellite brightness vs IAU limits (arXiv:2507.00107), Table 1', url: 'https://arxiv.org/abs/2507.00107' };
const MCDOWELL_CONLIST = { label: 'J. McDowell, constellation list with filed shells and on-orbit counts (updated 8 Dec 2026)', url: 'https://planet4589.org/space/con/conlist.html' };

export const CATALOGUE = [
  {
    id: 'starlink', name: 'Starlink', operator: 'SpaceX', country: 'US', purpose: 'broadband and direct-to-phone',
    color: [0.34, 0.71, 0.91],
    stdMag: {
      value: 7.15,
      note: 'Measured: mean 1000-km magnitude of Gen2 Mini satellites at 450-485 km, the bulk of the fleet. Shells with many older or direct-to-cell satellites use their own measured values.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    status: 'FCC-licensed for 4,408 Gen1 and 15,000 of 29,988 Gen2 satellites (DA 26-36, 9 Jan 2026); the other 14,988 Gen2 are deferred, not approved.',
    shells: [
      { altKm: 480, incDeg: 53, count: 6528, approved: 6528, inOrbit: 4720, planes: 72, stdMag: 6.85,
        note: 'Gen1 53° shells (3,168) plus Gen2 525 km/53° (3,360), lowered to about 480 km during 2026. In orbit: every 53° Starlink except the direct-to-cell ones, including about 940 older satellites McDowell lists as being retired. Magnitude: mix of Gen1 and Mini.' },
      { altKm: 485, incDeg: 43, count: 3360, approved: 3360, inOrbit: 3272, planes: 56,
        note: 'Gen2 530 km/43° shell, now flown at 485 km (DA 26-36).' },
      { altKm: 475, incDeg: 33, count: 3360, approved: 1500, inOrbit: 0, planes: 28,
        note: 'Gen2 535 km/33° shell, now licensed at 475 km. Split of the 15,000 Gen2 approval between shells is ours; the FCC sets only the total.' },
      { altKm: 570, incDeg: 70, count: 1000, approved: 1000, inOrbit: 977, planes: 36, stdMag: 6.85,
        note: 'Gen1 70° shell (720) plus 280 Gen2 slots we moved here so the 977 satellites up at 70° fit; about 340 of them are older V1.5s being retired.' },
      { altKm: 560, incDeg: 97.6, count: 1600, approved: 1600, inOrbit: 1514, planes: 20, stdMag: 7.05,
        note: 'Gen1 97.6° shells (520) plus 1,080 Gen2 polar slots moved here to hold the 1,514 polar satellites now up. Polar Starlinks are not sun-synchronous at 560 km.' },
      { altKm: 340, incDeg: 53, count: 5280, approved: 1500, inOrbit: 361, planes: 48, stdMag: 6.47,
        note: '309 direct-to-cell satellites and 52 V3 satellites (still raising) are here. Magnitude: measured direct-to-cell value, the only one measured this low.' },
      { altKm: 345, incDeg: 48, count: 4280, approved: 1000, inOrbit: 0, planes: 48,
        note: 'Filed at 46°, licensed at 48° (DA 26-36); 1,000 of the filed 5,280 moved to the 43° shell below.' },
      { altKm: 350, incDeg: 38, count: 5280, approved: 1000, inOrbit: 0, planes: 48 },
      { altKm: 355, incDeg: 43, count: 1000, approved: 1000, inOrbit: 327, planes: 24, stdMag: 6.47,
        note: '327 direct-to-cell satellites at 43°. Shell added in DA 26-36; size is our estimate.' },
      { altKm: 360, incDeg: 96.9, count: 2240, approved: 920, inOrbit: 0, planes: 30,
        note: 'What is left of the filed 3,600-satellite polar shell after moving 1,360 slots to the 70° and 97.6° shells.' },
      { altKm: 604, incDeg: 148, count: 144, approved: 0, inOrbit: 0, planes: 12, note: 'Retrograde shell: filed, deferred (above 600 km).' },
      { altKm: 614, incDeg: 115.7, count: 324, approved: 0, inOrbit: 0, planes: 18, note: 'Filed, deferred (above 600 km).' },
    ],
    sources: [
      { label: 'McDowell, Starlink statistics: 11,171 in orbit by shell (8 Dec 2026)', url: 'https://planet4589.org/space/con/star/stats.html' },
      { label: 'FCC DA 26-36: second 7,500 Gen2 tranche, 15,000 total, 14,988 deferred (9 Jan 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-36A1.pdf' },
      { label: 'FCC 21-48: Gen1 modification, 4,408 satellites in five shells (27 Apr 2021)', url: 'https://docs.fcc.gov/public/attachments/FCC-21-48A1.pdf' },
      { label: 'FCC 22-91: the 29,988-satellite Gen2 configuration and the first 7,500 (1 Dec 2022)', url: 'https://docs.fcc.gov/public/attachments/FCC-22-91A1.pdf' },
      { label: 'Space.com: SpaceX lowering 4,400 satellites from 550 km to 480 km in 2026', url: 'https://www.space.com/space-exploration/satellites/spacex-lowering-orbits-of-4-400-starlink-satellites-for-safetys-sake' },
      MALLAMA_COLE_2025,
      { label: 'Mallama et al. 2025, Starlink direct-to-cell satellites in brightness mitigation mode (arXiv:2502.03651)', url: 'https://arxiv.org/abs/2502.03651' },
    ],
  },
  {
    id: 'starlink-mobile', name: 'Starlink Mobile', operator: 'SpaceX', country: 'US', purpose: 'direct-to-phone',
    color: [0.80, 0.86, 1.0],
    stdMag: {
      value: 6.5,
      note: 'Assumption: none built yet. Central value is the measured 1000-km magnitude of today\'s Starlink direct-to-cell satellites; the new ones may be larger.',
      source: 'https://arxiv.org/abs/2502.03651',
    },
    stdMagRange: [5.0, 7.5],
    status: 'FCC-licensed for all 15,000 requested satellites in nine very low shells (DA 26-1078, 6 Oct 2026); none launched yet.',
    shells: [
      { altKm: 334.5, incDeg: 29, count: 3333, approved: 3333, inOrbit: 0, note: 'Licensed shells 335 km/26° and 334 km/32°, merged. Per-shell counts not published: 15,000 split evenly over the nine shells.' },
      { altKm: 332, incDeg: 43, count: 3333, approved: 3333, inOrbit: 0, note: 'Licensed shells 333 km/38° and 331 km/48°, merged.' },
      { altKm: 330, incDeg: 53, count: 1667, approved: 1667, inOrbit: 0 },
      { altKm: 328.5, incDeg: 64.5, count: 3333, approved: 3333, inOrbit: 0, note: 'Licensed shells 329 km/60° and 328 km/69°, merged.' },
      { altKm: 327, incDeg: 76, count: 1667, approved: 1667, inOrbit: 0 },
      { altKm: 326, incDeg: 96.87, count: 1667, approved: 1667, inOrbit: 0 },
    ],
    sources: [
      { label: 'FCC DA 26-1078: 15,000-satellite direct-to-device grant, nine shells 326-335 km (6 Oct 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-1078A1.pdf' },
      { label: 'Via Satellite: FCC grants SpaceX 15,000 direct-to-device satellites (7 Oct 2026)', url: 'https://www.satellitetoday.com/connectivity/2026/10/07/fcc-grants-spaceX-approval-for-15000-direct-to-device-satellites-in-mss-spectrum/' },
    ],
  },
  {
    id: 'starmind', name: 'Starmind', operator: 'SpaceX', country: 'US', purpose: 'orbital data centres',
    color: [0.90, 0.62, 0.0],
    stdMag: {
      value: 5.0,
      note: 'Assumption: none built, no brightness limit in the licence. Each satellite has about 840 m² of solar array plus a 160 m² radiator (75 m wingspan), about 8.6 times a Starlink Mini; scaling the Mini\'s measured 7.22 by area gives about 4.9. Bright end: unmitigated Gen1-like surfaces at this size (about 2). Faint end: dimming that fully cancels the extra size (7).',
      source: 'https://docs.fcc.gov/public/attachments/DA-26-1273A1.pdf',
    },
    stdMagRange: [2.0, 7.0],
    status: 'FCC-licensed for up to 1,000,000 satellites in six shells, 500-1,002 km (DA 26-1273, 25 Nov 2026); first due by Nov 2033, all by Nov 2040; none in orbit.',
    shells: [
      { altKm: 559, incDeg: 29, count: 83381, approved: 83381, inOrbit: 0, planes: 300,
        note: 'Licensed shell 550-568 km at 26-32°, drawn at mid-altitude. Per-shell counts are not in the order: split in proportion to McDowell\'s reading of the filed shells (1,198,120 in all), scaled to the 1,000,000 licensed.' },
      { altKm: 575, incDeg: 97.7, count: 83447, approved: 83447, inOrbit: 0, planes: 20, ltanH: 6, ltanSpreadH: 1,
        note: 'Licensed shell 565-585 km, sun-synchronous. Dawn-dusk (06:00 node) is our assumption: SpaceX says the orbits give near-constant sunlight and the filing has two planes per sub-shell, but no local time is published.' },
      { altKm: 702, incDeg: 30, count: 208452, approved: 208452, inOrbit: 0, planes: 750, note: 'Licensed shell 686-718 km.' },
      { altKm: 725.5, incDeg: 97.2, count: 204370, approved: 204370, inOrbit: 0, planes: 44, ltanH: 6, ltanSpreadH: 1,
        note: 'Licensed shell 707-744 km, sun-synchronous; dawn-dusk assumed as above.' },
      { altKm: 962, incDeg: 30, count: 208451, approved: 208451, inOrbit: 0, planes: 750, note: 'Licensed shell 946-978 km.' },
      { altKm: 984.5, incDeg: 99.4, count: 211899, approved: 211899, inOrbit: 0, planes: 44, ltanH: 6, ltanSpreadH: 1,
        note: 'Licensed shell 967-1,002 km, sun-synchronous; dawn-dusk assumed as above.' },
    ],
    sources: [
      { label: 'FCC DA 26-1273: Starmind grant, six shells, milestones (25 Nov 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-1273A1.pdf' },
      { label: 'FCC news release: 1,000,000 orbital compute modules authorised (25 Nov 2026)', url: 'https://docs.fcc.gov/public/attachments/DOC-427572A1.txt' },
      { label: 'Spaceflight Now: 75 m wingspan, 30 m tall, about 250 kW each (26 Nov 2026)', url: 'https://spaceflightnow.com/2026/11/26/fcc-green-lights-spacexs-plan-to-launch-1-million-starmind-data-center-satellites/' },
      { label: 'Wikipedia, Starmind (satellite): 210 kW array at 250 W/m², 160 m² radiator', url: 'https://en.wikipedia.org/wiki/Starmind_(satellite)' },
      { label: 'McDowell constellation list: SpaceX ODC filed sub-shells and planes', url: 'https://planet4589.org/space/con/conlist.html' },
      MALLAMA_COLE_2025,
    ],
  },
  {
    id: 'leo', name: 'Amazon Leo', operator: 'Amazon (Kuiper Systems)', country: 'US', purpose: 'broadband and direct-to-phone',
    color: [0.94, 0.89, 0.26],
    stdMag: {
      value: 6.83,
      note: 'Measured: mean 1000-km magnitude of satellites at operational height (1,086 observations).',
      source: 'https://arxiv.org/abs/2601.07708',
    },
    status: 'FCC-licensed for 3,232 Gen1 (2020) and 4,504 Gen2 and polar satellites (DA 26-553, 5 Jun 2026); a 5,105-satellite direct-to-device system is filed, not approved.',
    shells: [
      { altKm: 630, incDeg: 51.9, count: 2308, approved: 2308, inOrbit: 428, planes: 34, note: 'Gen1 1,156 plus Gen2 1,152. All satellites launched so far went to this shell (428 up; 40 were lost on a Vulcan in Nov 2026).' },
      { altKm: 610, incDeg: 42, count: 2572, approved: 2572, inOrbit: 0, planes: 36, note: 'Gen1 1,292 plus Gen2 1,280.' },
      { altKm: 590, incDeg: 33, count: 1564, approved: 1564, inOrbit: 0, planes: 28, note: 'Gen1 784 plus Gen2 780.' },
      { altKm: 620, incDeg: 66, count: 800, approved: 800, inOrbit: 0, planes: 40, note: 'Polar system, layer P2.' },
      { altKm: 625, incDeg: 81, count: 492, approved: 492, inOrbit: 0, planes: 20, note: 'Polar system layers at 600 km/82° (152) and 650 km/80° (340), merged.' },
      { altKm: 545, incDeg: 53, count: 5105, approved: 0, inOrbit: 0, planes: 60, note: 'Direct-to-device system: 510-580 km "at various inclinations" (accepted for filing Aug 2026). The 53° inclination is our assumption.' },
    ],
    sources: [
      { label: 'FCC DA 26-553: Gen2 (3,212) and polar (1,292) systems authorised (5 Jun 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-553A1.pdf' },
      { label: 'FCC DA 26-866: 5,105-satellite direct-to-device application accepted for filing (18 Aug 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-866A1.pdf' },
      MCDOWELL_CONLIST,
      { label: 'Mallama et al. 2026, brightness of Amazon Leo satellites (arXiv:2601.07708), Table 2', url: 'https://arxiv.org/abs/2601.07708' },
    ],
  },
  {
    id: 'ast', name: 'AST SpaceMobile', operator: 'AST SpaceMobile', country: 'US', purpose: 'direct-to-phone',
    color: [0.45, 0.90, 0.45],
    stdMag: {
      value: 4.3,
      note: 'Measured Block 1 BlueBirds: 3.77 (1000-km mean). Block 2 (BlueBird 6), the design still being launched, measured 0.55 magnitudes fainter, so about 4.3.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [3.0, 5.5],
    status: 'FCC-licensed for its full 248-satellite constellation (DA 26-391, 21 Apr 2026).',
    shells: [
      { altKm: 520, incDeg: 53, count: 28, approved: 28, inOrbit: 12, stdMag: 4.0,
        note: '5 Block 1 BlueBirds, 22 in six planes, and one at 460 km/50° (merged). In orbit: BlueBirds 1-6 and 8-13 (BlueBird 7 was lost). Magnitude: mix of Block 1 and Block 2.' },
      { altKm: 687, incDeg: 53, count: 192, approved: 192, inOrbit: 0, note: 'Licensed 685-690 km, deployed at 530 km and raised.' },
      { altKm: 682, incDeg: 98.1, count: 28, approved: 28, inOrbit: 0, planes: 2, note: 'Licensed 680-685 km.' },
    ],
    sources: [
      { label: 'FCC DA 26-391: 248 satellites, shell table, NSF coordination (21 Apr 2026)', url: 'https://docs.fcc.gov/public/attachments/DA-26-391A1.pdf' },
      { label: 'GCN: BlueBirds 11-13 launched, 13 launched in all (Aug 2026)', url: 'https://gcn.com/ast-spacemobile-puts-bluebird-satellites-orbit/20493/' },
      MALLAMA_COLE_2025,
      { label: 'BlueBird 6 is fainter than Block 1 satellites (arXiv:2608.23668)', url: 'https://arxiv.org/abs/2608.23668' },
    ],
  },
  {
    id: 'oneweb', name: 'OneWeb', operator: 'Eutelsat', country: 'UK', purpose: 'broadband',
    color: [0.85, 0.47, 0.70],
    stdMag: {
      value: 7.05,
      note: 'Measured: mean 1000-km magnitude from about 80,000 observations.',
      source: 'https://arxiv.org/abs/2203.05513',
    },
    status: '720 satellites authorised by the UK (FCC 17-77 grants them US access); the 6,372-satellite second generation is filed, and the FCC deferred most of it (DA 22-970).',
    shells: [
      { altKm: 1200, incDeg: 87.9, count: 1764, approved: 720, inOrbit: 686, planes: 18, note: 'The 720 licensed, and the second-generation polar layer (36 planes of 49) they belong to.' },
      { altKm: 1200, incDeg: 55, count: 2304, approved: 0, inOrbit: 0, planes: 32, note: 'Second generation, filed (32 planes of 72).' },
      { altKm: 1200, incDeg: 40, count: 2304, approved: 0, inOrbit: 0, planes: 32, note: 'Second generation, filed (32 planes of 72).' },
    ],
    sources: [
      { label: 'FCC 17-77: US access for 720 satellites authorised by the UK, 18 near-polar planes at 1,200 km (23 Jun 2017)', url: 'https://transition.fcc.gov/Daily_Releases/Daily_Business/2017/db0623/FCC-17-77A1.pdf' },
      { label: 'FCC DA 22-970: partial grant of the second-generation modification, rest deferred', url: 'https://docs.fcc.gov/public/attachments/DA-22-970A1_Rcd.pdf' },
      { label: 'Via Satellite: OneWeb cuts its second generation to 6,372 satellites (Jan 2021)', url: 'https://www.satellitetoday.com/broadband/2021/01/14/oneweb-adjusts-target-constellation-size-down-to-7000-satellites/' },
      MCDOWELL_CONLIST,
      { label: 'Mallama 2022, OneWeb brightness from 80,000 magnitudes (arXiv:2203.05513)', url: 'https://arxiv.org/abs/2203.05513' },
    ],
  },
  {
    id: 'guowang', name: 'Guowang', operator: 'China Satellite Network Group', country: 'CN', purpose: 'broadband',
    color: [1.0, 0.30, 0.30],
    stdMag: {
      value: 4.21,
      note: 'Measured: mean 1000-km magnitude while satellites rose to about 1,170 km.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    status: '12,992 satellites in China\'s ITU filings (GW-A59, GW-2), plus the 960-satellite first layers. China publishes no licence, so only the 283 launched count as approved here.',
    shells: [
      { altKm: 1140, incDeg: 86.5, count: 960, approved: 283, inOrbit: 283, planes: 32, note: 'Where Guowang satellites are actually flying: McDowell\'s layers at 1,110 and 1,168 km, merged.' },
      { altKm: 590, incDeg: 84, count: 480, approved: 0, inOrbit: 0, planes: 16 },
      { altKm: 600, incDeg: 50, count: 2000, approved: 0, inOrbit: 0, planes: 40 },
      { altKm: 508, incDeg: 60, count: 3600, approved: 0, inOrbit: 0, planes: 60 },
      { altKm: 1145, incDeg: 35, count: 3456, approved: 0, inOrbit: 0, planes: 96, note: 'Filed shells at 30° and 40° (1,728 each), merged.' },
      { altKm: 1145, incDeg: 55, count: 3456, approved: 0, inOrbit: 0, planes: 96, note: 'Filed shells at 50° and 60° (1,728 each), merged.' },
    ],
    sources: [
      MCDOWELL_CONLIST,
      { label: 'SpaceMapper: Guowang filings GW-A59 (6,080) and GW-A2 (6,912)', url: 'https://spacemapper.cn/en-us/show/constellation/gw' },
      MALLAMA_COLE_2025,
    ],
  },
  {
    id: 'qianfan', name: 'Qianfan (Thousand Sails)', operator: 'Shanghai Spacesail Technologies', country: 'CN', purpose: 'broadband',
    color: [1.0, 0.70, 0.76],
    stdMag: {
      value: 5.24,
      note: 'Measured: mean 1000-km magnitude while satellites rose from 800 km to about 1,070 km.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    status: 'About 16,000 satellites in ITU filings. China publishes no licence, so only the 276 launched count as approved here.',
    shells: [
      { altKm: 1069, incDeg: 89, count: 1296, approved: 276, inOrbit: 276, planes: 16, note: 'First phase. 197 on station, 79 still rising (McDowell).' },
      { altKm: 1000, incDeg: 89, count: 14704, approved: 0, inOrbit: 0, note: 'Remaining filed satellites; McDowell places them in one near-polar layer, as we do.' },
    ],
    sources: [
      MCDOWELL_CONLIST,
      MALLAMA_COLE_2025,
      { label: 'Mallama et al. 2025, Qianfan brightness and tumbling (arXiv:2505.07194)', url: 'https://arxiv.org/abs/2505.07194' },
    ],
  },
  {
    id: 'honghu3', name: 'Honghu-3', operator: 'Shanghai Hongqing (LandSpace)', country: 'CN', purpose: 'broadband',
    color: [0.78, 0.58, 0.36],
    stdMag: {
      value: 5.5,
      note: 'Assumption: none built. Between the measured Chinese broadband satellites (Guowang 4.21, Qianfan 5.24) and Starlink.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [4.0, 7.0],
    status: 'ITU filing for 10,000 satellites in 160 planes (May 2024); no licence published and none launched.',
    shells: [
      { altKm: 345, incDeg: 46.5, count: 4000, approved: 0, inOrbit: 0, planes: 40, note: 'Filed shells 340 km/48° and 350 km/45°, merged.' },
      { altKm: 472.5, incDeg: 52.5, count: 3600, approved: 0, inOrbit: 0, planes: 72, note: 'Filed shells 470 km/50° and 475 km/55°, merged.' },
      { altKm: 545, incDeg: 60, count: 2400, approved: 0, inOrbit: 0, planes: 48, note: 'Filed shells 540 and 550 km at 60°, merged.' },
    ],
    sources: [
      MCDOWELL_CONLIST,
      { label: 'SpaceNews: Chinese firm files plans for 10,000-satellite constellation (May 2024)', url: 'https://spacenews.com/chinese-firm-files-plans-for-10000-satellite-constellation' },
    ],
  },
  {
    id: 'ctc', name: 'CTC-1 and CTC-2', operator: 'Institute of Radio Spectrum Utilization and Technological Innovation', country: 'CN', purpose: 'unstated (ITU filings)',
    color: [0.90, 0.36, 0.42],
    stdMag: {
      value: 5.5,
      note: 'Assumption: no satellite design published. Same central value as other unbuilt Chinese systems.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [4.0, 7.5],
    status: 'Two ITU filings of 96,714 satellites each (Dec 2025): 166,896 of them in low orbit. An ITU filing is not an approval; none licensed or launched.',
    shells: [
      { altKm: 450, incDeg: 52.5, count: 23658, approved: 0, inOrbit: 0, note: 'Both filings combined, 300-600 km band, inclined layers. McDowell lists inclinations 40-100° in 5° steps; we split at 70°.' },
      { altKm: 450, incDeg: 85, count: 18222, approved: 0, inOrbit: 0, note: '300-600 km band, steep layers (70-100°).' },
      { altKm: 450, incDeg: 97.5, count: 19436, approved: 0, inOrbit: 0, note: '300-600 km band, sun-synchronous layers (local times not known, so spread through the day).' },
      { altKm: 765, incDeg: 52.5, count: 17209, approved: 0, inOrbit: 0, note: '630-900 km band, inclined.' },
      { altKm: 765, incDeg: 85, count: 16671, approved: 0, inOrbit: 0, note: '630-900 km band, steep.' },
      { altKm: 765, incDeg: 98.3, count: 9360, approved: 0, inOrbit: 0, note: '630-900 km band, sun-synchronous.' },
      { altKm: 1015, incDeg: 52.5, count: 10860, approved: 0, inOrbit: 0, note: '930-1,100 km band, inclined.' },
      { altKm: 1015, incDeg: 89, count: 14820, approved: 0, inOrbit: 0, note: '930-1,100 km band, steep and sun-synchronous layers merged.' },
      { altKm: 1325, incDeg: 52.5, count: 23220, approved: 0, inOrbit: 0, note: '1,150-1,500 km band, inclined.' },
      { altKm: 1325, incDeg: 85, count: 13440, approved: 0, inOrbit: 0, note: '1,150-1,500 km band, steep. Not drawn: 25,800 medium-orbit and 732 elliptical-orbit satellites in the same filings.' },
    ],
    sources: [
      { label: 'McDowell constellation list: CTC1 and CTC2 layer by layer', url: 'https://planet4589.org/space/con/conlist.html' },
      { label: 'South China Morning Post: China applies to put 200,000 satellites in space', url: 'https://www.scmp.com/news/china/science/article/3339493/china-applies-put-200000-satellites-space-after-calling-starlink-crash-risk' },
      { label: 'CGTN: China files plans to deploy more than 200,000 satellites (12 Jan 2026)', url: 'https://news.cgtn.com/news/2026-01-12/China-files-plans-to-deploy-more-than-200-000-satellites-1JS4UHXu836/p.html' },
    ],
  },
  {
    id: 'cinnamon', name: 'Cinnamon-937', operator: 'Rwanda Space Agency (with E-Space)', country: 'RW', purpose: 'unstated (ITU filing)',
    color: [0.62, 0.52, 1.0],
    stdMag: {
      value: 6.5,
      note: 'Assumption: no satellite design published; E-Space plans small satellites.',
      source: 'https://planet4589.org/space/con/conlist.html',
    },
    stdMagRange: [5.0, 8.0],
    status: 'ITU filing by Rwanda for 327,320 satellites in 27 shells (Sept 2021). An ITU filing is not an approval; none licensed.',
    shells: [
      { altKm: 560, incDeg: 20, count: 63054, approved: 0, inOrbit: 0, planes: 180, note: 'Filed layers 550-584 km at 0-51°, split in two. Counts scaled from McDowell\'s layers (337,320) to the 327,320 Rwanda states.' },
      { altKm: 575, incDeg: 42, count: 63053, approved: 0, inOrbit: 0, planes: 180 },
      { altKm: 595, incDeg: 60, count: 62879, approved: 0, inOrbit: 0, planes: 180, note: 'Filed layers 588-617 km at 54-81°, split in two.' },
      { altKm: 610, incDeg: 75, count: 62879, approved: 0, inOrbit: 0, planes: 180 },
      { altKm: 629, incDeg: 91, count: 75455, approved: 0, inOrbit: 0, planes: 216, note: 'Filed layers 620-638 km at 84-98°.' },
    ],
    sources: [
      { label: 'McDowell constellation list: E-Space / Rwanda layers', url: 'https://planet4589.org/space/con/conlist.html' },
      { label: 'Space in Africa: Rwanda files for 27 orbital shells of 327,320 satellites (Oct 2021)', url: 'https://spaceinafrica.com/2021/10/14/rwanda-has-submitted-itu-filing-for-27-orbital-shells-of-327320-satellites/' },
      { label: 'Fourmilab: filing notes quoted (550-643.6 km, 12,960 per shell)', url: 'https://www.fourmilab.ch/scanalyzer/archives/2021/10/rwanda-files-to-launch-327320-satellite-constellation.html' },
    ],
  },
  {
    id: 'logos', name: 'Logos', operator: 'Logos Space Services', country: 'US', purpose: 'enterprise broadband',
    color: [0.30, 0.85, 0.85],
    stdMag: {
      value: 6.5,
      note: 'Assumption: none built. Typical of measured mitigated broadband satellites at 1000 km.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [5.0, 7.5],
    status: 'FCC-licensed for 4,178 satellites in seven shells, 860-925 km (Feb 2026); none launched.',
    shells: [
      { altKm: 895, incDeg: 30, count: 1575, approved: 1575, inOrbit: 0, planes: 38, note: 'Shells M-1 (925 km/28°) and M-3 (890 km/31°), merged.' },
      { altKm: 900, incDeg: 56, count: 960, approved: 960, inOrbit: 0, planes: 20 },
      { altKm: 860, incDeg: 46, count: 1250, approved: 1250, inOrbit: 0, planes: 25 },
      { altKm: 880, incDeg: 86, count: 209, approved: 209, inOrbit: 0, planes: 9, note: 'Shells P-1 (90°) and P-2 (85°), merged.' },
      { altKm: 870, incDeg: 67, count: 184, approved: 184, inOrbit: 0, planes: 8 },
    ],
    sources: [
      { label: 'Via Satellite: FCC approves Logos Space constellation (5 Feb 2026)', url: 'https://www.satellitetoday.com/connectivity/2026/02/05/fcc-approves-logos-space-enterprise-constellation-plans' },
      MCDOWELL_CONLIST,
    ],
  },
  {
    id: 'telesat', name: 'Telesat Lightspeed', operator: 'Telesat', country: 'CA', purpose: 'enterprise and government broadband',
    color: [0.66, 0.90, 0.30],
    stdMag: {
      value: 6.0,
      note: 'Assumption: none launched. Large (about 750 kg) satellites, so a little brighter than mitigated broadband satellites.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [4.5, 7.5],
    status: 'Filed for 300 (Telesat plans 198 first); the FCC granted US access for 117 in 2017 and its 1,671-satellite expansion request is unresolved. First launch slipped to 2027.',
    shells: [
      { altKm: 1335, incDeg: 72.9, count: 156, approved: 117, inOrbit: 0, planes: 13, note: 'Approved here: the 117 the FCC granted in 2017. Canada\'s own licence figure was not found.' },
      { altKm: 1325, incDeg: 48.9, count: 108, approved: 0, inOrbit: 0, planes: 6 },
      { altKm: 1315, incDeg: 31, count: 36, approved: 0, inOrbit: 0, planes: 4 },
    ],
    sources: [
      MCDOWELL_CONLIST,
      { label: 'Via Satellite: FCC approves Telesat LEO constellation over the US (Nov 2017)', url: 'https://www.satellitetoday.com/telecom/2017/11/07/fcc-approves-telesat-leo-constellation-us/' },
      { label: 'Telesat Form 20-F FY2024: 117 granted, 1,671 requested, milestone extension', url: 'https://www.sec.gov/Archives/edgar/data/0001845840/000101376225002971/ea0229780-01.htm' },
      { label: 'Satnews: Lightspeed service delayed to mid-2028 (31 Oct 2026)', url: 'https://satnews.com/2026/10/31/telesat-delays-lightspeed-constellation-service-to-mid-2028-following-pathfinder-software-delays/' },
    ],
  },
  {
    id: 'terawave', name: 'TeraWave', operator: 'Blue Origin', country: 'US', purpose: 'enterprise and government backbone',
    color: [0.52, 0.62, 1.0],
    stdMag: {
      value: 6.5,
      note: 'Assumption: none built.',
      source: 'https://www.satellitetoday.com/connectivity/2026/01/21/blue-origin-reveals-terawave-leo-meo-constellation-out-of-the-blue',
    },
    stdMagRange: [5.0, 7.5],
    status: 'FCC application (Jan 2026) for 5,280 low-orbit and 128 medium-orbit satellites; not approved; deployment planned from late 2027.',
    shells: [
      { altKm: 530, incDeg: 53, count: 5280, approved: 0, inOrbit: 0, planes: 72, note: 'Reported 520-540 km; inclinations not found, 53° is our assumption. The 128 medium-orbit satellites are not drawn.' },
    ],
    sources: [
      { label: 'Via Satellite: Blue Origin reveals TeraWave, 5,280 LEO and 128 MEO (21 Jan 2026)', url: 'https://www.satellitetoday.com/connectivity/2026/01/21/blue-origin-reveals-terawave-leo-meo-constellation-out-of-the-blue' },
      { label: 'Satnews: Blue Origin announces TeraWave (21 Jan 2026)', url: 'https://satnews.com/2026/01/21/blue-origin-announces-multi-orbit-terawave-megaconstellation-for-enterprise-and-government-markets/' },
    ],
  },
  {
    id: 'sunrise', name: 'Project Sunrise', operator: 'Blue Origin', country: 'US', purpose: 'orbital data centres',
    color: [1.0, 0.80, 0.55],
    stdMag: {
      value: 5.0,
      note: 'Assumption: none built, no design published. Same central value as Starmind (data-centre satellites need very large solar arrays).',
      source: 'https://docs.fcc.gov/public/attachments/DA-26-1273A1.pdf',
    },
    stdMagRange: [2.0, 7.0],
    status: 'FCC application (Mar 2026) for up to 51,600 satellites, sun-synchronous at 500-1,800 km; not approved; NASA has objected.',
    shells: [
      { altKm: 800, incDeg: 98.6, count: 17200, approved: 0, inOrbit: 0, planes: 26, ltanH: 6, ltanSpreadH: 2, note: 'Split of 51,600 into three bands is ours. Dawn-dusk planes assumed (not published).' },
      { altKm: 1150, incDeg: 100.3, count: 17200, approved: 0, inOrbit: 0, planes: 26, ltanH: 6, ltanSpreadH: 2 },
      { altKm: 1500, incDeg: 102.3, count: 17200, approved: 0, inOrbit: 0, planes: 26, ltanH: 6, ltanSpreadH: 2 },
    ],
    sources: [
      { label: "Tom's Hardware: Blue Origin's 51,600-satellite Project Sunrise, 500-1,800 km sun-synchronous", url: 'https://www.tomshardware.com/networking/jeff-bezos-blue-origin-reveals-51-600-satellite-space-data-center-plans-project-sunrise-will-operate-in-sun-synchronous-orbits-between-500-1-800km-in-altitude' },
      { label: 'Satnews: NASA objects to Project Sunrise (5 May 2026)', url: 'https://satnews.com/2026/05/05/nasa-objects-to-blue-origins-project-sunrise/' },
    ],
  },
  {
    id: 'starcloud', name: 'Starcloud', operator: 'Starcloud', country: 'US', purpose: 'orbital data centres',
    color: [1.0, 0.45, 0.85],
    stdMag: {
      value: 5.0,
      note: 'Assumption: none built at scale; 200 kW satellites, similar in size to Starmind.',
      source: 'https://www.advanced-television.com/2026/03/17/starcloud-wants-88000-satellites/',
    },
    stdMagRange: [2.0, 7.0],
    status: 'FCC application for up to 88,000 satellites, accepted for filing Mar 2026 (SAT-LOA-20260202-00073); not approved. One test satellite flies.',
    shells: [
      { altKm: 625, incDeg: 97.9, count: 29332, approved: 0, inOrbit: 0, planes: 2, ltanH: 6, ltanSpreadH: 0.5, note: 'Filed shells at 600 and 650 km, merged (one plane each). Dawn-dusk as reported; the node time is our assumption.' },
      { altKm: 725, incDeg: 98.3, count: 29332, approved: 0, inOrbit: 0, planes: 2, ltanH: 6, ltanSpreadH: 0.5, note: 'Filed shells at 700 and 750 km, merged.' },
      { altKm: 825, incDeg: 98.7, count: 29336, approved: 0, inOrbit: 0, planes: 2, ltanH: 6, ltanSpreadH: 0.5, note: 'Filed shells at 800 and 850 km, merged.' },
    ],
    sources: [
      MCDOWELL_CONLIST,
      { label: 'Advanced Television: Starcloud wants 88,000 satellites (17 Mar 2026)', url: 'https://www.advanced-television.com/2026/03/17/starcloud-wants-88000-satellites/' },
      { label: 'Secure World Foundation comments on the Starcloud application', url: 'https://www.swfound.org/publications-and-reports/swf-filing-comments-on-starclouds-orbital-data-center-application' },
    ],
  },
  {
    id: 'orbital-odc', name: 'Orbital (data centres)', operator: 'Orbital (Los Angeles start-up)', country: 'US', purpose: 'orbital data centres',
    color: [0.85, 0.75, 0.55],
    stdMag: {
      value: 5.0,
      note: 'Assumption: none built, no design published. Same central value as the other data-centre filings.',
      source: 'https://broadbandbreakfast.com/orbital-seeks-fcc-approval-for-100-000-satellite-data-center-constellation/',
    },
    stdMagRange: [2.0, 7.0],
    status: 'FCC application for up to 100,000 satellites (SAT-LOA-20260624-00251, 24 Jun 2026); not approved.',
    shells: [
      { altKm: 575, incDeg: 97.7, count: 50000, approved: 0, inOrbit: 0, planes: 4, ltanH: 6, ltanSpreadH: 1, note: 'McDowell lists eight sun-synchronous shells of 12,500 at 500-850 km, one plane each; we merge them in two. Dawn-dusk is our assumption.' },
      { altKm: 775, incDeg: 98.3, count: 50000, approved: 0, inOrbit: 0, planes: 4, ltanH: 6, ltanSpreadH: 1 },
    ],
    sources: [
      { label: 'Broadband Breakfast: Orbital seeks FCC approval for 100,000 satellites (Jun 2026)', url: 'https://broadbandbreakfast.com/orbital-seeks-fcc-approval-for-100-000-satellite-data-center-constellation/' },
      MCDOWELL_CONLIST,
    ],
  },
  {
    id: 'other-filed', name: 'Other filings over 1,000', operator: 'various', country: 'CN, US', purpose: 'broadband, phones and data',
    color: [0.58, 0.58, 0.64],
    stdMag: {
      value: 6.5,
      note: 'Assumption: mostly unbuilt; typical of measured broadband satellites.',
      source: 'https://arxiv.org/abs/2507.00107',
    },
    stdMagRange: [5.0, 8.0],
    status: 'Filed systems of 1,000 to 3,000 satellites: GalaxySpace Yinhe, China Mobile, Tianqi-3G, Globalstar C-3 and MeridSpace. None licensed, apart from 8 Yinhe test satellites China has launched.',
    shells: [
      { altKm: 511, incDeg: 63.5, count: 1004, approved: 8, inOrbit: 8, note: 'GalaxySpace Yinhe (CN), first layer of 1,000 plus 4 test satellites; 8 in orbit.' },
      { altKm: 1049, incDeg: 63.5, count: 1000, approved: 0, inOrbit: 0, note: 'GalaxySpace Yinhe, second layer.' },
      { altKm: 275, incDeg: 55, count: 1860, approved: 0, inOrbit: 0, note: 'China Mobile, layers at 251 and 300 km, merged.' },
      { altKm: 680, incDeg: 55, count: 660, approved: 0, inOrbit: 0, note: 'China Mobile, layers at 650 and 1,250 km, merged (its 144 medium-orbit satellites not drawn).' },
      { altKm: 800, incDeg: 50, count: 1132, approved: 0, inOrbit: 0, note: 'Tianqi-3G (CN), 12 layers 630-1,410 km at 30-101°, drawn as one.' },
      { altKm: 600, incDeg: 57, count: 1946, approved: 0, inOrbit: 0, note: 'Globalstar C-3 (US), pending at the FCC; layers 485-700 km, mostly 55°.' },
      { altKm: 830, incDeg: 55, count: 1190, approved: 0, inOrbit: 0, note: 'MeridSpace (US).' },
    ],
    sources: [
      MCDOWELL_CONLIST,
      { label: 'FCC DA 26-866: notes Globalstar\'s pending C-3 system', url: 'https://docs.fcc.gov/public/attachments/DA-26-866A1.pdf' },
    ],
  },
  {
    id: 'others', name: 'Everything else in orbit', operator: 'various', country: 'various', purpose: 'Earth observation, science, phones, military, tests',
    color: [0.86, 0.86, 0.86],
    stdMag: {
      value: 7.0,
      note: 'Assumption: a mix of mostly small satellites (cubesats to Iridium-sized).',
      source: 'https://planet4589.org/space/stats/active.html',
    },
    stdMagRange: [5.5, 8.5],
    status: 'Every other working satellite in low orbit (Iridium, Planet, Spire, Starshield, military, science): about 3,400.',
    shells: [
      { altKm: 550, incDeg: 97.5, count: 1500, approved: 1500, inOrbit: 1500, note: 'Sun-synchronous Earth-observation satellites at many local times. The split of the 3,404 between shells is ours.' },
      { altKm: 500, incDeg: 51.6, count: 700, approved: 700, inOrbit: 700, note: 'Small satellites released near the space station\'s orbit.' },
      { altKm: 600, incDeg: 72, count: 400, approved: 400, inOrbit: 400, note: 'Military constellations (Starshield at 70°, SDA at 81°).' },
      { altKm: 780, incDeg: 86.4, count: 250, approved: 250, inOrbit: 250, note: 'Iridium and other near-polar satellites.' },
      { altKm: 600, incDeg: 40, count: 294, approved: 294, inOrbit: 294, note: 'Other inclined satellites.' },
      { altKm: 1300, incDeg: 52, count: 260, approved: 260, inOrbit: 260, note: 'Upper low orbit (Globalstar at 1,414 km and others).' },
    ],
    sources: [
      { label: 'McDowell, active satellites: 16,274 working in low orbit, 11,177 of them Starlink (26 Nov 2026)', url: 'https://planet4589.org/space/stats/active.html' },
      MCDOWELL_CONLIST,
    ],
  },
];
