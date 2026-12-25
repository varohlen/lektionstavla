import type { TextWidgetBackgroundVariant, TextWidgetColorVariant } from "../theme";
import { TEXT_WIDGET_FONT_VARIANTS } from "../theme";
import type { WidgetType } from "../variant";
import {
  extendCountdown,
  isCountdown,
  isCountdownRunning,
  resetCountdown,
  runCountdownUntil,
  setCountdown,
  toggleCountdown,
} from "./countdown";
import { widgetDefinitions } from "./definitions";
import {
  clamp,
  projectWidget,
  rebaseWidget,
  resizeWidget,
  snapToGridValue,
  type ResizeCorner,
  type WidgetView,
} from "./geometry";
import { History, keepLiveFields } from "./history";
import { cloneWidgetInstances, createPortableBoardDocument } from "./document";
import { drawName, makeGroups, parseNames } from "./names";
import {
  createInitialWidgets,
  createWidget,
  enabledWidgetTypes,
  getHighestIdNumber,
  restoreWidgets,
} from "./restore";
import { sortSchedule } from "./schedule";
import { finishExpiredCountdowns, getStopwatchElapsed, pauseWidgetClocks } from "./time";
import type {
  BoardSize,
  BoardThemeMode,
  GroupMode,
  PersistedBoardStateV1,
  PortableBoardDocumentV1,
  ScheduleRow,
  StoredBoardStateV1,
  TrafficLightColor,
  TrelsonPins,
  WidgetInstance,
} from "./types";

type PointerDrag = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  /** Geometry on screen when the drag started. */
  start: WidgetView;
  /** False until the pointer moves, so a plain click changes nothing. */
  moved: boolean;
  /** Set when resizing, otherwise the widget is moved. */
  corner?: ResizeCorner;
};

type Settings = {
  theme: BoardThemeMode;
  showGrid: boolean;
  snapToGrid: boolean;
  libraryId: string | null;
};

export type OpenOptions = {
  /** Board in the library that "save" writes to. */
  libraryId?: string | null;
  /** For the teacher's own boards. An empty file is more likely a mistake. */
  allowEmpty?: boolean;
};

type HistoryEntry = {
  widgets: WidgetInstance[];
  defaultLayout: boolean;
  /** Only when the whole board was replaced, such as by opening another one. */
  settings?: Settings;
};

const DEFAULT_SIZE: BoardSize = { width: 1366, height: 768 };
const COPY_OFFSET = 24;

/**
 * The board on screen: its widgets, settings, selection and undo history.
 * Holds no browser APIs. Storage, sound and input are handled by the page.
 */
export class Board {
  widgets = $state<WidgetInstance[]>([]);
  theme = $state<BoardThemeMode>("light");
  showGrid = $state(false);
  snapToGrid = $state(false);
  /** True until the first change. The guide is shown meanwhile. Never true for a linked board. */
  defaultLayout = $state(true);
  /** Board in the library that "save" writes to. */
  libraryId = $state<string | null>(null);
  size = $state<BoardSize>(DEFAULT_SIZE);
  now = $state(new Date());
  selectedId = $state<string | null>(null);
  drag = $state<PointerDrag | null>(null);
  canUndo = $state(false);
  canRedo = $state(false);

  #history = new History<HistoryEntry>();
  #lastIdNumber = 0;

  constructor(theme: BoardThemeMode = "light") {
    this.theme = theme;
  }

  // --- Reading -------------------------------------------------------------

  get ordered() {
    return [...this.widgets].sort((a, b) => a.z - b.z);
  }

  /** True while a timer or stopwatch is running. */
  get clockRunning() {
    return this.widgets.some(
      (widget) =>
        (isCountdown(widget) && isCountdownRunning(widget)) ||
        (widget.type === "stopwatch" && widget.stopwatchRunning === true),
    );
  }

  find(id: string) {
    return this.widgets.find((widget) => widget.id === id);
  }

  getView(widget: WidgetInstance) {
    return projectWidget(widget, this.size, widget.id === this.selectedId);
  }

