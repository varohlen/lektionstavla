import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";
import { createWakeLock } from "./wakeLock";

/** Stands in for the browser. Releasing takes until `finishRelease` is called. */
function createSentinel() {
  let finishRelease = () => {};
  const sentinel = {
    released: false,
    release: () =>
      new Promise<void>((resolve) => {
        finishRelease = () => {
          sentinel.released = true;
          resolve();
        };
      }),
  };
  return { sentinel, finishRelease: () => finishRelease() };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));
let locks: ReturnType<typeof createSentinel>[] = [];
const request = vi.fn(async () => {
  locks.push(createSentinel());
  return locks.at(-1)!.sentinel;
});

beforeEach(() => {
  locks = [];
  request.mockClear();
  vi.stubGlobal("navigator", { wakeLock: { request } });
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
});

afterEach(() => vi.unstubAllGlobals());

test("takes the lock again when it is wanted while being released", async () => {
  const wakeLock = createWakeLock();
  wakeLock.setWanted(true);
  await settle();

  wakeLock.setWanted(false);
  wakeLock.setWanted(true);
  locks[0].finishRelease();
  await settle();

  expect(request).toHaveBeenCalledTimes(2);
  expect(locks[1].sentinel.released).toBe(false);
});

test("lets go when it is no longer wanted while being requested", async () => {
  const wakeLock = createWakeLock();
  wakeLock.setWanted(true);
  wakeLock.setWanted(false);
  await settle();
  locks[0].finishRelease();
  await settle();

  expect(request).toHaveBeenCalledTimes(1);
  expect(locks[0].sentinel.released).toBe(true);
});

test("does not ask again and again when the browser refuses", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  request.mockRejectedValueOnce(new Error("refused"));
  const wakeLock = createWakeLock();
  wakeLock.setWanted(true);
  await settle();

  expect(request).toHaveBeenCalledTimes(1);
});
