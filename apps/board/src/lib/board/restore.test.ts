import { describe, expect, it } from "vite-plus/test";
import { widgetDefinitions } from "./definitions";
import { createWidget, enabledWidgetTypes, restoreWidgets } from "./restore";
import type { WidgetInstance } from "./types";

const board = { width: 1366, height: 768 };
const restore = (widget: unknown, resumeClocks = false) =>
  restoreWidgets([widget as Partial<WidgetInstance>], board, resumeClocks)[0];

describe("every widget type", () => {
  it.each(enabledWidgetTypes)("%s is the same after being stored and read", (type) => {
    const widget = createWidget(type, board, { id: `${type}-1` });
    expect(restore(JSON.parse(JSON.stringify(widget)))).toEqual(widget);
  });

  it.each(enabledWidgetTypes)("%s survives broken fields", (type) => {
    const fresh = createWidget(type, board, { id: "a" });
    const fields = Object.keys(fresh);
    // Fields without a start value may be filled in or not.
    const required = Object.entries(fresh).filter(([, value]) => value !== undefined);
    const getKind = (value: unknown) => (Array.isArray(value) ? "array" : typeof value);
    const { minW } = widgetDefinitions[type].constraints;

    for (const broken of [null, 7, "x", {}, [null, 7], -1]) {
      const stored = Object.fromEntries(fields.map((field) => [field, broken]));
      const widget = restore({ ...stored, type });
      for (const [field, value] of required) {
        expect(getKind(widget[field as keyof WidgetInstance]), field).toBe(getKind(value));
      }
      expect(widget.w).toBeGreaterThanOrEqual(minW);
      expect(widget.h).toBeGreaterThan(20);
      expect(widget.x + widget.w).toBeLessThanOrEqual(board.width);
    }
  });
});

describe("restoreWidgets", () => {
  it("leaves out unknown widgets and gives every widget its own id", () => {
    const widgets = restoreWidgets(
      [
        { id: "text-4", type: "text", z: 2 },
        { id: "text-4", type: "text", z: 1 },
        { type: "date", z: 3 },
        { id: "x", type: "okänd" as never },
        null as never,
      ],
      board,
      false,
    );
    expect(widgets.map((widget) => widget.id)).toEqual(["text-5", "text-4", "date-6"]);
  });

  it("only accepts pictures stored in the board itself", () => {
    const image = (imageSrc: string) => restore({ type: "image", imageSrc }).imageSrc;
    const picture = "data:image/webp;base64,UklGRg==";

    expect(image(picture)).toBe(picture);
    expect(image("https://example.com/pixel.png")).toBeUndefined();
    expect(image("data:image/svg+xml;base64,PHN2Zz4=")).toBeUndefined();
    expect(image("javascript:alert(1)")).toBeUndefined();
  });

  it("continues clocks only when asked to", () => {
    const timer = { type: "timer", timerDuration: 60, timerRunning: true, timerEndsAt: 5000 };
    expect(restore(timer, true)).toMatchObject({ timerRunning: true, timerEndsAt: 5000 });
    expect(restore(timer)).toMatchObject({ timerRunning: false, timerEndsAt: null });
    expect(restore({ ...timer, timerEndsAt: "snart" }, true).timerRunning).toBe(false);
  });
});