  isResizing(id: string) {
    return this.drag?.id === id && this.drag.corner !== undefined;
  }

  // --- Loading and saving --------------------------------------------------

  /** Continues with the board from the last visit, clocks included. */
  resume(stored: StoredBoardStateV1 | null) {
    const widgets = restoreWidgets(stored?.widgets ?? [], this.size, true);
    // A board that was emptied stays empty. One that cannot be read starts over.
    const startOver = widgets.length === 0 && stored?.widgets?.length !== 0;

    if (stored) {
      this.snapToGrid = Boolean(stored.board?.snapToGrid ?? stored.snapToGrid);
      this.showGrid = this.snapToGrid || Boolean(stored.board?.showGrid ?? stored.showGrid);
      this.theme = stored.theme === "dark" || stored.board?.darkMode ? "dark" : "light";
    }

    this.defaultLayout =
      startOver || Boolean(stored?.board?.defaultLayout ?? stored?.defaultLayout);
    // Older versions showed the start layout when an emptied board was reloaded, still
    // linked, so that saving replaced the saved board.
    const canLink = !this.defaultLayout && widgets.length === stored?.widgets?.length;
    this.libraryId = canLink && typeof stored.libraryId === "string" ? stored.libraryId : null;
    this.#setWidgets(startOver ? createInitialWidgets(this.size) : widgets);
  }

  /**
   * Opens a saved or imported board. False if nothing in it can be shown.
   * It is linked to `libraryId` only if every widget could be read, since saving
   * would otherwise remove the others from the saved board.
   */
  open(
    document: PortableBoardDocumentV1,
    { libraryId = null, allowEmpty = false }: OpenOptions = {},
  ) {
    const widgets = restoreWidgets(document.widgets, this.size, false);
    if (widgets.length === 0 && !(allowEmpty && document.widgets.length === 0)) return false;

    this.#record("replace");
    if (typeof document.board.darkMode === "boolean") {
      this.theme = document.board.darkMode ? "dark" : "light";
    }
    this.showGrid = Boolean(document.board.showGrid);
    this.snapToGrid = Boolean(document.board.snapToGrid);
    this.libraryId = widgets.length === document.widgets.length ? libraryId : null;
    this.defaultLayout = Boolean(document.board.defaultLayout) && !this.libraryId;
    this.#setWidgets(widgets);

    return true;
  }

  /** The board has been saved in the library. */
  link(libraryId: string) {
    this.libraryId = libraryId;
    this.defaultLayout = false;
  }

  reset() {
    this.#record("replace");
    this.theme = "light";
    this.showGrid = false;
    this.snapToGrid = false;
    this.defaultLayout = true;
    this.libraryId = null;
    this.#setWidgets(createInitialWidgets(this.size));
  }

  /** Copy to keep or share, with all clocks paused. */
  toPortable(name?: string): PortableBoardDocumentV1 {
    const widgets = cloneWidgetInstances(this.widgets);
    for (const widget of widgets) pauseWidgetClocks(widget);

    return createPortableBoardDocument({
      ...this.#getFlags(),
      widgets,
      meta: { name, exportedAt: new Date().toISOString() },
    });
  }

