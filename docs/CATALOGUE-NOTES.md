# Catalogue notes

How the numbers in `public/js/data/catalogue.js` were turned from sources into shells, and every
place where we had to choose. Sources for each figure are in [SOURCES.md](SOURCES.md).
Catalogue date: 11 December 2026.

## The three counts

- **In orbit** (`inOrbit`): satellites up there now, whether on station, still rising or being
  lowered for disposal (they reflect sunlight either way). Mostly from Jonathan McDowell's
  tables, 26 Nov to 8 Dec 2026.
- **Approved** (`approved`): satellites the operator's own national regulator has licensed. For US
  systems that is the FCC; for OneWeb the UK (as recorded in the FCC's 2017 order granting it US
  access). Deferred parts of an application are *not* approved.
- **Filed** (`count`): everything applied for, at a national regulator or the ITU. The page shows
  "filed but not approved" as `count - approved`.

An ITU filing is never treated as approval. It reserves a place in the queue for spectrum
coordination; it does not license anyone to launch.

### What "approved" means for Chinese systems

China does not publish licences for constellations. Its ITU filings are made by the state, and
Guowang's operator is a state company set up to build it, so one could argue the whole of
Guowang (12,992) is state-approved. We do not, because nothing public says how many satellites
are authorised. Our rule: **for Chinese systems, only satellites the state has actually let launch
count as approved.** Today that is 283 for Guowang, 276 for Qianfan and 8 for Yinhe; Honghu-3 and
CTC have none. The effect on the totals: had Guowang and Qianfan (all phases) counted as approved,
the approved total would be about 29,400 higher (about 3% more), which does not change the picture
that Starmind dominates it.

## Where the counts disagree between sources

