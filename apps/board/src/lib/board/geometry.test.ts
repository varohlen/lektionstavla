import { expect, test } from "vite-plus/test";
import {
  projectWidget,
  rebaseWidget,
  resizeWidget,
  type ResizeCorner,
  type WidgetView,
} from "./geometry";
import type { WidgetInstance } from "./types";

const laptop = { width: 1366, height: 768 };
const fullHd = { width: 1920, height: 1080 };

function make(overrides: Partial<WidgetInstance> = {}): WidgetInstance {
  return {
    id: "bodyText-1",
    type: "bodyText",
    x: 300,
    y: 100,
    w: 900,
    h: 500,
    z: 1,
    boardSize: laptop,
    ...overrides,
  };
}

function right(view: WidgetView) {
  return view.x + view.w;
}

test("is unchanged on the board it was arranged on", () => {
  expect(projectWidget(make(), laptop)).toMatchObject({ x: 300, y: 100, w: 900, h: 500, scale: 1 });
});

test("older widgets without a board size are taken as current pixels", () => {
  const view = projectWidget(make({ boardSize: undefined }), fullHd);
  expect(view).toMatchObject({ x: 300, y: 100, w: 900, h: 500 });
});

test("covers the same share of a bigger screen with the same proportions", () => {
  const view = projectWidget(make({ x: 683, y: 384, w: 683, h: 384 }), {
    width: 2732,
    height: 1536,
  });
  expect(view).toMatchObject({ x: 1366, y: 768, w: 1366, h: 768, textScale: 2 });
});

test("a small window does not change the stored layout", () => {
  const widget = make();
  const small = projectWidget(widget, { width: 700, height: 400 });

  expect(right(small)).toBeLessThanOrEqual(700);
  expect(small.y + small.h).toBeLessThanOrEqual(400);
  expect(projectWidget(widget, laptop)).toMatchObject({ x: 300, y: 100, w: 900, h: 500 });
});

test("keeps edges and avoids new overlaps when proportions change", () => {
  const leftHalf = make({ x: 0, w: 600 });
  const rightHalf = make({ x: 600, w: 766 });

  for (const board of [fullHd, { width: 1400, height: 1050 }, { width: 3000, height: 800 }]) {
    const a = projectWidget(leftHalf, board);
    const b = projectWidget(rightHalf, board);
    expect(a.x).toBe(0);
    expect(right(b)).toBeCloseTo(board.width);
    expect(b.x).toBeGreaterThanOrEqual(right(a) - 0.001);
  }
});

test("does not shrink below the smallest usable size", () => {
  const view = projectWidget(make({ type: "timer", w: 400, h: 200 }), { width: 683, height: 384 });
  expect(view).toMatchObject({ w: 340, h: 170 });
});

test("rebasing keeps what is on screen", () => {
  const widget = make();
  const before = projectWidget(widget, fullHd);
  rebaseWidget(widget, before, fullHd);
  const after = projectWidget(widget, fullHd);

  expect(widget.boardSize).toEqual(fullHd);
  expect(after).toMatchObject({ x: before.x, y: before.y, w: before.w, h: before.h });
  expect(after.textScale).toBeCloseTo(before.textScale);
});

test("Trelson is only unfolded while selected and stays on the board", () => {
  const widget = make({ type: "trelson", x: 0, y: 650, w: 240, h: 96 });
  const folded = projectWidget(widget, laptop);
  const unfolded = projectWidget(widget, laptop, true);

  expect(unfolded.h).toBeGreaterThan(folded.h);
  expect(unfolded.y + unfolded.h).toBeLessThanOrEqual(laptop.height);
  expect(folded.y).toBe(650);
});

test.each<[ResizeCorner, number, number]>([
  ["bottom-right", 50, 40],
  ["bottom-left", -50, 40],
  ["top-right", 50, -40],
  ["top-left", -50, -40],
])("dragging %s outwards grows the widget and pins the opposite corner", (corner, dx, dy) => {
  const widget = make({ x: 200, y: 200, w: 400, h: 300 });
  const start = projectWidget(widget, laptop);
  const next = resizeWidget({ widget, start, corner, dx, dy, board: laptop, snap: false });

  expect(next).toMatchObject({ w: 450, h: 340 });
  if (corner.endsWith("left")) expect(right(next)).toBe(600);
  else expect(next.x).toBe(200);
  if (corner.startsWith("top")) expect(next.y + next.h).toBe(500);
  else expect(next.y).toBe(200);
});

test("resizing stops at the board edge and keeps the proportions", () => {
  const widget = make({ type: "analog", x: 1000, y: 100, w: 300, h: 300 });
  const start = projectWidget(widget, laptop);
  const next = resizeWidget({
    widget,
    start,
    corner: "bottom-right",
    dx: 900,
    dy: 0,
    board: laptop,
    snap: false,
  });

  expect(next.w).toBe(366);
  expect(next.h).toBe(366);
});

test("resizing a heading with two rows does not jump in font size", () => {
  const widget = make({ type: "text", w: 300, h: 120, scaleH: 60 });
  const start = projectWidget(widget, laptop);
  const next = resizeWidget({
    widget,
    start,
    corner: "bottom-right",
    dx: 0,
    dy: 0,
    board: laptop,
    snap: false,
  });

  expect(next.scaleH).toBe(60);
});
