// One counts worker for the whole page, used by the live readout and by the
// "Try these skies" links. Jobs run one at a time; live jobs jump the queue.
// If a module worker cannot start, the same core function runs on the page.
import { evaluateSky } from '../core/orbits.js';

export function createCounter(fleet) {
  let worker = null;
  const queue = [];
  let current = null, seq = 0;

  function fallback(job) {
    try { job.resolve(evaluateSky(fleet, job.state)); } catch (err) { job.reject(err); }
  }

  function pump() {
    if (current || !queue.length) return;
    current = queue.shift();
    if (worker) worker.postMessage({ id: current.id, state: current.state });
    else {
      const job = current;
      // Yield first so a burst of fallback jobs cannot freeze the page.
      setTimeout(() => { fallback(job); current = null; pump(); }, 0);
    }
  }

  try {
    worker = new Worker(new URL('../workers/counts.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const job = current;
      current = null;
      if (job && e.data.id === job.id) {
        if (e.data.error) job.reject(new Error(e.data.error)); else job.resolve(e.data.result);
      }
      pump();
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      console.warn('Skyview: counts worker unavailable, counting on the page instead.');
      worker = null;
      const job = current;
      current = null;
      if (job) queue.unshift(job);
      pump();
    };
  } catch { worker = null; }

  return {
    /** Count what an observer has overhead for this state. `priority` puts it at the front. */
    count(state, { priority = false } = {}) {
      return new Promise((resolve, reject) => {
        const job = { id: ++seq, state, resolve, reject };
        if (priority) queue.unshift(job); else queue.push(job);
        pump();
      });
    },
    /** Count straight away on this thread (used once, so the first numbers appear with the page). */
    now: (state) => evaluateSky(fleet, state),
  };
}
