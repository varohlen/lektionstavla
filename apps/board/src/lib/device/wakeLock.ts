/**
 * Keeps the screen on while `setWanted(true)` applies. The browser drops the
 * lock whenever the tab is hidden, so it is taken again when the tab returns.
 */
export function createWakeLock() {
  let wanted = false;
  let sentinel: WakeLockSentinel | null = null;
  let pending = false;

  async function sync() {
    if (pending || !("wakeLock" in navigator)) return;
    pending = true;

    try {
      if (wanted && !document.hidden && (!sentinel || sentinel.released)) {
        sentinel = await navigator.wakeLock.request("screen");
      } else if (!wanted && sentinel) {
        await sentinel.release();
        sentinel = null;
      }
    } catch (error) {
      // Refused, for example in battery saver mode. The board works anyway.
      console.warn("Could not keep the screen on", error);
      return;
    } finally {
      pending = false;
    }

    // `wanted` may have changed while waiting.
    const held = sentinel !== null && !sentinel.released;
    if (wanted ? !document.hidden && !held : sentinel) void sync();
  }

  function handleVisibilityChange() {
    void sync();
  }

  document.addEventListener("visibilitychange", handleVisibilityChange);

  return {
    setWanted(next: boolean) {
      wanted = next;
      void sync();
    },
    destroy() {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      wanted = false;
      void sync();
    },
  };
}
