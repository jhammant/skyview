# Sources

Every number in `public/js/data/catalogue.js`, where it comes from and how sure we are.
All pages were read on **11 December 2026** unless a row says otherwise.
Judgement calls (how shells were merged or split, what "approved" means for China, the
brightness assumptions) are explained in [CATALOGUE-NOTES.md](CATALOGUE-NOTES.md).

Confidence:

- **High**: read in a primary document (regulator order, ITU-derived tracker table, peer-reviewed or
  preprint photometry table) and quoted directly.
- **Medium**: primary source not fully readable, or the figure comes from reputable trade press
  that quotes the filing; cross-checked where possible.
- **Low**: single secondary source, or our own estimate.

## Shared sources

| Short name | What it gives | URL |
|---|---|---|
| McDowell conlist | Filed shells (height, inclination, planes, planned) and satellites on and off station for every constellation below except Starlink detail and AST; page updated 8 Dec 2026 | <https://planet4589.org/space/con/conlist.html> |
| McDowell Starlink | Starlink launched, in orbit, working, by shell; updated 8 Dec 2026 | <https://planet4589.org/space/con/star/stats.html> |
| McDowell active | Active satellites by orbit: 14,770 in lower and 1,504 in upper low orbit, 11,177 of them Starlink; dated 26 Nov 2026 | <https://planet4589.org/space/stats/active.html> |
| Mallama & Cole 2025 | Table 1: mean apparent and 1000-km magnitudes for Starlink, BlueBird, Qianfan, Guowang, OneWeb | <https://arxiv.org/abs/2507.00107> |

"In orbit" from McDowell's list is *on station + off station* (satellites still rising or being
lowered are up there and visible). His "launched" column also counts satellites that have come
down, so it is not used.

## Starlink (`starlink`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| In orbit | 11,171 (53°: 5,029 + 52 V3; 43°: 3,599; 70°: 977; 97°: 1,514) | McDowell Starlink, summary and shell tables | High |
| Direct-to-cell in orbit | 309 at 53°, 327 at 43° | McDowell Starlink (V2 Mini DTC shells 1 and 2) | High |
| Gen1 licensed | 4,408 (550/53 1,584; 540/53.2 1,584; 570/70 720; 560/97.6 348 + 172) | FCC 21-48, 27 Apr 2021, <https://docs.fcc.gov/public/attachments/FCC-21-48A1.pdf> | High |
| Gen2 filed | 29,988 in nine shells (340/53 5,280; 345/46 5,280; 350/38 5,280; 360/96.9 3,600; 525/53, 530/43, 535/33 3,360 each; 604/148 144; 614/115.7 324) | FCC 22-91, 1 Dec 2022, <https://docs.fcc.gov/public/attachments/FCC-22-91A1.pdf> | High |
| Gen2 licensed | 15,000 (7,500 in Dec 2022, 7,500 on 9 Jan 2026); 14,988 deferred | FCC DA 26-36, <https://docs.fcc.gov/public/attachments/DA-26-36A1.pdf> | High |
| Licensed shell heights | 340/53, 345/48, 350/38, 355/43, 360/96.9, 365/28-32, 475/28-32, 480/53, 485/43; 525/530/535 lowered to 480/485/475 | FCC DA 26-36 | High |
| Lowering 550 km to 480 km in 2026 | about 4,400 satellites | Space.com, <https://www.space.com/space-exploration/satellites/spacex-lowering-orbits-of-4-400-starlink-satellites-for-safetys-sake> | High (announcement); medium (progress: last figure found is March 2026) |
| Brightness, Mini at 450/485 km | 1000-km mean 7.15 | Mallama & Cole 2025, Table 1 | High |
| Brightness, Mini direct-to-cell | 1000-km mean 6.47 | Mallama & Cole 2025, Table 1; Mallama et al. 2025, <https://arxiv.org/abs/2502.03651> | High |
| Brightness, V1.0 / VisorSat / V1.5 / Mini at 550 | 5.89 / 7.21 / 6.34 / 7.22 | Mallama & Cole 2025, Table 1 | High |

Cross-checks: AeroCorner (citing McDowell) gives 11,188 in orbit on 28 Nov 2026; KeepTrack gives
11,131 for October 2026. Both are within 0.5% of the figure used.

