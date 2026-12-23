import type { WidgetInstance } from "./types";

/**
 * What the lesson does to a widget, as opposed to how the board is arranged.
 * Undoing a moved widget must not also stop a timer that was started later.
 */
const LIVE_FIELDS = [
  "timerDuration",
  "timerRemaining",
  "timerRunning",
  "timerEndsAt",
  "lessonTimerDurationMinutes",
  "lessonTimerRemaining",
  "lessonTimerRunning",
  "lessonTimerEndsAt",
  "stopwatchStartTime",
  "stopwatchAccumulated",
  "stopwatchRunning",
  "stopwatchLaps",
  "trafficLight",
] as const satisfies (keyof WidgetInstance)[];

/** Live as well, but made from the names, so only valid for the same list. */
const LIVE_NAME_FIELDS = [
  "pickerCurrent",
  "pickerRemaining",
  "groupResult",
] as const satisfies (keyof WidgetInstance)[];

export function keepLiveFields(widgets: WidgetInstance[], current: WidgetInstance[]) {
  const currentById = new Map(current.map((widget) => [widget.id, widget]));

  return widgets.map((widget) => {
    const live = currentById.get(widget.id);
    if (live?.type !== widget.type) return widget;

    const fields =
      live.nameList === widget.nameList ? [...LIVE_FIELDS, ...LIVE_NAME_FIELDS] : LIVE_FIELDS;

    return { ...widget, ...Object.fromEntries(fields.map((field) => [field, live[field]])) };
  });
}

const MAX_ENTRIES = 50;
/** Changes with the same key this close together are undone as one. */
const MERGE_WITHIN_MS = 2000;

/** Undo and redo over snapshots of the state before each change. */
export class History<T> {
  #undo: T[] = [];
  #redo: T[] = [];
  #lastKey: string | null = null;
  #lastTime = 0;

  get canUndo() {
    return this.#undo.length > 0;
  }

  get canRedo() {
    return this.#redo.length > 0;
  }

  record(takeSnapshot: () => T, mergeKey: string | null, nowMs: number) {
    const merge =
      mergeKey !== null &&
      mergeKey === this.#lastKey &&
      nowMs - this.#lastTime < MERGE_WITHIN_MS &&
      this.canUndo;

    this.#lastKey = mergeKey;
    this.#lastTime = nowMs;
    if (merge) return;

    this.#undo = [...this.#undo.slice(-(MAX_ENTRIES - 1)), takeSnapshot()];
    this.#redo = [];
  }

  /** Steps back. `current` gets the state now, in the same shape as the entry. */
  undo(current: (entry: T) => T): T | undefined {
    const entry = this.#undo.pop();
    if (entry) this.#redo.push(current(entry));
    this.#lastKey = null;
    return entry;
  }

  redo(current: (entry: T) => T): T | undefined {
    const entry = this.#redo.pop();
    if (entry) this.#undo.push(current(entry));
    this.#lastKey = null;
    return entry;
  }
}
