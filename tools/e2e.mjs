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

export default async ({ open, evalJs, shot, sleep, logs }) => {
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
  await sleep(1200);
  const hash = await evalJs(`location.hash`);
  const a = [await text('#shown-num'), await text('#fo-sats'), await text('#fo-stars')].join('|');
  await open('about:blank'); await open(URL0 + hash, 1600, 900); await sleep(2500);
  const b = [await text('#shown-num'), await text('#fo-sats'), await text('#fo-stars')].join('|');
  check('share link reproduces the same numbers', a === b && hash !== before, `${a} vs ${b}`);

  // 8. Phone: one view at a time, switchable.
  await open(URL0, 390, 844, true); await sleep(2500);
  await evalJs(`document.querySelector('[data-view="globe"]').click()`); await sleep(1200);
  check('phone: switch to the globe', (await evalJs(`document.querySelector('[data-view="globe"]').getAttribute('aria-pressed')`)) === 'true');
  if (SHOTS) await shot(`${SHOTS}/e2e-phone-globe.png`);
  const pf = await fps();
  check('phone layout frame rate', pf.fps >= 30, `${pf.fps} fps`);

  // 9. About page renders its tables from the catalogue.
  await open(URL0 + 'about/', 1280, 900); await sleep(800);
  check('about page has a table per constellation', (await evalJs(`document.querySelectorAll('.con-table').length`)) >= 10);

  const bad = logs.filter((l) => /^(error|EXCEPTION|log error)/.test(l));
  check('no console errors or exceptions', bad.length === 0, bad.slice(0, 3).join(' ; '));
  console.log(failed ? `E2E FAILED: ${failed} check(s)` : 'E2E OK');
  if (failed) process.exitCode = 1;
};