| Item | Disagreement | What we used |
|---|---|---|
| Starlink in orbit | McDowell 11,171 (8 Dec); AeroCorner citing McDowell 11,188 (28 Nov); KeepTrack 11,131 (Oct) | McDowell 8 Dec, the most recent primary table |
| Amazon Leo total | 7,727 (Total Telecom), 7,736 (SpaceNews, McDowell) | 7,736 = 3,232 + 4,504, the sum of the two FCC grants |
| Amazon Leo in orbit | "more than 400" (Amazon), 432 operational (Wikipedia), 428 up (McDowell) | McDowell |
| Guowang size | 12,992 in most reports; McDowell's group total 13,952 adds the 960-satellite XW layers where the satellites actually fly | 13,952 filed, to include the layers being populated; see the shell note |
| Qianfan size | "about 14,000", "over 15,000", McDowell 16,000 | McDowell 16,000 |
| Cinnamon-937 | Rwanda states 327,320; the filing's own notes (26 shells of 12,960 plus one of 360) add up to 337,320, as does McDowell | 327,320, the stated total (the lower figure), with McDowell's layers scaled down by 3% |
| Logos | filed 3,960 (2024); licensed 4,178 after an amendment | 4,178 for both filed and approved |
| Telesat | 198 (Telesat), 225 (Janes), 300 (McDowell's filed shells), 1,671 (2020 FCC request) | 300 filed, 117 approved (the 2017 US grant); Canada's licence number not found |
| Starmind filed | "up to 1,000,000" applied for; McDowell's shell-by-shell reading of the filing sums to 1,198,120 | 1,000,000 filed and approved; McDowell's shells only set the proportions |
| Starmind 50% milestone | one aggregator says 50% by 2033 | the order: 50% by 25 Nov 2038 |
| Starlink Mobile shells | 326-335 km reported by one outlet | confirmed in the order (DA 26-1078) |

## Shell modelling

Shells are circular orbits at one height and inclination. To stay within the 96-shell limit we
merge neighbouring shells and draw thick shells at their mid-height. Each merge is described in the
shell's `note`. 92 shells are used.

### Starlink

The FCC fixes the *totals* (4,408 Gen1 + 15,000 Gen2 licensed; 4,408 + 29,988 filed) but SpaceX moves
satellites between shells and licences, and the FCC does not publish a per-shell split of the 15,000.
So the per-shell `approved` split is ours, chosen so that every satellite in orbit sits in a shell
with its real inclination and close to its real height, and the totals match the orders exactly:

- 53° shell drawn at 480 km: Gen1 53° shells (3,168) and Gen2 525 km/53° (3,360) merged, because
  SpaceX moved its ~550 km satellites to ~480 km during 2026. It holds 4,720 of today's satellites,
  including about 940 older Gen1 satellites McDowell lists as out of the constellation or being
  disposed of.
- 70° and 97.6° shells: today 977 and 1,514 satellites fly there, more than the Gen1 licence's 720
  and 520 slots. We moved 280 and 1,080 slots from the filed 3,600-satellite Gen2 polar shell to cover
  them. The 70° figure includes about 340 retiring V1.5s.
- Direct-to-cell satellites (309 at 53°, 327 at 43°) sit in the 340 km and 355 km shells, at about
  their real height. The 52 V3 satellites still rising are also in the 340 km shell.
- Heights of the 70° and 97.6° satellites today are taken as their licensed 570 and 560 km; we found
  no report that these were lowered too.
- The shells above 600 km (604 km/148°, 614 km/115.7°) are filed and deferred, so `approved` is 0.

### Starmind

- Six licensed shells, each drawn at its mid-height (550-568 km at 26-32° is drawn at 559 km, 29°).
- The order gives no per-shell numbers. McDowell's reading of the filing gives the relative sizes
  (about 8% / 8% / 21% / 20% / 21% / 21%), which we scale to exactly 1,000,000.
- **Sun-synchronous local time: assumption.** Nothing published states the local time of the
  sun-synchronous planes. SpaceX describes the system as getting "near-constant solar power", which
  in a sun-synchronous orbit means a dawn-dusk orbit (planes along the day-night line), and
  McDowell's reading of the filing has only two planes per sun-synchronous sub-shell. We use
  `ltanH: 6` (ascending node at 06:00 local time) with the planes spread over one hour. This matters a
  great deal for the view from the ground: dawn-dusk satellites are in sunlight all night long in
  summer at mid and high latitudes. A reader can judge the effect by comparing with the 30° shells,
  which are not sun-synchronous.

### Other sun-synchronous shells

- Starcloud, Orbital and Project Sunrise are data-centre filings described as sun-synchronous for
  power. Starcloud is reported as dawn-dusk; for Orbital and Sunrise it is our assumption. All three
  use `ltanH: 6`.
- Sun-synchronous layers of CTC and the Earth-observation satellites in "Everything else" have no
  published local time, so we leave `ltanH` out: their planes then sit at all local times, and J2
  still turns them with the Sun.

### CTC-1 and CTC-2

Both filings are huge lists of thin shells (683 layers each). We drew only the low-orbit part
(166,896 of 193,428): 25,800 medium-orbit and 732 elliptical-orbit satellites are outside what the
site draws. Low-orbit layers are grouped into four height bands (about 450, 765, 1,015 and 1,325 km)
and, within each, into inclined (40-65°, drawn at 52.5°), steep (70-100°, drawn at 85°) and
sun-synchronous groups. We read the CTC2 table in full; for CTC1 we read rows 408-683 and its totals,
which match CTC2, and assumed the rest has the same structure.

### Assumed inclinations

Where a filing gives no inclination we chose one and say so in the shell note: Amazon Leo's
direct-to-device system (53°), TeraWave (53°), and the merged bands of Cinnamon-937 and CTC.

### Everything else in orbit

About 3,404 working satellites in low orbit belong to none of the systems above (Iridium, Planet,
Spire, Jilin-1, Starshield, the Space Development Agency, science and test satellites). We spread
them over six typical shells. The total is derived in SOURCES.md; the split is ours.

### Left out

- Medium-orbit layers (OneWeb's 1,280 V-band satellites, TeraWave's 128, CTC's 25,800, China
  Mobile's 144): not low orbit.
- McDowell also lists a 5,940-satellite system called "GSN" whose operator we could not identify,
  and the US Space Force's planned 2,000-satellite SDN network (military; no civil licence applies).
  Neither is drawn.

## Brightness

`stdMag` is the brightness of one satellite seen from 1,000 km away, half lit (phase angle 90°).

### Measured values

The measured values come from Mallama and colleagues (IAU CPS). Their "1000-km magnitude" is each
observation corrected to 1,000 km by the inverse-square law and then averaged. It is **not**
corrected to a 90° phase angle: it is an average over the phase angles at which the satellites were
seen (mostly at twilight, typically 60-120°). We use it as the 90° value without conversion and
estimate the error from this at up to about half a magnitude. Values used:

| Constellation | stdMag | Measured as |
|---|---|---|
| Starlink | 7.15 (Mini, 450-485 km); 6.47 for the direct-to-cell shells; 6.85 for the 53° and 70° shells, which mix Gen1 (6.34 for V1.5, 7.21 VisorSat, 5.89 V1.0) and Minis; 7.05 for the polar shell (mostly Minis) | Mallama & Cole 2025, Table 1 (mixed shells: our average weighted by satellite count) |
| Amazon Leo | 6.83 | Mallama et al. 2026, at operational height |
| AST SpaceMobile | 4.3; 4.0 for the shell holding today's mix | Block 1: 3.77; Block 2 0.55 fainter |
| OneWeb | 7.05 | Mallama 2022 |
| Guowang | 4.21 | measured while rising, mean height 1,053 km |
| Qianfan | 5.24 | measured while rising, mean height 955 km; some tumble |

Guowang and Qianfan were measured during orbit raising; satellites in their final attitude may be
fainter.

### Assumed values (satellites that do not exist yet)

Each of these has `stdMagRange` so the page can offer a slider, and the note says it is an
assumption.

**Starmind (5.0, range 2.0-7.0).** The licence sets no brightness limit; SpaceX only commits to
coordinate with the National Science Foundation. Size is the best guide we have:

- A Starmind satellite carries a 210 kW solar array at an assumed 250 W/m², about 840 m², plus a
  160 m² radiator: about 1,000 m² in all (75 m wingspan).
- A Starlink V2 Mini has about 116 m² (two wings of roughly 52.5 m² and the bus; widely reported,
  not from a primary SpaceX document) and measures 7.22 at 1,000 km.
- Same surfaces, 8.6 times the area: 7.22 - 2.5 log10(8.6) = about 4.9. We round to **5.0**.
- **Bright end (2.0)**: unmitigated surfaces like the first Starlinks (V1.0: 5.89 for about 27 m²),
  scaled to 1,000 m², give about 2.0.
- **Faint end (7.0)**: brightness mitigation good enough to cancel the extra size entirely, i.e. as
  faint as today's Starlinks.

Orientation matters and is not modelled: in a dawn-dusk orbit the arrays face the Sun, so an observer
on the night side mostly sees their backs or edges. That could make the satellites fainter than the
area scaling suggests, or, when reflections line up, much brighter.

**Other data-centre filings (Project Sunrise, Starcloud, Orbital): 5.0, range 2.0-7.0.** No designs
published; Starcloud describes 200 kW satellites, similar to Starmind. Same reasoning.

**Starlink Mobile (6.5, range 5.0-7.5)**: today's direct-to-cell satellites measure 6.47; the next
generation may be bigger.

**Honghu-3 and CTC (5.5)**: between the two measured Chinese broadband designs (Guowang 4.21,
Qianfan 5.24) and Starlink. **Logos, TeraWave, Cinnamon-937, other filings (6.5)**: typical of
mitigated broadband satellites. **Telesat (6.0)**: large satellites, no measurements yet.
**Everything else (7.0)**: mostly small satellites; Iridium-sized ones are brighter.

## Colours

Each constellation has its own colour. The eight most often on screen together (Starlink, Starlink
Mobile, Starmind, Amazon Leo, AST, OneWeb, Guowang, Qianfan) are at least 15 ΔE (CIELAB) apart from
each other for normal vision and under simulated protanopia, deuteranopia and tritanopia (Machado
et al. 2009, full severity). Every colour has a contrast of at least 4.5:1 against the page
background. `tests/catalogue.test.mjs` checks both.

## Things that will go out of date first

- In-orbit counts: Starlink adds about 100 a week; Amazon Leo, Guowang and Qianfan launch every few
  weeks. Refresh from McDowell's tables.
- Pending FCC decisions: the rest of Starlink Gen2 (14,988), Amazon Leo's direct-to-device system,
  TeraWave, Project Sunrise, Starcloud, Orbital, Globalstar C-3, Telesat's expansion, OneWeb's second
  generation.
- Starmind's per-shell split and local times, if SpaceX or the FCC publish them.
