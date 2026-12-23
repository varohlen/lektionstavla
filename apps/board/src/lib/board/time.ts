import type { WidgetInstance } from "./types";

/**
 * Countdown helpers.
 *
 * Running countdowns are stored as an absolute deadline (`endsAt`) rather than
 * a decrementing counter, so they stay accurate across interval drift and
 * background-tab throttling. `fallbackSeconds` is the frozen value used while
 * the countdown is paused and no deadline exists.
 */
export function getRemainingSeconds(
  endsAt: number | null | undefined,
  fallbackSeconds: number,
  nowMs: number = Date.now(),
): number {
  if (typeof endsAt !== "number" || !Number.isFinite(endsAt)) {
    return Math.max(0, Math.floor(fallbackSeconds));
  }

  return Math.max(0, Math.ceil((endsAt - nowMs) / 1000));
}

export function formatTimer(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${paddedMinutes}:${paddedSeconds}`;
}

/** Seconds left on a `timer` or `lessonTimer` widget, running or paused. */
export function getWidgetRemainingSeconds(
  widget: WidgetInstance,
  nowMs: number = Date.now(),
): number {
  return widget.type === "lessonTimer"
    ? getRemainingSeconds(
        widget.lessonTimerRunning ? widget.lessonTimerEndsAt : null,
        widget.lessonTimerRemaining ?? 0,
        nowMs,
      )
    : getRemainingSeconds(
        widget.timerRunning ? widget.timerEndsAt : null,
        widget.timerRemaining ?? 0,
        nowMs,
      );
}

export function getStopwatchElapsed(widget: WidgetInstance, nowMs: number = Date.now()): number {
  const accumulated = widget.stopwatchAccumulated ?? 0;

  return widget.stopwatchRunning && widget.stopwatchStartTime
    ? accumulated + Math.max(0, nowMs - widget.stopwatchStartTime)
    : accumulated;
}

/**
 * Pauses every clock in the widget at its current value. Used for boards that
 * are saved or shared: their deadlines mean nothing when opened another day.
 */
export function pauseWidgetClocks(widget: WidgetInstance, nowMs: number = Date.now()) {
  if (widget.type === "timer") {
    widget.timerRemaining = getWidgetRemainingSeconds(widget, nowMs);
    widget.timerRunning = false;
    widget.timerEndsAt = null;
  }

  if (widget.type === "lessonTimer") {
    widget.lessonTimerRemaining = getWidgetRemainingSeconds(widget, nowMs);
    widget.lessonTimerRunning = false;
    widget.lessonTimerEndsAt = null;
  }

  if (widget.type === "stopwatch") {
    widget.stopwatchAccumulated = getStopwatchElapsed(widget, nowMs);
    widget.stopwatchRunning = false;
    widget.stopwatchStartTime = null;
  }
}

/** Stops countdowns that have reached zero. Returns the widgets that did. */
export function finishExpiredCountdowns(
  widgets: WidgetInstance[],
  nowMs: number = Date.now(),
): WidgetInstance[] {
  const finished = widgets.filter(
    (widget) =>
      (widget.type === "timer" ? widget.timerRunning : widget.lessonTimerRunning) &&
      getWidgetRemainingSeconds(widget, nowMs) === 0,
  );

  for (const widget of finished) pauseWidgetClocks(widget, nowMs);

  return finished;
}