  /** Everything needed to continue after a reload. */
  toPersisted(): PersistedBoardStateV1 {
    return {
      theme: this.theme,
      libraryId: this.libraryId,
      ...createPortableBoardDocument({ ...this.#getFlags(), widgets: this.widgets }),
    };
  }

  // --- Undo ----------------------------------------------------------------

  undo() {
    this.#apply(this.#history.undo((entry) => this.#takeSnapshot(entry.settings !== undefined)));
  }

  redo() {
    this.#apply(this.#history.redo((entry) => this.#takeSnapshot(entry.settings !== undefined)));
  }

  // --- Arranging -----------------------------------------------------------

  add(type: WidgetType) {
    if (!enabledWidgetTypes.includes(type)) return;

    this.#record();
    const sameType = this.widgets.filter((widget) => widget.type === type).length;
    const widget = createWidget(type, this.size, {
      id: this.#nextId(type),
      z: this.#getTopZ() + 1,
      offset: sameType * COPY_OFFSET,
    });

    if (widget.nameList !== undefined) {
      // The class is usually the same as in the widget added before.
      widget.nameList = this.widgets.findLast((other) => other.nameList)?.nameList ?? "";
    }

    this.widgets.push(widget);
    this.defaultLayout = false;
    this.selectedId = widget.id;
  }

  duplicate(id: string) {
    const source = this.find(id);
    if (!source) return;

    this.#record();
    const view = this.getView(source);
    const [copy] = cloneWidgetInstances([source]);
    copy.id = this.#nextId(source.type);
    copy.z = this.#getTopZ() + 1;
    this.#place(copy, { ...view, x: view.x + COPY_OFFSET, y: view.y + COPY_OFFSET });

    this.widgets.push(copy);
    this.defaultLayout = false;
    this.selectedId = copy.id;
  }

  remove(id: string) {
    this.#record();
    this.widgets = this.widgets.filter((widget) => widget.id !== id);
    this.defaultLayout = false;
    if (this.selectedId === id) this.selectedId = null;
  }

  moveLayer(id: string, direction: "forward" | "backward") {
    const ordered = this.ordered;
    const index = ordered.findIndex((widget) => widget.id === id);
    const target = direction === "forward" ? index + 1 : index - 1;
    if (index === -1 || !ordered[target]) return;

    this.#record();
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    // Numbered again, since widgets from a file can share a layer.
    ordered.forEach((widget, position) => (widget.z = position + 1));
  }

  startDrag(event: PointerEvent, id: string, corner?: ResizeCorner) {
    const widget = this.find(id);
    if (!widget) return;

    this.drag = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start: this.getView(widget),
      moved: false,
      corner,
    };
  }

  moveDrag(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;

    const widget = this.find(drag.id);
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!widget || (!drag.moved && dx === 0 && dy === 0)) return;

    if (!drag.moved) {
      this.#record();
      drag.moved = true;
    }

    const { start, corner } = drag;

    if (corner) {
      const snap = this.snapToGrid;
      const next = resizeWidget({ widget, start, corner, dx, dy, board: this.size, snap });
      rebaseWidget(widget, next, this.size);
      return;
    }

    const snap = this.snapToGrid ? snapToGridValue : (value: number) => value;
    this.#place(widget, { ...start, x: snap(start.x + dx), y: snap(start.y + dy) });
  }

  endDrag(event: PointerEvent) {
    if (event.pointerId === this.drag?.pointerId) this.drag = null;
  }

  /** The browser has measured a widget whose size follows its text. */
  setMeasuredSize(id: string, size: BoardSize) {
    const widget = this.find(id);
    if (!widget) return;

    const { minW, autoWidth } = widgetDefinitions[widget.type].constraints;
    if (!autoWidth) return;

    const view = this.getView(widget);
    const w = clamp(size.width, minW, this.size.width - view.x);
    const h =
      widget.type === "text"
        ? Math.max(view.scaleH, Math.min(size.height, this.size.height - view.y))
        : view.scaleH;

    if (Math.abs(view.w - w) < 1 && Math.abs(view.h - h) < 1) return;

    widget.w = w / view.scale;
    widget.h = h / view.scale;
  }

  toggleSnapToGrid() {
    this.snapToGrid = !this.snapToGrid;
    if (this.snapToGrid) this.showGrid = true;
  }

  toggleTheme() {
    this.theme = this.theme === "light" ? "dark" : "light";
  }

  // --- Clocks ----------------------------------------------------------------

  /**
   * Advances the clock and returns countdowns that just finished. Running ones
   * are derived from their deadline when shown and not written back every
   * second, which would also save the board every second.
   */
  tick(): WidgetInstance[] {
    this.now = new Date();
    return finishExpiredCountdowns(this.widgets, this.now.getTime());
  }

  setCountdown(id: string, seconds: number) {
    const widget = this.find(id);
    if (isCountdown(widget)) setCountdown(widget, seconds);
  }

  toggleCountdown(id: string) {
    this.now = new Date();
    const widget = this.find(id);
    if (isCountdown(widget)) toggleCountdown(widget, this.now.getTime());
  }