## Starlink Mobile (`starlink-mobile`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Licensed | 15,000 (all that was requested) | FCC DA 26-1078, 6 Oct 2026, <https://docs.fcc.gov/public/attachments/DA-26-1078A1.pdf> | High |
| Shells | 335/26, 334/32, 333/38, 331/48, 330/53, 329/60, 328/69, 327/76, 326/96.87 | FCC DA 26-1078, grant table | High |
| Per-shell counts | not published; split evenly | our assumption | Low |
| Brightness | 6.5, range 5.0-7.5 | assumption from today's direct-to-cell satellites (6.47) | Low |
| Trade press check | 15,000, 326-335 km | Via Satellite, <https://www.satellitetoday.com/connectivity/2026/10/07/fcc-grants-spaceX-approval-for-15000-direct-to-device-satellites-in-mss-spectrum/> | High |

## Starmind (`starmind`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Licensed | 1,000,000 | FCC DA 26-1273, 25 Nov 2026, <https://docs.fcc.gov/public/attachments/DA-26-1273A1.pdf>; FCC news release <https://docs.fcc.gov/public/attachments/DOC-427572A1.txt> | High |
| Shells | 550-568 km at 26-32°; 565-585 at 97.7°; 686-718 at 30°; 707-744 at 97.2°; 946-978 at 30°; 967-1,002 at 99.4° | FCC DA 26-1273, grant cover page | High |
| Milestones | 1 by 25 Nov 2033, 10% by 25 Nov 2035, 50% by 25 Nov 2038, all by 25 Nov 2040 | FCC DA 26-1273, condition 10 | High |
| Astronomy | SpaceX commits to coordinate with NSF; no further optical conditions; no magnitude limit | FCC DA 26-1273, paragraphs 16-17 | High |
| Per-shell counts | not in the order; McDowell's reading of the filing: 99,900 / 99,980 / 249,750 / 244,860 / 249,750 / 253,880 (1,198,120), with 2 planes per sun-synchronous sub-shell and 30 per inclined sub-shell; scaled to 1,000,000 | McDowell conlist (SpaceX Starmind / SXODC) | Medium |
| Sun-synchronous local time | not published; dawn-dusk assumed | SpaceX's "near-constant solar power", via GeekWire <https://www.geekwire.com/2026/spacex-fcc-million-data-center-satellites/> and Satnews <https://satnews.com/2026/01/31/spacex-files-fcc-application-for-million-satellite-orbital-data-center/> | Low (assumption) |
| Size | 75 m wingspan, 30 m tall, about 250 kW | Spaceflight Now, <https://spaceflightnow.com/2026/11/26/fcc-green-lights-spacexs-plan-to-launch-1-million-starmind-data-center-satellites/> | Medium |
| Array and radiator | 210 kW array at 250 W/m² (about 840 m²), 160 m² radiator | Wikipedia, <https://en.wikipedia.org/wiki/Starmind_(satellite)> (cites Data Center Dynamics) | Medium |
| Brightness | 5.0, range 2.0-7.0 | our estimate; derivation in CATALOGUE-NOTES.md | Low (assumption) |

## Amazon Leo (`leo`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Gen1 licensed | 3,232 (590/33 784, 610/42 1,292, 630/51.9 1,156) | McDowell conlist (KP1); FCC DA 26-553 restates the 3,232 milestone | High |
| Gen2 and polar licensed | 3,212 + 1,292 = 4,504 (590/33 780, 610/42 1,280, 630/51.9 1,152, 600/82 152, 620/66 800, 650/80 340) | FCC DA 26-553, 5 Jun 2026, <https://docs.fcc.gov/public/attachments/DA-26-553A1.pdf> (counts); McDowell conlist (KP2, shells) | High |
| Direct-to-device filed | 5,105 at 510-580 km, "various inclinations" | FCC DA 26-866, 18 Aug 2026, <https://docs.fcc.gov/public/attachments/DA-26-866A1.pdf> | High (count); low (our 53°) |
| In orbit | 428 (383 on station, 45 rising) | McDowell conlist | High |
| Brightness | 1000-km mean 6.83 at operational height (1,086 observations) | Mallama et al. 2026, Table 2, <https://arxiv.org/abs/2601.07708> | High |

## AST SpaceMobile (`ast`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Licensed | 248: 5 at 515-520/53, 22 at 520-530/53, 1 at 460/50, 192 at 685-690/53, 28 at 680-685/98.13 | FCC DA 26-391, 21 Apr 2026, <https://docs.fcc.gov/public/attachments/DA-26-391A1.pdf> | High |
| In orbit | 12 BlueBirds (1-6, 8-13; BlueBird 7 lost to a New Glenn under-performance) | GCN, Aug 2026, <https://gcn.com/ast-spacemobile-puts-bluebird-satellites-orbit/20493/> | Medium (no later launch found; not cross-checked with McDowell) |
| Brightness, Block 1 | 1000-km mean 3.77 | Mallama & Cole 2025, Table 1 | High |
| Brightness, Block 2 | BlueBird 6 mean apparent 3.85 vs 3.30 for Block 1 (0.55 fainter) | <https://arxiv.org/abs/2608.23668> (abstract) | Medium |

