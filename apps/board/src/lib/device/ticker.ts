// Inline, since a separate file would be missing from the offline copy.
import TickerWorker from "./ticker.worker.ts?worker&inline";

/**
 * Calls `onTick` at an even pace, also while the tab is hidden. Browsers slow
 * down timers in hidden tabs to as little as once a minute, but not in workers.
 * Without this the timer would ring late when another window covers the board.
 */
export function startTicker(onTick: () => void, intervalMs: number): () => void {
  let intervalId: number | null = null;
  let worker: Worker | null = null;

  function useInterval() {
    worker?.terminate();
    worker = null;
    intervalId ??= window.setInterval(onTick, intervalMs);
  }

  try {
    worker = new TickerWorker();
    worker.onmessage = () => onTick();
    worker.onerror = useInterval;
    worker.postMessage(intervalMs);
  } catch {
    useInterval();
  }

  return () => {
    worker?.terminate();
    if (intervalId !== null) window.clearInterval(intervalId);
  };
}