  resetCountdown(id: string) {
    const widget = this.find(id);
    if (isCountdown(widget)) resetCountdown(widget);
  }

  extendCountdown(id: string, seconds: number) {
    this.now = new Date();
    const widget = this.find(id);
    if (isCountdown(widget)) extendCountdown(widget, seconds, this.now.getTime());
  }

  runCountdownUntil(id: string, time: string) {
    this.now = new Date();
    const widget = this.find(id);
    return isCountdown(widget) ? runCountdownUntil(widget, time, this.now) : "invalid";
  }

  toggleStopwatch(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "stopwatch") return;

    if (widget.stopwatchRunning) {
      pauseWidgetClocks(widget);
    } else {
      widget.stopwatchStartTime = Date.now();
      widget.stopwatchRunning = true;
    }
  }

  resetStopwatch(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "stopwatch") return;

    widget.stopwatchStartTime = null;
    widget.stopwatchAccumulated = 0;
    widget.stopwatchRunning = false;
    widget.stopwatchLaps = [];
  }

  lapStopwatch(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "stopwatch") return;

    widget.stopwatchLaps = [getStopwatchElapsed(widget), ...(widget.stopwatchLaps ?? [])];
  }

  // --- Content -----------------------------------------------------------------

  setText(id: string, value: string) {
    // Leaving a heading reports its text again. That is nothing to undo.
    if (this.find(id)?.textValue === value) return;

    this.#edit(id, "text", (widget) => {
      // The width of a heading follows its text. Placing it on this board first
      // keeps it from sliding sideways while typing.
      if (widget.type === "text") rebaseWidget(widget, this.getView(widget), this.size);
      widget.textValue = value;
    });
  }

  toggleTextFont(id: string) {
    this.#edit(id, null, (widget) => {
      const index = TEXT_WIDGET_FONT_VARIANTS.indexOf(widget.textFont!);
      widget.textFont = TEXT_WIDGET_FONT_VARIANTS[(index + 1) % TEXT_WIDGET_FONT_VARIANTS.length];
    });
  }

  setTextBackground(id: string, background: TextWidgetBackgroundVariant) {
    this.#edit(id, null, (widget) => (widget.textBackground = background));
  }

  setTextColor(id: string, color: TextWidgetColorVariant) {
    this.#edit(id, null, (widget) => (widget.textColor = color));
  }

  setQrValue(id: string, value: string) {
    this.#edit(id, null, (widget) => (widget.qrValue = value));
  }

  setTrelsonPin(id: string, field: keyof TrelsonPins, value: string) {
    this.#edit(id, field, (widget) => {
      widget.trelsonPins![field] = value.replace(/\D/g, "").slice(0, 8);
    });
  }

  setScheduleRows(id: string, rows: ScheduleRow[]) {
    this.#edit(id, "rows", (widget) => (widget.scheduleRows = rows));
  }

  sortSchedule(id: string) {
    const widget = this.find(id);
    if (widget?.scheduleRows) {
      const rows = widget.scheduleRows.filter((row) => row.time || row.text.trim());
      widget.scheduleRows = sortSchedule(rows);
    }
  }

  setNameList(id: string, nameList: string) {
    this.#edit(id, "names", (widget) => {
      widget.nameList = nameList;
      widget.pickerCurrent = undefined;
      widget.pickerRemaining = undefined;
      if (widget.groupResult) widget.groupResult = [];
    });
  }

  drawName(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "randomName") return;

    const drawn = drawName(
      parseNames(widget.nameList),
      widget.pickerRemaining,
      widget.pickerCurrent,
    );
    if (!drawn) return;

    widget.pickerCurrent = drawn.name;
    widget.pickerRemaining = drawn.remaining;
  }

  restartNames(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "randomName") return;

    widget.pickerCurrent = undefined;
    widget.pickerRemaining = undefined;
  }

  setGrouping(id: string, mode: GroupMode, number: number) {
    this.#edit(id, "grouping", (widget) => {
      widget.groupMode = mode;
      widget.groupNumber = clamp(Math.floor(number) || 1, 1, 40);
    });
  }

  makeGroups(id: string) {
    const widget = this.find(id);
    if (widget?.type !== "groups") return;

    widget.groupResult = makeGroups(
      parseNames(widget.nameList),
      widget.groupMode ?? "count",
      widget.groupNumber ?? 4,
    );
  }

  setTrafficLight(id: string, color: TrafficLightColor) {
    const widget = this.find(id);
    if (widget?.type === "trafficLight") widget.trafficLight = color;
  }

  setTrafficLabel(id: string, color: TrafficLightColor, label: string) {
    this.#edit(id, color, (widget) => {
      widget.trafficLabels![color] = label;
    });
  }

  setNoiseLimit(id: string, limit: number) {
    this.#edit(id, "limit", (widget) => (widget.noiseLimit = limit));
  }

  /** Sets the picture and gives the widget its proportions. */
  setImage(id: string, src: string, proportions: number) {
    this.#edit(id, null, (widget) => {
      const view = this.getView(widget);
      const room = { width: this.size.width - view.x, height: this.size.height - view.y };
      const w = Math.min(view.w, room.width, room.height * proportions);

      widget.imageSrc = src;
      rebaseWidget(widget, { ...view, w, h: w / proportions }, this.size);
    });
  }

  // --- Internals ---------------------------------------------------------------

  #edit(id: string, mergeKey: string | null, change: (widget: WidgetInstance) => void) {
    const widget = this.find(id);
    if (!widget) return;

    this.#record("edit", mergeKey && `${id}:${mergeKey}`);
    change(widget);
  }

  /** Call before a change that can be undone. */
  #record(kind: "edit" | "replace" = "edit", mergeKey: string | null = null) {
    this.#history.record(() => this.#takeSnapshot(kind === "replace"), mergeKey, Date.now());
    this.#syncHistoryFlags();
  }

  #takeSnapshot(withSettings: boolean): HistoryEntry {
    return {
      widgets: cloneWidgetInstances(this.widgets),
      defaultLayout: this.defaultLayout,
      settings: withSettings
        ? {
            theme: this.theme,
            showGrid: this.showGrid,
            snapToGrid: this.snapToGrid,
            libraryId: this.libraryId,
          }
        : undefined,
    };
  }

  #apply(entry: HistoryEntry | undefined) {
    this.#syncHistoryFlags();
    if (!entry) return;

    const selectedId = this.selectedId;

    if (entry.settings) {
      Object.assign(this, entry.settings);
      this.#setWidgets(entry.widgets);
    } else {
      this.#setWidgets(keepLiveFields(entry.widgets, cloneWidgetInstances(this.widgets)));
    }

    this.defaultLayout = entry.defaultLayout && !this.libraryId;
    if (selectedId && this.find(selectedId)) this.selectedId = selectedId;
  }

  #syncHistoryFlags() {
    this.canUndo = this.#history.canUndo;
    this.canRedo = this.#history.canRedo;
  }

  #setWidgets(widgets: WidgetInstance[]) {
    this.widgets = widgets;
    this.selectedId = null;
    this.drag = null;
    // Never lower, so an undone widget does not share its id with a new one.
    this.#lastIdNumber = Math.max(this.#lastIdNumber, getHighestIdNumber(widgets));
  }

  #nextId(type: WidgetType) {
    this.#lastIdNumber += 1;
    return `${type}-${this.#lastIdNumber}`;
  }

  #getTopZ() {
    return this.widgets.reduce((top, widget) => Math.max(top, widget.z), 0);
  }

  #place(widget: WidgetInstance, view: WidgetView) {
    rebaseWidget(
      widget,
      {
        ...view,
        x: clamp(view.x, 0, Math.max(0, this.size.width - view.w)),
        y: clamp(view.y, 0, Math.max(0, this.size.height - view.h)),
      },
      this.size,
    );
  }

  #getFlags() {
    return {
      theme: this.theme,
      showGrid: this.showGrid,
      snapToGrid: this.snapToGrid,
      defaultLayout: this.defaultLayout,
    };
  }
}
