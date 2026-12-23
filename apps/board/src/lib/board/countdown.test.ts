import { expect, test } from "vite-plus/test";
import {
  extendCountdown,
  resetCountdown,
  runCountdownUntil,
  setCountdown,
  toggleCountdown,
  type CountdownWidget,
} from "./countdown";
import { parsePreferences } from "./preferences";
import { getWidgetRemainingSeconds } from "./time";

const now = new Date(2026, 0, 12, 10, 25, 30);
const nowMs = now.getTime();

function make(type: "timer" | "lessonTimer", seconds = 600): CountdownWidget {
  const widget = { id: `${type}-1`, type, x: 0, y: 0, w: 400, h: 200, z: 1 } as CountdownWidget;
  setCountdown(widget, seconds);
  return widget;
}

for (const type of ["timer", "lessonTimer"] as const) {
  test(`${type}: starts, pauses and resets`, () => {
    const widget = make(type);
    toggleCountdown(widget, nowMs);
    expect(getWidgetRemainingSeconds(widget, nowMs + 60_000)).toBe(540);

    toggleCountdown(widget, nowMs + 60_000);
    expect(getWidgetRemainingSeconds(widget, nowMs + 999_000)).toBe(540);

    resetCountdown(widget);
    expect(getWidgetRemainingSeconds(widget, nowMs)).toBe(600);
  });

  test(`${type}: counts down to a time of day`, () => {
    const widget = make(type);
    expect(runCountdownUntil(widget, "10:40", now)).toBeNull();
    expect(getWidgetRemainingSeconds(widget, nowMs)).toBe(14 * 60 + 30);
    expect(getWidgetRemainingSeconds(widget, new Date(2026, 0, 12, 10, 40).getTime())).toBe(0);
  });

  test(`${type}: an extra minute while running keeps the original length`, () => {
    const widget = make(type);
    toggleCountdown(widget, nowMs);
    extendCountdown(widget, 60, nowMs + 300_000);
    expect(getWidgetRemainingSeconds(widget, nowMs + 300_000)).toBe(360);

    resetCountdown(widget);
    expect(getWidgetRemainingSeconds(widget, nowMs)).toBe(600);
  });

  test(`${type}: an extra minute after the end starts again`, () => {
    const widget = make(type);
    toggleCountdown(widget, nowMs);
    toggleCountdown(widget, nowMs + 600_000);
    extendCountdown(widget, 60, nowMs + 600_000);
    expect(getWidgetRemainingSeconds(widget, nowMs + 630_000)).toBe(30);
  });
}

test("says why a time of day cannot be used", () => {
  const widget = make("lessonTimer");
  expect(runCountdownUntil(widget, "", now)).toBe("invalid");
  expect(runCountdownUntil(widget, "25:00", now)).toBe("invalid");
  expect(runCountdownUntil(widget, "10:25", now)).toBe("passed");
  expect(runCountdownUntil(widget, "14:00", now)).toBe("too-long");
  expect(runCountdownUntil(make("timer"), "14:00", now)).toBeNull();
});

test("a timer at zero does not start", () => {
  const widget = make("timer", 0);
  toggleCountdown(widget, nowMs);
  expect(widget.timerRunning).toBe(false);
});

test("broken settings fall back to the defaults", () => {
  expect(parsePreferences("{")).toEqual({ soundEnabled: true, soundVolume: 0.7 });
  expect(parsePreferences("null")).toEqual({ soundEnabled: true, soundVolume: 0.7 });
  expect(parsePreferences('{"soundEnabled":false,"soundVolume":9}')).toEqual({
    soundEnabled: false,
    soundVolume: 1,
  });
});