## OneWeb (`oneweb`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Licensed | 720 "authorized by the United Kingdom", 18 near-polar planes at about 1,200 km | FCC 17-77, 23 Jun 2017, <https://transition.fcc.gov/Daily_Releases/Daily_Business/2017/db0623/FCC-17-77A1.pdf> | High |
| Second generation filed | 6,372 (1,764 at 87.9°, 2,304 at 55°, 2,304 at 40°, all 1,200 km) | Via Satellite, Jan 2021, <https://www.satellitetoday.com/broadband/2021/01/14/oneweb-adjusts-target-constellation-size-down-to-7000-satellites/>; FCC DA 22-970 partial grant, rest deferred, <https://docs.fcc.gov/public/attachments/DA-22-970A1_Rcd.pdf> | Medium |
| In orbit | 686 (669 on station, 17 off) | McDowell conlist | High |
| Brightness | 1000-km mean 7.05 | Mallama 2022, <https://arxiv.org/abs/2203.05513>; Mallama & Cole 2025, Table 1 | High |

## Guowang (`guowang`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | GW: 590/84 480, 600/50 2,000, 508/60 3,600, 1,145 km at 30/40/50/60° 1,728 each (12,992); plus XW layers at 1,110 and 1,168 km/86.5° (960) | McDowell conlist; SpaceMapper <https://spacemapper.cn/en-us/show/constellation/gw> (6,080 + 6,912) | High |
| In orbit | 283 (236 on station, 47 rising) | McDowell conlist (Xingwang XW) | High |
| Brightness | 1000-km mean 4.21 (at mean height 1,053 km) | Mallama & Cole 2025, Table 1 | High |

## Qianfan (`qianfan`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 1,296 at 1,069 km/89° (16 planes) + 14,703 at 1,000 km/89° + 1 test (16,000) | McDowell conlist | Medium (reports say "about 14,000" or "over 15,000") |
| In orbit | 276 (197 on station, 79 rising) | McDowell conlist | High |
| Brightness | 1000-km mean 5.24 (at mean height 955 km) | Mallama & Cole 2025, Table 1; Mallama et al. 2025, <https://arxiv.org/abs/2505.07194> | High |

## Honghu-3 (`honghu3`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 10,000 in 160 planes: 340/48 2,000, 350/45 2,000, 470/50 1,800, 475/55 1,800, 540/60 1,200, 550/60 1,200 | McDowell conlist; SpaceNews <https://spacenews.com/chinese-firm-files-plans-for-10000-satellite-constellation> | High (count), medium (shells) |
| Brightness | 5.5, range 4.0-7.0 | assumption | Low |

## CTC-1 and CTC-2 (`ctc`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 96,714 each, filed late Dec 2025 by the Institute of Radio Spectrum Utilization and Technological Innovation | SCMP <https://www.scmp.com/news/china/science/article/3339493/china-applies-put-200000-satellites-space-after-calling-starlink-crash-risk>; CGTN <https://news.cgtn.com/news/2026-01-12/China-files-plans-to-deploy-more-than-200-000-satellites-1JS4UHXu836/p.html> | High |
| Layers (per filing) | LEO-A 54,240 (300-1,500 km, 40-100°), LEO-B 12,440, SSO 16,768, elliptical 366, MEO 12,900 | McDowell conlist (CTC2 complete; CTC1 rows 1-407 not read, same totals) | Medium |
| Low-orbit total drawn | 2 x 83,448 = 166,896 | our arithmetic from the layers | Medium |
| Brightness | 5.5, range 4.0-7.5 | assumption | Low |

## Cinnamon-937 (`cinnamon`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 327,320 in 27 shells, 550-643.6 km, filed by Rwanda Sept 2021 | Space in Africa <https://spaceinafrica.com/2021/10/14/rwanda-has-submitted-itu-filing-for-27-orbital-shells-of-327320-satellites/>; Fourmilab (filing notes) <https://www.fourmilab.ch/scanalyzer/archives/2021/10/rwanda-files-to-launch-327320-satellite-constellation.html> | High (stated total) |
| Layers | 550-584 km at 0-51° 129,960; 588-617 at 54-81° 129,600; 620-638 at 84-98° 77,760 (337,320) | McDowell conlist (E-Space) | Medium |
| Brightness | 6.5, range 5.0-8.0 | assumption | Low |

