import {
  getTrelsonHeight,
  getTrelsonWidthFromHeight,
  TRELSON_EDIT_SECTION_COUNT,
} from "../components/widgets/trelsonMetrics";
import { widgetDefinitions } from "./definitions";
import type { BoardSize, WidgetInstance } from "./types";

/**
 * Placement of widgets on boards of different sizes.
 *
 * A widget stores its geometry in the pixels of the board it was last arranged
 * on (`widget.boardSize`). What is drawn is a projection of that onto the
 * current board, so shrinking the window or opening the board on a projector
 * never changes the stored layout. Only moving or resizing a widget does, via
 * `rebaseWidget`.
 */
export type WidgetView = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Height that drives the font size of auto-width widgets. */
  scaleH: number;
  /** Current size relative to the stored size. */
  scale: number;
  /** Zoom of the text inside the widget. */
  textScale: number;
};

export type ResizeCorner = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export const GRID_SIZE = 16;

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function snapToGridValue(value: number) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

export function getTrelsonSectionCount(widget: WidgetInstance, selected: boolean) {
  if (selected) return TRELSON_EDIT_SECTION_COUNT;

  const filled = Object.values(widget.trelsonPins ?? {}).filter((pin) => pin.trim().length > 0);

  return Math.max(2, 1 + filled.length);
}

function getScale(widget: WidgetInstance, board: BoardSize) {
  const from = widget.boardSize ?? board;
  const { minW, minH, autoWidth } = widgetDefinitions[widget.type].constraints;
  const fit = Math.min(board.width / from.width, board.height / from.height);

  // The width of auto-width widgets follows their text, so only height counts.
  if (autoWidth) {
    const height = widget.scaleH ?? widget.h;
    return Math.min(Math.max(fit, Math.min(1, minH / height)), board.height / height);
  }

  const smallest = Math.min(1, Math.max(minW / widget.w, minH / widget.h));
  const largest = Math.min(board.width / widget.w, board.height / widget.h);

  return Math.min(Math.max(fit, smallest), largest);
}

/**
 * Keeps the share of free space before and after the widget. Widgets that touch
 * an edge stay there, and widgets that do not overlap still do not.
 */
function projectOffset(offset: number, size: number, from: number, nextSize: number, to: number) {
  if (from === to && size === nextSize) return offset;

  const free = from - size;
  const nextFree = Math.max(0, to - nextSize);

  return free > 0 ? clamp(offset / free, 0, 1) * nextFree : 0;
}

export function projectWidget(
  widget: WidgetInstance,
  board: BoardSize,
  selected = false,
): WidgetView {
  const from = widget.boardSize ?? board;
  const scale = getScale(widget, board);
  const w = Math.min(widget.w * scale, board.width);
  const isTrelson = widget.type === "trelson";
  const storedH = isTrelson
    ? getTrelsonHeight(widget.w, getTrelsonSectionCount(widget, false))
    : widget.h;
  const collapsedH = isTrelson
    ? getTrelsonHeight(w, getTrelsonSectionCount(widget, false))
    : widget.h * scale;
  const h = isTrelson ? getTrelsonHeight(w, getTrelsonSectionCount(widget, selected)) : collapsedH;
  const y = projectOffset(widget.y, storedH, from.height, collapsedH, board.height);

  return {
    x: projectOffset(widget.x, widget.w, from.width, w, board.width),
    // An unfolded Trelson widget must not grow past the bottom of the board.
    y: isTrelson ? clamp(y, 0, Math.max(0, board.height - h)) : y,
    w,
    h,
    scaleH: (widget.scaleH ?? widget.h) * scale,
    scale,
    textScale: (widget.textScale ?? 1) * scale,
  };
}

/** Makes the current board the one the widget's stored geometry refers to. */
export function rebaseWidget(widget: WidgetInstance, view: WidgetView, board: BoardSize) {
  widget.x = view.x;
  widget.y = view.y;
  widget.w = view.w;
  widget.h =
    widget.type === "trelson"
      ? getTrelsonHeight(view.w, getTrelsonSectionCount(widget, false))
      : view.h;
  if (widget.scaleH !== undefined) widget.scaleH = view.scaleH;
  if (widget.type === "bodyText") widget.textScale = view.textScale;
  widget.boardSize = { width: board.width, height: board.height };
}

export function resizeWidget(input: {
  widget: WidgetInstance;
  /** Geometry when the drag started. */
  start: WidgetView;
  corner: ResizeCorner;
  /** Pointer movement since the drag started. */
  dx: number;
  dy: number;
  board: BoardSize;
  snap: boolean;
}): WidgetView {
  const { widget, start, corner, board } = input;
  const constraints = widgetDefinitions[widget.type].constraints;
  const left = corner.endsWith("left");
  const top = corner.startsWith("top");
  // Positive means the widget grows, whichever corner is being dragged. The
  // opposite corner stays where it is and limits how much room there is.
  const dx = left ? -input.dx : input.dx;
  const dy = top ? -input.dy : input.dy;
  const maxW = left ? start.x + start.w : board.width - start.x;
  const maxH = top ? start.y + start.h : board.height - start.y;
  const snap = input.snap ? snapToGridValue : (value: number) => value;

  let w: number;
  let h: number;

  if (widget.type === "trelson") {
    const sections = getTrelsonSectionCount(widget, true);
    const wanted =
      Math.abs(dy) > Math.abs(dx)
        ? getTrelsonWidthFromHeight(start.h + dy, sections)
        : start.w + dx;
    w = clamp(
      snap(wanted),
      constraints.minW,
      Math.min(maxW, getTrelsonWidthFromHeight(maxH, sections)),
    );
    h = getTrelsonHeight(w, sections);
  } else if (constraints.autoWidth) {
    const ratio = Math.max(start.w / start.h, 0.01);
    const growth = Math.abs(dx / ratio) > Math.abs(dy) ? dx / ratio : dy;
    h = clamp(snap(start.h + growth), constraints.minH, maxH);
    w = clamp(h * ratio, constraints.minW, maxW);
  } else if (constraints.keepAspect && constraints.aspectRatio) {
    const ratio = constraints.aspectRatio;
    const wanted = Math.abs(dx) >= Math.abs(dy) ? start.w + dx : (start.h + dy) * ratio;
    w = clamp(
      snap(wanted),
      Math.max(constraints.minW, constraints.minH * ratio),
      Math.min(maxW, maxH * ratio),
    );
    h = w / ratio;
  } else {
    w = clamp(snap(start.w + dx), constraints.minW, maxW);
    h = clamp(snap(start.h + dy), constraints.minH, maxH);
  }

  return {
    ...start,
    x: left ? start.x + start.w - w : start.x,
    y: top ? start.y + start.h - h : start.y,
    w,
    h,
    scaleH: start.scaleH * (h / start.h),
  };
}
