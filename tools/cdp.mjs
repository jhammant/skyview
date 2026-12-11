// Minimal headless-Chrome driver over CDP: node cdp.mjs <script.mjs>
// The script exports default async ({ open, evalJs, shot, sleep, logs }) => {}
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const base = join(homedir(), 'Library/Caches/ms-playwright');
const dir = readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const BIN = join(base, dir, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
const profile = mkdtempSync(join(tmpdir(), 'cdp-'));
const proc = spawn(BIN, [`--user-data-dir=${profile}`, '--remote-debugging-port=0', '--use-angle=metal', '--enable-gpu',
  '--ignore-gpu-blocklist', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  proc.stderr.on('data', (d) => { buf += d; const m = /ws:\/\/[^\s]+/.exec(buf); if (m) res(m[0]); });
  setTimeout(() => rej(new Error('no devtools url')), 10000);
});
const port = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const logs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  if (m.method === 'Runtime.exceptionThrown') logs.push(`EXCEPTION: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
  if (m.method === 'Log.entryAdded') logs.push(`log ${m.params.entry.level}: ${m.params.entry.text} ${m.params.entry.url ?? ''}`);
});
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = {
  logs, sleep, send,
  async open(url, w = 1600, h = 900, mobile = false, dpr = 1) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
    await send('Emulation.setTouchEmulationEnabled', mobile ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
    await send('Page.navigate', { url });
    await sleep(2500);
  },
  async evalJs(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'eval failed');
    return r.result.result.value;
  },
  async shot(path, full = false) {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    writeFileSync(path, Buffer.from(r.result.data, 'base64'));
  },
  async preload(source) { await send('Page.addScriptToEvaluateOnNewDocument', { source }); },
  async emulate(features) { await send('Emulation.setEmulatedMedia', { features }); },
};
try {
  const mod = await import(process.argv[2]);
  await mod.default(api);
} catch (e) { console.error('SCRIPT ERROR', e); process.exitCode = 1; }
finally {
  console.log('--- browser logs ---\n' + (logs.join('\n') || '(none)'));
  ws.close(); proc.kill();
}
