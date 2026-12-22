# Skyview

An interactive simulation of low-Earth-orbit satellite constellations: the globe from above, and the sky from the
ground, anywhere on Earth at any time. Move one slider from the satellites in orbit today, to everything regulators
have approved, to everything that has been filed, and see what changes overhead.

Live at <https://skyview.hammantlabs.com>.

![Skyview: the globe and the sky from the ground](docs/screenshot.png)

Every satellite is drawn, not a sample: well over a million points at the "everything approved" stage. The page counts
exactly how many are above your horizon, how many are in sunlight, and how many are bright enough to see with the
unaided eye, and sets that beside the number of stars you could see in the same sky.

The numbers and the physics aim to be neutral. Skyview does not argue for or against any constellation; it shows what
has been licensed and asked for, and leaves the judgement to you.

## Run it

It is a static site with no build step and no dependencies to install.

```bash
npm run serve   # serves public/ at http://localhost:4170
npm test        # node's built-in test runner, no packages needed
```

Any static file server pointed at `public/` works. The views need a browser with WebGL2.

There is also an end-to-end check that drives the real page in a headless Chromium (no window opens; it uses the
`chrome-headless-shell` that Playwright installs). With the site served on port 4170:

```bash
node tools/cdp.mjs "$PWD/tools/e2e.mjs"
# or against another address:
SKYVIEW_URL=http://127.0.0.1:4173/ node tools/cdp.mjs "$PWD/tools/e2e.mjs"
```

## How it works

- **Orbits.** Each constellation is a set of shells (one altitude and inclination each). Satellites sit on circular
  orbits spread over evenly spaced planes, Walker style. Planes drift with the J2 precession that the Earth's
  equatorial bulge causes; sun-synchronous shells keep fixed local times instead.
- **On the GPU.** Each satellite is four numbers. A vertex shader works out every position each frame from a few
  per-shell angles that the CPU computes in double precision, so a million points stay smooth and nothing drifts.
- **Sunlight.** The Sun's position comes from the Astronomical Almanac's low-precision formulae. The Earth's shadow is
  a cylinder.
- **Brightness.** Each constellation has a standard magnitude (brightness at 1,000 km, half lit). Apparent magnitude
  follows distance, the phase angle (diffuse-sphere model) and atmospheric extinction. For satellites not yet built
  the standard magnitude is an assumption you can change on the page.
- **The Moon.** Its position and phase come from the Astronomical Almanac's low-precision series (about 0.3°), with
  parallax. Moonlight brightens the sky following Krisciunas & Schaefer (1991), evaluated overhead.
- **What the eye can see.** A twilight curve gives the faintest visible star as the Sun sets, capped by how dark the
  site is and lowered by moonlight. Star counts come from the Yale Bright Star Catalogue.
- **Startup and counting.** The controls use shell totals while a Web Worker builds the fleet. The worker sends a
  copy to the views and counts every active satellite about twice a second. If workers are unavailable, the page
  builds the fleet in small batches.

The method page (`public/about/`, live at <https://skyview.hammantlabs.com/about/>) explains each step in more detail
and lists every shell.

## Code layout

```text
public/
  index.html, css/, favicon.svg   the page
  about/                          method and sources page
  js/core/                        time, Sun, orbits, brightness, shared state (tested in tests/core.test.mjs)
  js/data/catalogue.js            the constellations: shells, counts, brightness, sources
  js/views/                       the globe and sky views (three.js, vendored in public/vendor/)
  js/ui/                          controls, live numbers, the shareable link (tested in tests/ui.test.mjs)
  js/workers/counts.js            builds the fleet and counts what is overhead off the main thread
```

The scene lives in the URL hash, so a copied link opens the same place, time, satellites, settings and sky framing.
It keeps the direction on screen even if Skyview chose it automatically and you later changed the time.
Choosing another place turns the view back to that place's default direction.
The "Try these skies" links use the same format, with their instants found by the sunset and Moon finders.

If the star catalogue or Earth textures fail to load, the affected view shows a Retry button. The warning stays
visible until the missing layer is restored.

## Where the numbers come from

Every count, altitude and brightness in `public/js/data/catalogue.js` is sourced. The sources, with notes on each
figure, are in [`docs/SOURCES.md`](docs/SOURCES.md), and the method page lists them per constellation. Corrections are
welcome as issues.

## Limitations

- Today's satellites are placed on their licensed shells, not from live tracking data, so the pattern and numbers
  are realistic but no dot is a specific real satellite.
- Orbits are circular and the Earth is a sphere. No launches in progress, orbit raising or de-orbiting.
- Brightness uses a smooth-sphere model. Real satellites flare and glint and vary with how they are turned; those
  effects are not modelled.
- Moonlight is worked out for the sky overhead; glare close to the Moon is not modelled.
- No weather, haze or light-pollution gradient towards the horizon. Every night is clear.
- Some catalogue values are assumptions, chiefly Starmind's brightness and the local time of its sun-synchronous
  shells. They are listed in [`docs/CATALOGUE-NOTES.md`](docs/CATALOGUE-NOTES.md) and on the method page.
- "Visible" means to the unaided eye. Telescopes and cameras, which see far fainter satellites, are not modelled
  beyond the long-exposure drawing mode.
- Times are local solar time (UTC plus longitude / 15 hours), not the civil time zone.

## Licence

MIT. See [LICENSE](LICENSE). three.js (r187) is MIT licensed. Earth imagery is NASA Blue Marble Next Generation
(December 2004) and NASA Black Marble 2016, both public domain. Stars are from the Yale Bright Star Catalogue,
5th edition (Hoffleit & Warren 1991).

Built by Jon Hammant.
