import { expect, test } from "vite-plus/test";
import {
  finishExpiredCountdowns,
  formatTimer,
  getRemainingSeconds,
  getWidgetRemainingSeconds,
  pauseWidgetClocks,
} from "./time";
import type { WidgetInstance } from "./types";

test("counts down from an absolute deadline", () => {
  const now = 1_000_000;

  expect(getRemainingSeconds(now + 60_000, 0, now)).toBe(60);
  expect(getRemainingSeconds(now + 30_500, 0, now)).toBe(31);
  expect(getRemainingSeconds(now, 0, now)).toBe(0);
});

test("never returns a negative remainder for an expired deadline", () => {
  const now = 1_000_000;

  expect(getRemainingSeconds(now - 90_000, 0, now)).toBe(0);
});

test("stays accurate when ticks are skipped", () => {
  const start = 1_000_000;
  const endsAt = start + 45 * 60 * 1000;

  // A throttled tab may not tick for minutes; the deadline still decides.
  expect(getRemainingSeconds(endsAt, 45 * 60, start + 10 * 60 * 1000)).toBe(35 * 60);
  expect(getRemainingSeconds(endsAt, 45 * 60, start + 44 * 60 * 1000)).toBe(60);
});

test("falls back to the frozen value when paused", () => {
  expect(getRemainingSeconds(null, 125)).toBe(125);
  expect(getRemainingSeconds(undefined, 125)).toBe(125);
  expect(getRemainingSeconds(Number.NaN, 125)).toBe(125);
  expect(getRemainingSeconds(null, -5)).toBe(0);
});

test("formats below and above an hour", () => {
  expect(formatTimer(0)).toBe("00:00");
  expect(formatTimer(9)).toBe("00:09");
  expect(formatTimer(65)).toBe("01:05");
  expect(formatTimer(59 * 60 + 59)).toBe("59:59");
  expect(formatTimer(3600)).toBe("01:00:00");
  expect(formatTimer(3 * 3600 + 7 * 60 + 5)).toBe("03:07:05");
});

test("clamps negative input when formatting", () => {
  expect(formatTimer(-30)).toBe("00:00");
});

const NOW = 1_000_000;

function makeTimer(overrides: Partial<WidgetInstance> = {}): WidgetInstance {
  return {
    id: "timer-1",
    type: "timer",
    x: 0,
    y: 0,
    w: 400,
    h: 200,
    z: 1,
    timerDuration: 600,
    timerRemaining: 600,
    timerRunning: true,
    timerEndsAt: NOW + 90_000,
    ...overrides,
  };
}

test("a running timer counts from its deadline and a paused one stands still", () => {
  expect(getWidgetRemainingSeconds(makeTimer(), NOW)).toBe(90);
  expect(getWidgetRemainingSeconds(makeTimer({ timerRunning: false }), NOW)).toBe(600);
});

test("pausing keeps the current value of timers and stopwatches", () => {
  const timer = makeTimer();
  pauseWidgetClocks(timer, NOW);
  expect(timer).toMatchObject({ timerRunning: false, timerEndsAt: null, timerRemaining: 90 });

  const stopwatch = makeTimer({
    type: "stopwatch",
    stopwatchRunning: true,
    stopwatchAccumulated: 1000,
    stopwatchStartTime: NOW - 500,
  });
  pauseWidgetClocks(stopwatch, NOW);
  expect(stopwatch).toMatchObject({ stopwatchRunning: false, stopwatchAccumulated: 1500 });
});

test("only countdowns that reached zero while running are finished", () => {
  const done = makeTimer({ timerEndsAt: NOW - 1 });
  const running = makeTimer();
  const alreadyZero = makeTimer({ timerRunning: false, timerRemaining: 0 });

  expect(finishExpiredCountdowns([done, running, alreadyZero], NOW)).toEqual([done]);
  expect(done).toMatchObject({ timerRunning: false, timerRemaining: 0 });
  expect(running.timerRunning).toBe(true);
});
