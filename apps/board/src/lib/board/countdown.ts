import { MAX_COUNTDOWN_SECONDS } from "./definitions";
import { getWidgetRemainingSeconds, pauseWidgetClocks } from "./time";
import type { WidgetInstance } from "./types";

/**
 * Setting and starting the two countdown widgets. They store the same things
 * under different names, and the analog dial shows two hours at most.
 */
export type CountdownWidget = WidgetInstance & { type: "timer" | "lessonTimer" };

export function isCountdown(widget: WidgetInstance | undefined): widget is CountdownWidget {
  return widget?.type === "timer" || widget?.type === "lessonTimer";
}

export function isCountdownRunning(widget: CountdownWidget) {
  return Boolean(widget.type === "timer" ? widget.timerRunning : widget.lessonTimerRunning);
}

function getDuration(widget: CountdownWidget) {
  return widget.type === "timer"
    ? (widget.timerDuration ?? 0)
    : (widget.lessonTimerDurationMinutes ?? 0) * 60;
}

function write(
  widget: CountdownWidget,
  state: { duration: number; remaining: number; endsAt: number | null },
) {
  if (widget.type === "timer") {
    widget.timerDuration = state.duration;
    widget.timerRemaining = state.remaining;
    widget.timerRunning = state.endsAt !== null;
    widget.timerEndsAt = state.endsAt;
  } else {
    // The dial is set in whole minutes, so "until 10:40" rounds up.
    widget.lessonTimerDurationMinutes = Math.ceil(state.duration / 60);
    widget.lessonTimerRemaining = state.remaining;
    widget.lessonTimerRunning = state.endsAt !== null;
    widget.lessonTimerEndsAt = state.endsAt;
  }
}

/** Sets a new time and stops the countdown. */
export function setCountdown(widget: CountdownWidget, seconds: number) {
  const duration = Math.max(0, Math.min(MAX_COUNTDOWN_SECONDS[widget.type], Math.floor(seconds)));
  write(widget, { duration, remaining: duration, endsAt: null });
}

export function resetCountdown(widget: CountdownWidget) {
  const duration = getDuration(widget);
  write(widget, { duration, remaining: duration, endsAt: null });
}

export function toggleCountdown(widget: CountdownWidget, nowMs: number) {
  if (isCountdownRunning(widget)) {
    pauseWidgetClocks(widget, nowMs);
    return;
  }

  const duration = getDuration(widget);
  const remaining = getWidgetRemainingSeconds(widget, nowMs) || duration;
  if (remaining === 0) return;

  write(widget, { duration, remaining, endsAt: nowMs + remaining * 1000 });
}

/** Adds time. A countdown that has just finished starts again. */
export function extendCountdown(widget: CountdownWidget, seconds: number, nowMs: number) {
  const before = getWidgetRemainingSeconds(widget, nowMs);
  const remaining = Math.min(MAX_COUNTDOWN_SECONDS[widget.type], before + seconds);
  const finished = before === 0 && getDuration(widget) > 0;

  write(widget, {
    duration: Math.max(getDuration(widget), remaining),
    remaining,
    endsAt: isCountdownRunning(widget) || finished ? nowMs + remaining * 1000 : null,
  });
}

/**
 * Starts a countdown to a time today, such as "10:40". Returns why it could
 * not, or null when it started.
 */
export function runCountdownUntil(
  widget: CountdownWidget,
  time: string,
  now: Date,
): "invalid" | "passed" | "too-long" | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) return "invalid";

  const target = new Date(now);
  target.setHours(Number(match[1]), Number(match[2]), 0, 0);

  const seconds = Math.ceil((target.getTime() - now.getTime()) / 1000);
  if (seconds <= 0) return "passed";
  if (seconds > MAX_COUNTDOWN_SECONDS[widget.type]) return "too-long";

  write(widget, { duration: seconds, remaining: seconds, endsAt: target.getTime() });
  return null;
}
