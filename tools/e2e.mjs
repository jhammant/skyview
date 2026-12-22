// End-to-end check of the real page in a headless browser (real GPU, no window).
//   python3 -m http.server 4170 --directory public &   then:   node tools/cdp.mjs "$PWD/tools/e2e.mjs"
// Drives the controls the way a reader would and checks what the page shows.
const URL0 = process.env.SKYVIEW_URL ?? 'http://127.0.0.1:4170/';
const SHOTS = process.env.SKYVIEW_SHOTS;
const num = (s) => Number(String(s).replace(/[^0-9.-]/g, ''));
let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`);
}

export default async ({ open, evalJs, shot, sleep, logs, send, preload }) => {
  const text = (sel) => evalJs(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
  const fps = () => evalJs(`new Promise((res) => { const t = []; let last = performance.now();
    function f(now) { t.push(now - last); last = now; t.length < 180 ? requestAnimationFrame(f) : done(); }
    function done() { t.sort((a, b) => a - b); const mean = t.reduce((a, b) => a + b, 0) / t.length;
      res({ fps: +(1000 / mean).toFixed(1), p95: +t[Math.floor(t.length * 0.95)].toFixed(1), max: +t[t.length - 1].toFixed(1) }); }
    requestAnimationFrame(f); })`);
  const setDeploy = (v) => evalJs(`(() => { const e = document.getElementById('deploy'); e.value = ${v}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const clickText = (root, label) => evalJs(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(root)} + ' button, ' + ${JSON.stringify(root)} + ' label')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)})); if (!b) return false; b.click(); return true; })()`);

  // 1. Default scene loads, both views draw, numbers are live.
  await open(URL0, 1600, 900);
  await sleep(2500);
  check('two WebGL canvases', await evalJs(`document.querySelectorAll('#globe canvas, #sky canvas').length`) >= 2);
  const shown1 = num(await text('#shown-num'));
  check('default shows everything approved (over a million)', shown1 > 1_000_000, String(shown1));
  check('lede is built from the catalogue', /approved/.test(await text('#lede')));
  check('face-off numbers are numeric', Number.isFinite(num(await text('#fo-sats'))) && num(await text('#fo-stars')) > 0,
    `${await text('#fo-sats')} satellites vs ${await text('#fo-stars')} stars`);
  // The page opens at nightfall, or in the middle of the night when it never gets fully dark.
  const openWord = await evalJs(`document.getElementById('note-when').textContent`);
  check('opens after dark, not in twilight', /Night|Nearly dark/.test(openWord), openWord);
  if (SHOTS) await shot(`${SHOTS}/e2e-default.png`);

  // 2. How many: the three stops.
  await setDeploy(0); await sleep(900);
  const shown0 = num(await text('#shown-num'));
  check('in orbit today is between 10k and 30k', shown0 > 10_000 && shown0 < 30_000, String(shown0));
  await setDeploy(2); await sleep(900);
  const shown2 = num(await text('#shown-num'));
  check('everything filed exceeds everything approved', shown2 > shown1, String(shown2));

  // 3. Frame rate with both views live.
  await evalJs(`document.getElementById('play').textContent.trim() === 'Play' && document.getElementById('play').click()`);
  for (const [d, mode] of [[1, 'What your eye'], [2, 'Everything overhead'], [2, 'Long exposure']]) {
    await setDeploy(d); await clickText('#modes', mode); await sleep(1500);
    const f = await fps();
    check(`frame rate at deploy ${d}, "${mode}"`, f.fps >= 30, `${f.fps} fps, p95 ${f.p95} ms, worst ${f.max} ms`);
  }
  await clickText('#modes', 'What your eye'); await setDeploy(1); await sleep(600);

  // 4. Toggling a constellation changes the total; None gives zero without errors.
  await clickText('#cons-quick', 'None'); await sleep(900);
  check('"None" shows zero satellites', num(await text('#shown-num')) === 0, await text('#shown-num'));
  check('zero satellites visible when none are on', num(await text('#fo-sats')) === 0);
  await clickText('#cons-quick', 'All'); await sleep(900);
  check('"All" restores the total', num(await text('#shown-num')) === shown1);

  // 5. Where and when.
  check('Quito preset exists', await clickText('#places', 'Quito'));
  await sleep(1200);
  check('place label follows', /Quito/.test(await text('#sky-sub')), await text('#sky-sub'));
  const lat = num(await evalJs(`document.getElementById('lat').value`));
  check('latitude near the equator', Math.abs(lat) < 1, String(lat));
  await evalJs(`document.querySelector('[data-jump="midnight"]').click()`); await sleep(1300);
  const midnightSats = num(await text('#fo-sats'));
  await evalJs(`document.querySelector('[data-jump="after-sunset"]').click()`); await sleep(1300);
  const duskSats = num(await text('#fo-sats'));
  check('equator: far more satellites visible an hour after sunset than at midnight', duskSats > midnightSats * 5 + 10, `dusk ${duskSats}, midnight ${midnightSats}`);
  if (SHOTS) await shot(`${SHOTS}/e2e-quito-dusk.png`);
  await evalJs(`document.querySelector('[data-jump="nightfall"]').click()`); await sleep(1300);
  const fallWord = await evalJs(`document.getElementById('note-when').textContent`);
  check('"Nightfall" jumps to full darkness', /Night|Nearly dark/.test(fallWord), fallWord);

  // 6. A click on the globe moves the observer.
  const before = await evalJs(`location.hash`);
  await evalJs(`(() => { const c = document.querySelector('#globe canvas'); const r = c.getBoundingClientRect();
    const x = r.left + r.width * 0.42, y = r.top + r.height * 0.42; const o = { bubbles: true, clientX: x, clientY: y, pointerId: 1, button: 0, isPrimary: true, pointerType: 'mouse' };
    c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointerup', o)); c.dispatchEvent(new MouseEvent('click', o)); })()`);
  await sleep(1500);
  const lat2 = num(await evalJs(`document.getElementById('lat').value`));
  check('clicking the globe sets a new place', lat2 !== lat, `lat ${lat} -> ${lat2}`);

  // 7. A copied link reproduces the scene.
  await clickText('#places', 'Tromsø'); await setDeploy(1.5); await sleep(1200);
  await evalJs(`document.getElementById('play').textContent.trim() === 'Pause' && document.getElementById('play').click()`);
  await evalJs(`document.querySelectorAll('#sky .skv-proj button')[1].click()`);
  await sleep(1200);
  const hash = await evalJs(`location.hash`);
  const a = [await text('#shown-num'), await text('#fo-sats'), await text('#fo-stars')].join('|');
  await open('about:blank'); await open(URL0 + hash, 1600, 900); await sleep(2500);
  const b = [await text('#shown-num'), await text('#fo-sats'), await text('#fo-stars')].join('|');
  check('share link reproduces the same numbers', a === b && hash !== before, `${a} vs ${b}`);
  check('share link reproduces sky framing', /(?:^#|&)view=all(?:&|$)/.test(hash)
    && await evalJs(`document.querySelectorAll('#sky .skv-proj button')[1].getAttribute('aria-pressed')`) === 'true', hash);

  // An automatic bearing stays put when jumping from midnight to twilight.
  await evalJs(`document.querySelectorAll('#sky .skv-proj button')[0].click()`);   // the link above opened Whole sky
  await evalJs(`location.hash = '#at=51.5072,-0.1276&t=2026-12-19T00:00Z'`); await sleep(800);
  const facing = await text('#sky .skv-n-facing');
  const copied = await evalJs(`(() => {
    let link;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText(url) { link = url; } } });
    document.querySelector('[data-jump="after-sunset"]').click();
    document.querySelector('#copy-link').click();
    return link;
  })()`);
  await open('about:blank'); await open(copied, 1600, 900);
  check('copied automatic bearing survives a time jump and reload', /Facing S,/.test(facing) && copied.includes('t=2026-12-18T16:')
    && copied.includes('&view=look,180,25,90') && await text('#sky .skv-n-facing') === facing);

  // The bearing belongs to the place it was made for: a new place faces its own default.
  await open('about:blank'); await open(URL0 + '#at=51.5072,-0.1276&t=2026-12-19T00:00Z&view=look,180,25,90', 1600, 900);
  const opened = await text('#sky .skv-n-facing');
  await clickText('#places', 'Sydney'); await sleep(800);
  const moved = await text('#sky .skv-n-facing');
  check('choosing a place after opening a link faces its default direction', /Facing S,/.test(opened) && /Facing N,/.test(moved), `${opened} -> ${moved}`);

  // The same choice made before the sky view has loaded: click as the fleet arrives, ahead of the views.
  const early = await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({ data }) => {
        if (!data.fleet) return;
        window.skyLoadedAtClick = !!document.querySelector('#sky canvas');
        [...document.querySelectorAll('#places button')].find((b) => b.textContent.trim() === 'Sydney').click();
      }, { once: true });
    }
  };` });
  await open('about:blank'); await open(URL0 + '#at=51.5072,-0.1276&place=London&t=2026-12-19T00:00Z&d=1&mode=eye&sky=rural&view=look,180,25,90', 1600, 900);
  const earlyFacing = await text('#sky .skv-n-facing'), earlyHash = await evalJs('location.hash');
  check('a place chosen before the sky loads faces its default direction, in the view and in the link',
    await evalJs('window.skyLoadedAtClick') === false && /Facing N,/.test(earlyFacing)
    && earlyHash.includes('place=Sydney') && earlyHash.includes('&view=look,0,25,90'), `${earlyFacing} ${earlyHash}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: early.result.identifier });

  // Whole sky is the reader's choice: a new place or an example keeps it, and looking around again faces the default.
  await open('about:blank'); await open(URL0 + '#at=51.5072,-0.1276&t=2026-12-19T00:00Z&view=look,90,25,60', 1600, 900);
  const wholeSky = () => evalJs(`document.querySelectorAll('#sky .skv-proj button')[1].getAttribute('aria-pressed')`);
  const project = (i) => evalJs(`document.querySelectorAll('#sky .skv-proj button')[${i}].click()`);
  await project(1); await project(0); await sleep(400);
  const kept = await text('#sky .skv-n-facing');
  check('switching to Whole sky and back keeps the bearing', /Facing E,/.test(kept), kept);
  await project(1);
  await evalJs(`document.querySelector('.sky-link').click()`); await sleep(800);
  const afterExample = await wholeSky();
  await clickText('#places', 'Sydney'); await sleep(800);
  check('an example and a new place keep Whole sky', afterExample === 'true' && await wholeSky() === 'true'
    && (await evalJs('location.hash')).endsWith('&view=all'), await evalJs('location.hash'));

  // Nightfall in London on this night, a hair before the Sun reaches 18° down.
  await open('about:blank'); await open(URL0 + '#at=51.5072,-0.1276&t=2026-12-22T17:58:02Z', 1600, 900);
  const nightfallFacing = await text('#sky .skv-n-facing');
  check('nightfall counts as dark: the view faces the equator', /Facing S,/.test(nightfallFacing), nightfallFacing);

  // An example stays marked after its link gains a bearing and the page reloads.
  const marked = () => evalJs(`document.querySelector('.sky-link[aria-current="true"] .sky-title')?.textContent ?? ''`);
  await evalJs(`document.querySelector('.sky-link').click()`); await sleep(1200);
  const example = await marked(), exampleHash = await evalJs(`location.hash`);
  await open('about:blank'); await open(URL0 + exampleHash, 1600, 900); await sleep(800);
  check('an opened example stays marked after a reload', example !== '' && exampleHash.includes('&view=') && await marked() === example, example);

  // 7b. Star precession follows a date change without reloading the catalogue.
  await open(URL0 + 'dev-sky.html?t=2026-01-01T00:00:00Z&paused=1', 1000, 700); await sleep(800);
  const p2026 = await evalJs(`window.__sky.sky.debug.stars()?.uniforms.uStarPrecession.value`);
  await evalJs(`window.__sky.store.set({ timeMs: Date.UTC(2126, 0, 1) })`); await sleep(150);
  const p2126 = await evalJs(`window.__sky.sky.debug.stars()?.uniforms.uStarPrecession.value`);
  check('stars follow the selected date', Number.isFinite(p2026) && Number.isFinite(p2126) && Math.abs(p2126 - p2026) > 0.02,
    `${p2026} -> ${p2126} radians`);

  // 7c. Long exposure draws trails: read back the trail buffer itself. Trails need every row of the shell
  // texture (this instant's orbits, brightness and switches, and the previous instant's orbits).
  await open(URL0 + 'dev-sky.html?t=2026-12-11T17:55:00Z&lat=51.5&lon=-0.13&mode=exposure&paused=1', 1000, 700); await sleep(800);
  const trailPixels = (enabled) => evalJs(`(async () => {
    const { store, sky } = window.__sky;
    const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
    store.set({ enabled: ${enabled} }); await frames(3);   // a change of constellations clears the exposure
    for (let i = 0; i < 6; i++) { store.set({ timeMs: store.get().timeMs + 10000 }); await frames(2); }
    const { half, rts: [rt] } = sky.debug.trail();
    const px = half ? new Uint16Array(rt.width * rt.height * 4) : new Uint8Array(rt.width * rt.height * 4);
    sky.debug.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
    let lit = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 0) lit++;
    return lit;
  })()`);
  const allOff = `Object.fromEntries(window.__sky.fleet.constellations.map((c) => [c.id, false]))`;
  const trailsOn = await trailPixels('{}'), trailsOff = await trailPixels(allOff);
  check('long exposure draws trails, and none with every constellation off', trailsOn > 1000 && trailsOff === 0,
    `${trailsOn} lit pixels, ${trailsOff} when off`);

  // 8. Phone: one app screen. One view at a time, and every control in a tabbed
  //    sheet with the picture still in sight. 390 x 664 is an iPhone with Safari's bars showing.
  const PH = 664;
  await open('about:blank'); await open(URL0, 390, PH, true, 3); await sleep(2500);
  const tap = (sel) => evalJs(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const box = (sel) => evalJs(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, h: r.height }; })()`);
  const onScreen = async (sel, h = PH) => { const r = await box(sel); return r.h > 0 && r.top >= 0 && r.bottom <= h + 1; };
  const pressed = (view) => evalJs(`document.querySelector('[data-view="${view}"]').getAttribute('aria-pressed')`);
  check('phone: no sideways scroll', await evalJs(`document.documentElement.scrollWidth <= innerWidth`));
  check('phone: opens on the globe', (await pressed('globe')) === 'true');
  const stageH = (await box('#stage')).h;
  check('phone: the picture gets at least 45% of the screen', stageH >= 0.45 * PH, `${Math.round(stageH)} of ${PH} px`);
  check('phone: the how-many slider is on the first screen', await onScreen('#deploy'));
  check('phone: overhead count is shown', num(await text('#fo-above')) > 1000, await text('#fo-above'));
  if (SHOTS) await shot(`${SHOTS}/e2e-phone-globe.png`);
  const pf = await fps();
  check('phone frame rate, globe', pf.fps >= 30, `${pf.fps} fps`);
  await tap('[data-view="sky"]'); await sleep(1200);
  check('phone: switch to the sky', (await pressed('sky')) === 'true' && (await pressed('globe')) === 'false');
  const pf2 = await fps();
  check('phone frame rate, sky', pf2.fps >= 30, `${pf2.fps} fps`);
  await tap('.tab[data-tab="when"]'); await sleep(400);
  check('phone: time slider and picture on screen together', (await onScreen('#time-slider')) && (await onScreen('#play')) && (await box('#stage')).h >= 200,
    `picture ${Math.round((await box('#stage')).h)} px`);
  await tap('.tab[data-tab="where"]'); await sleep(400);
  check('phone: place controls and picture on screen together', (await onScreen('#geo')) && (await onScreen('#places')) && (await box('#stage')).h >= 200);
  check('phone: a place can be chosen', await clickText('#places', 'Quito'));
  await sleep(900);
  check('phone: the picture is labelled with the place', (await text('#note-place')) === 'Quito', await text('#note-place'));
  await tap('.tab[data-tab="display"]'); await sleep(400);
  await clickText('#modes', 'Everything overhead'); await sleep(500);
  check('phone: drawing mode can be changed', (await evalJs(`document.querySelector('#modes input:checked').value`)) === 'all');
  check('phone: the chosen mode is explained', await evalJs(`getComputedStyle(document.querySelector('#modes input:checked').parentElement.querySelector('span')).display !== 'none'`));
  await clickText('#modes', 'What your eye');
  await tap('[data-view="globe"]'); await tap('.tab[data-tab="skies"]'); await sleep(400);
  check('phone: examples are on screen', await onScreen('.sky-link'));
  await tap('.sky-link'); await sleep(1500);
  check('phone: an example opens the sky', (await pressed('sky')) === 'true' && (await evalJs(`location.hash.length`)) > 5);
  await tap('.tab[data-tab="sats"]'); await sleep(300);
  check('phone: the constellation list starts closed', !(await evalJs(`document.getElementById('cons').offsetHeight > 0`)));
  await tap('#more-sats'); await sleep(400);
  check('phone: "Constellations" opens the list', await evalJs(`document.getElementById('dock').classList.contains('open') && document.getElementById('cons').offsetHeight > 0`));
  if (SHOTS) await shot(`${SHOTS}/e2e-phone-open.png`);
  await tap('#sheet-handle'); await sleep(300);
  const small = await evalJs(`(() => { const out = [];
    for (const el of document.querySelectorAll('#app button, #app .seg label, #app .mode b, #app input[type=range], #app summary')) {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.id === 'sheet-handle') continue;
      if (r.height < 34) out.push((el.id || el.className || el.tagName) + ' ' + Math.round(r.height));
    } return out.join(', '); })()`);
  check('phone: every control is at least 34 px tall', small === '', small);
  check('phone: still no sideways scroll', await evalJs(`document.documentElement.scrollWidth <= innerWidth`));

  // 8b. On its side: picture left, controls right. Then widen without reloading: the page goes back to its desktop places.
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true }); await sleep(800);
  const ls = await box('#stage'), ld = await box('#dock');
  check('landscape phone: picture beside the controls', ls.w >= 400 && ls.h >= 380 && ld.top < 390 && ld.h > 150, `picture ${Math.round(ls.w)}x${Math.round(ls.h)}`);
  if (SHOTS) await shot(`${SHOTS}/e2e-phone-landscape.png`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(900);
  check('widening restores the desktop layout', await evalJs(`document.querySelector('.when').parentElement.classList.contains('band')
    && document.querySelector('.sky-words').parentElement.classList.contains('band') && document.querySelector('.skies').parentElement.id === 'app'
    && document.querySelector('.sky-words').nextElementSibling === document.querySelector('.when')
    && !document.querySelector('[data-pane="globe"]').hidden && !document.querySelector('[data-pane="sky"]').hidden
    && document.getElementById('cons').offsetHeight > 0 && getComputedStyle(document.querySelector('.sheet-head')).display === 'none'`));

  // 9. About page renders its tables from the catalogue.
  await open(URL0 + 'about/', 1280, 900); await sleep(800);
  check('about page has a table per constellation', (await evalJs(`document.querySelectorAll('.con-table').length`)) >= 10);

  // 10. Missing visual assets say what is absent and can be retried.
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*bsc5.bin', '*day-*.jpg', '*night-*.jpg'] });
  const assetLogStart = logs.length;
  // Exercise a control before the page receives its first fleet.
  await preload(`window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({ data }) => {
        if (!data.fleet) return;
        const slider = document.getElementById('deploy');
        slider.value = '0';
        slider.dispatchEvent(new Event('input'));
        window.earlyTotal = document.getElementById('shown-num').textContent;
      }, { once: true });
    }
  };`);
  await open(URL0, 320, PH, true); await sleep(800);
  check('deployment slider works before the fleet arrives', num(await evalJs('window.earlyTotal')) === shown0);
  const below = (warning, control) => evalJs(`(() => {
    const w = document.querySelector('${warning}')?.getBoundingClientRect();
    const c = document.querySelector('${control}').getBoundingClientRect();
    return w?.height > 0 && w.top >= c.bottom && w.bottom <= document.querySelector('#stage').getBoundingClientRect().bottom;
  })()`);
  check('phone: Earth warning leaves the view switch clear', /Earth textures/i.test(await text('#globe .asset-warning'))
    && await below('#globe .asset-warning', '.switch'));
  await tap('[data-view="sky"]');
  check('phone: star warning leaves the projection buttons clear', /star catalogue/i.test(await text('#sky .asset-warning'))
    && await below('#sky .asset-warning', '.skv-proj'));
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  // Observe the actual draw calls after retry, independent of the warning DOM.
  await evalJs(`import(new URL('./vendor/three.module.js', location.href).href).then(({ Object3D }) => {
    const original = Object3D.prototype.onAfterRender;
    Object3D.prototype.onAfterRender = function(renderer, scene, camera, geometry, material, group) {
      if (geometry?.attributes.aStar?.count > 0) window.starsDrawn = true;
      const u = material?.uniforms;
      if (u?.uHasTex?.value === 1 && u.uDay.value.image.width > 1 && u.uNight.value.image.width > 1) window.earthDrawn = true;
      original.call(this, renderer, scene, camera, geometry, material, group);
    };
  })`);
  const retry = () => evalJs(`(() => {
    const buttons = [...document.querySelectorAll('.asset-warning button')];
    buttons.forEach((button) => button.click());
    return buttons.length === 2 && buttons.every((b) => b.isConnected && b.disabled && /Retrying/.test(b.textContent));
  })()`);
  check('both warnings stay visible while retries are pending', await retry());
  await sleep(500);
  check('a second failure re-enables both retries', await evalJs(`document.querySelectorAll('.asset-warning button:enabled').length === 2`));
  await send('Network.setBlockedURLs', { urls: [] });
  await retry();
  await sleep(1500);
  check('sky: retry draws catalogue stars and clears the warning', await evalJs(`window.starsDrawn && !document.querySelector('#sky .asset-warning')`));
  check('globe: retry draws both Earth textures and clears the warning', await evalJs(`window.earthDrawn && !document.querySelector('#globe .asset-warning')`));

  const bad = logs.filter((l, i) => /^(error|EXCEPTION|log error)/.test(l) && (i < assetLogStart || !/net::ERR_FAILED/.test(l)));
  check('no console errors or exceptions', bad.length === 0, bad.slice(0, 3).join(' ; '));
  console.log(failed ? `E2E FAILED: ${failed} check(s)` : 'E2E OK');
  if (failed) process.exitCode = 1;
};
