import { getTrelsonHeight } from "../components/widgets/trelsonMetrics";
import { config as themeConfig } from "../theme";
import { config as variantConfig, type WidgetType } from "../variant";
import { widgetDefinitions } from "./definitions";
import { clamp, getTrelsonSectionCount } from "./geometry";
import type { BoardSize, WidgetInstance } from "./types";

/** Widgets offered in this build, in menu order. */
export const enabledWidgetTypes = (Object.keys(widgetDefinitions) as WidgetType[]).filter(
  (type) =>
    variantConfig.widgets[type].enabled && (type !== "trelson" || themeConfig.features.trelson),
);

function getStoredFields(
  type: WidgetType,
  stored: Partial<WidgetInstance>,
  resumeClocks: boolean,
): Partial<WidgetInstance> {
  const initial = variantConfig.widgets[type].initialState ?? {};
  return widgetDefinitions[type].restore?.(stored, initial, resumeClocks) ?? {};
}

/** Height that follows from the width, for types that cannot choose it freely. */
function getFixedHeight(widget: WidgetInstance): number | null {
  const { keepAspect, aspectRatio } = widgetDefinitions[widget.type].constraints;

  if (widget.type === "trelson") {
    return getTrelsonHeight(widget.w, getTrelsonSectionCount(widget, false));
  }
  return keepAspect && aspectRatio ? widget.w / aspectRatio : null;
}

/** A new widget at its default place, moved `offset` pixels down and right. */
export function createWidget(
  type: WidgetType,
  board: BoardSize,
  options: { id: string; z?: number; offset?: number },
): WidgetInstance {
  const layout = variantConfig.widgets[type].defaultLayout;
  const { minW, minH } = widgetDefinitions[type].constraints;
  const offset = options.offset ?? 0;
  const w = Math.max(minW, Math.round((layout.w ?? 0) * board.width));
  const h = Math.max(minH, Math.round((layout.scaleH ?? layout.h ?? 0) * board.height));

  const widget: WidgetInstance = {
    id: options.id,
    type,
    x: Math.round(layout.x * board.width) + offset,
    y: Math.round(layout.y * board.height) + offset,
    w,
    h,
    z: options.z ?? layout.z,
    boardSize: { width: board.width, height: board.height },
    ...getStoredFields(type, {}, false),
  };

  if (layout.scaleH !== undefined) widget.scaleH = h;
  widget.h = getFixedHeight(widget) ?? h;
  keepInside(widget, board);

  return widget;
}

function keepInside(widget: WidgetInstance, board: BoardSize) {
  widget.x = clamp(widget.x, 0, Math.max(0, board.width - widget.w));
  widget.y = clamp(widget.y, 0, Math.max(0, board.height - widget.h));
}

function isBoardSize(value: unknown): value is BoardSize {
  const size = value as BoardSize | null | undefined;
  return [size?.width, size?.height].every((side) => Number.isFinite(side) && side! > 0);
}

function restoreWidget(
  stored: Partial<WidgetInstance> | null,
  currentBoard: BoardSize,
  resumeClocks: boolean,
  id: string,
): WidgetInstance | null {
  if (!stored?.type || !enabledWidgetTypes.includes(stored.type)) return null;

  const { type } = stored;
  const { minW, minH, autoWidth } = widgetDefinitions[type].constraints;
  // Older boards do not say what size they were made for.
  const board = isBoardSize(stored.boardSize) ? stored.boardSize : currentBoard;
  const w = clamp(Number(stored.w) || minW, minW, board.width);
  const widget: WidgetInstance = {
    ...createWidget(type, board, { id }),
    ...getStoredFields(type, stored, resumeClocks),
    x: Number(stored.x) || 0,
    y: Number(stored.y) || 0,
    w,
    h: clamp(Number(stored.h) || minH, minH, board.height),
    z: Math.max(1, Math.floor(Number(stored.z) || 1)),
  };

  widget.h = getFixedHeight(widget) ?? widget.h;
  if (autoWidth) {
    widget.scaleH = clamp(Number(stored.scaleH ?? widget.h) || widget.h, minH, board.height);
  }

  keepInside(widget, board);

  return widget;
}

/** Highest number used in ids such as "timer-3". */
export function getHighestIdNumber(widgets: { id?: unknown }[]) {
  return widgets.reduce(
    (highest, widget) => Math.max(highest, Number(/-(\d+)$/.exec(String(widget?.id))?.[1] ?? 0)),
    0,
  );
}

/**
 * Validates the widgets of a stored board. Unknown and disabled types are left
 * out. Missing and repeated ids are replaced, since two widgets with the same
 * id would stop the board from rendering.
 */
export function restoreWidgets(
  stored: Partial<WidgetInstance>[],
  board: BoardSize,
  resumeClocks: boolean,
): WidgetInstance[] {
  const used = new Set<string>();
  let lastNumber = getHighestIdNumber(stored);

  return stored
    .map((widget) => {
      let id = typeof widget?.id === "string" ? widget.id : "";
      if (!id || used.has(id)) id = `${widget?.type}-${(lastNumber += 1)}`;
      used.add(id);

      return restoreWidget(widget, board, resumeClocks, id);
    })
    .filter((widget) => widget !== null)
    .sort((a, b) => a.z - b.z);
}

export function createInitialWidgets(board: BoardSize): WidgetInstance[] {
  return variantConfig.initialBoard.widgets
    .filter((type) => enabledWidgetTypes.includes(type))
    .map((type, index) => createWidget(type, board, { id: `${type}-${index + 1}` }))
    .sort((a, b) => a.z - b.z);
}