## Logos (`logos`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Licensed | 4,178 (FCC, Feb 2026; originally filed as 3,960) | Via Satellite <https://www.satellitetoday.com/connectivity/2026/02/05/fcc-approves-logos-space-enterprise-constellation-plans> | High |
| Shells | 925/28 325, 900/56 960, 890/31 1,250, 860/46 1,250, 880/90 25, 880/85 184, 870/67 184 | McDowell conlist | High |
| Brightness | 6.5, range 5.0-7.5 | assumption | Low |

## Telesat Lightspeed (`telesat`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed design | 300: 1,335/72.9 156, 1,325/48.9 108, 1,315/31 36 | McDowell conlist | Medium |
| US grant | 117 (2017); 1,671 requested in 2020, not resolved in what we found | Via Satellite 2017 <https://www.satellitetoday.com/telecom/2017/11/07/fcc-approves-telesat-leo-constellation-us/>; Telesat 20-F FY2024 <https://www.sec.gov/Archives/edgar/data/0001845840/000101376225002971/ea0229780-01.htm> | Medium |
| Canadian licence | not found | | none |
| Schedule | service mid-2028, first launches 2027 | Satnews 31 Oct 2026 <https://satnews.com/2026/10/31/telesat-delays-lightspeed-constellation-service-to-mid-2028-following-pathfinder-software-delays/> | Medium |
| Brightness | 6.0, range 4.5-7.5 | assumption | Low |

## TeraWave (`terawave`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 5,280 low orbit + 128 medium orbit (5,408), filed 21 Jan 2026 | Via Satellite <https://www.satellitetoday.com/connectivity/2026/01/21/blue-origin-reveals-terawave-leo-meo-constellation-out-of-the-blue>; Satnews <https://satnews.com/2026/01/21/blue-origin-announces-multi-orbit-terawave-megaconstellation-for-enterprise-and-government-markets/> | High (count) |
| Height | 520-540 km | search summary of the FCC filing; not read in the filing itself | Low |
| Inclination | not found; 53° assumed | assumption | Low |

## Project Sunrise (`sunrise`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | up to 51,600, sun-synchronous, 500-1,800 km, inclinations 97-104°, 300-1,000 per plane (Mar 2026) | Tom's Hardware <https://www.tomshardware.com/networking/jeff-bezos-blue-origin-reveals-51-600-satellite-space-data-center-plans-project-sunrise-will-operate-in-sun-synchronous-orbits-between-500-1-800km-in-altitude>; NASA objection, Satnews <https://satnews.com/2026/05/05/nasa-objects-to-blue-origins-project-sunrise/> | Medium |
| Brightness | 5.0, range 2.0-7.0 | assumption | Low |

## Starcloud (`starcloud`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | 88,000 in six sun-synchronous shells of 14,666-14,670, 600-850 km, one plane each | McDowell conlist; Advanced Television <https://www.advanced-television.com/2026/03/17/starcloud-wants-88000-satellites/> | High (count), medium (shells) |
| File number | SAT-LOA-20260202-00073 | Secure World Foundation <https://www.swfound.org/publications-and-reports/swf-filing-comments-on-starclouds-orbital-data-center-application> | High |
| Dawn-dusk | reported by one aggregator | | Low |

## Orbital (`orbital-odc`)

| Figure | Value | Source | Confidence |
|---|---|---|---|
| Filed | up to 100,000, filed 24 Jun 2026, SAT-LOA-20260624-00251 | Broadband Breakfast <https://broadbandbreakfast.com/orbital-seeks-fcc-approval-for-100-000-satellite-data-center-constellation/> | High |
| Shells | eight sun-synchronous shells of 12,500, 500-850 km, one plane each | McDowell conlist (ORBODC) | Medium |

## Other filings over 1,000 (`other-filed`)

All from McDowell conlist: GalaxySpace Yinhe 2,004 (511 and 1,049 km at 63.5°, 8 in orbit);
China Mobile 2,664 (2,520 in low orbit at 251-1,250 km, 55°); Tianqi-3G 1,132 (630-1,410 km);
Globalstar C-3 1,946 (485-700 km, also noted as pending in FCC DA 26-866); MeridSpace 1,190
(830 km, 55°). Confidence: medium (counts), low (our merged shells).

## Everything else in orbit (`others`)

16,274 active in low orbit (14,770 + 1,504) minus 11,177 Starlink (McDowell active, 26 Nov 2026)
leaves 5,097; minus the 1,693 already counted above (OneWeb 686, Amazon Leo 428, Guowang 283,
Qianfan 276, AST 12, Yinhe 8) leaves **3,404**. Confidence: medium for the total (dates differ by
two weeks); the split into six shells is ours (low).
