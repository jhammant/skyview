// One counts worker for the whole page, used by the live readout and by the
// "Try these skies" links. Jobs run one at a time; live jobs jump the queue.
// If a module worker cannot start, the same count runs on the page in short steps.
import { buildFleetAsync, evaluateSkyAsync } from '../core/orbits.js';
import { CATALOGUE } from '../data/catalogue.js';

export function createCounter() {
  let worker = null;
  let resolveFleet;
  const fleetReady = new Promise((resolve) => { resolveFleet = resolve; });
  const queue = [];
  let current = null, seq = 0;

  async function fallback(job) {
    try { job.resolve(await evaluateSkyAsync(await fleetReady, job.state)); } catch (err) { job.reject(err); }
  }

  function pump() {
    if (current || !queue.length) return;
    current = queue.shift();
    if (worker) worker.postMessage({ id: current.id, state: current.state });
    else {
      const job = current;
      // Yield first so a burst of fallback jobs cannot freeze the page.
      setTimeout(async () => { await fallback(job); current = null; pump(); }, 0);
    }
  }

  try {
    worker = new Worker(new URL('../workers/counts.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (e.data.fleet) {
        resolveFleet(e.data.fleet);
        resolveFleet = null;
        return;
      }
      const job = current;
      current = null;
      if (job && e.data.id === job.id) {
        if (e.data.error) job.reject(new Error(e.data.error)); else job.resolve(e.data.result);
      }
      pump();
    };
    worker.onerror = worker.onmessageerror = (e) => {
      e.preventDefault?.();
      console.warn('Skyview: counts worker unavailable, counting on the page instead.');
      worker.terminate();
      worker = null;
      resolveFleet?.(buildFleetAsync(CATALOGUE));
      const job = current;
      current = null;
      if (job) queue.unshift(job);
      pump();
    };
  } catch {
    worker = null;
    resolveFleet(buildFleetAsync(CATALOGUE));
  }

  return {
    fleetReady,
    /** Count what an observer has overhead for this state. `priority` puts it at the front. */
    count(state, { priority = false } = {}) {
      return new Promise((resolve, reject) => {
        const job = { id: ++seq, state, resolve, reject };
        if (priority) queue.unshift(job); else queue.push(job);
        pump();
      });
    },
  };
}
