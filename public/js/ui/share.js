// Keeps the scene in the URL hash and copies a link to it.
// The hash is rewritten (without adding history entries) shortly after any
// change, at once when the clock is paused, and every few seconds while it runs.
import { encodeScene, decodeScene } from './hash.js';

export function mountShare({ store }) {
  const btn = document.getElementById('copy-link');
  const toast = document.getElementById('toast');
  let timer = 0, written = location.hash;

  const write = () => {
    // Links carry whole seconds. When paused, snap to the same second so the
    // sky here and the sky the link opens are exactly the same.
    const st = store.get();
    if (!st.playing && st.timeMs % 1000 !== 0) store.set({ timeMs: Math.round(st.timeMs / 1000) * 1000 });
    const h = encodeScene(store.get());
    if (h !== location.hash) history.replaceState(null, '', h);
    written = h;
    return h;
  };
  store.subscribe((s, p) => {
    // Pausing fixes the moment: write it now, so the link holds the instant on screen
    // rather than the time of the last change made while the clock was running.
    if ('playing' in p && !s.playing) { clearTimeout(timer); write(); return; }
    if ('playing' in p && Object.keys(p).length === 1) return;
    if ('rate' in p && Object.keys(p).length <= 2) return;
    clearTimeout(timer);
    timer = setTimeout(write, 300);
  });
  // While the clock runs, keep the address bar's time roughly current too.
  setInterval(() => { if (store.get().playing && !document.hidden) write(); }, 3000);

  // Someone edits or pastes a different hash into the address bar.
  addEventListener('hashchange', () => {
    if (location.hash === written) return;
    const scene = decodeScene(location.hash);
    if (scene) store.set({ ...scene, skyView: scene.skyView ?? null, playing: false });
  });

  let hideTimer = 0;
  const say = (text) => {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  };

  btn.addEventListener('click', async () => {
    write();
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      say('Link copied. It opens this sky, paused at this moment.');
    } catch {
      // Clipboard blocked: select the address so it can be copied by hand.
      window.prompt('Copy this link:', url);
    }
  });

  // First write once the page has settled, so a plain visit gets a shareable hash too.
  setTimeout(write, 1000);
}
