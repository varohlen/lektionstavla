import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Board } from "./board.svelte";

const NOW = new Date("2026-01-15T10:00:00");

function createBoard() {
  const board = new Board();
  board.size = { width: 1366, height: 768 };
  board.resume(null);
  return board;
}

/** Adds a widget and returns its id. */
function add(board: Board, type: Parameters<Board["add"]>[0]) {
  board.add(type);
  return board.selectedId!;
}

const pointer = (clientX: number, clientY: number) =>
  ({ pointerId: 1, clientX, clientY }) as PointerEvent;

function dragBy(board: Board, id: string, dx: number, dy: number) {
  board.startDrag(pointer(0, 0), id);
  board.moveDrag(pointer(dx / 2, dy / 2));
  board.moveDrag(pointer(dx, dy));
  board.endDrag(pointer(dx, dy));
}

beforeEach(() => void vi.useFakeTimers({ now: NOW }));
afterEach(() => void vi.useRealTimers());

describe("undo", () => {
  it("has nothing to undo on a fresh board", () => {
    const board = createBoard();
    expect(board.canUndo).toBe(false);
    expect(board.widgets.map((widget) => widget.type)).toEqual(["logo", "digital", "date"]);
  });

  it("brings back a removed widget, and removes it again", () => {
    const board = createBoard();
    const id = add(board, "text");
    board.setText(id, "Hej");
    board.remove(id);

    board.undo();
    expect(board.find(id)?.textValue).toBe("Hej");
    board.redo();
    expect(board.find(id)).toBeUndefined();
    expect(board.canRedo).toBe(false);
  });

  it("treats a drag as one step and a click as none", () => {
    const board = createBoard();
    const id = add(board, "timer");
    const { x, y } = board.find(id)!;

    dragBy(board, id, 0, 0);
    dragBy(board, id, 60, 40);
    expect(board.find(id)).toMatchObject({ x: x + 60, y: y + 40 });

    board.undo();
    expect(board.find(id)).toMatchObject({ x, y });
    board.undo();
    expect(board.find(id)).toBeUndefined();
  });

  it("undoes text typed in one go together", () => {
    const board = createBoard();
    const id = add(board, "text");
    for (const text of ["H", "He", "Hej"]) board.setText(id, text);
    vi.advanceTimersByTime(5000);
    board.setText(id, "Hej!");
    vi.advanceTimersByTime(5000);
    board.setText(id, "Hej!");

    board.undo();
    expect(board.find(id)?.textValue).toBe("Hej");
    board.undo();
    expect(board.find(id)?.textValue).toBe("Skriv rubrik");
  });

  it("does not stop a timer or change what the lesson has drawn", () => {
    const board = createBoard();
    const timer = add(board, "timer");
    const names = add(board, "randomName");
    board.setNameList(names, "Alva\nBilal");
    board.remove(add(board, "qrcode"));

    board.toggleCountdown(timer);
    board.drawName(names);
    const drawn = board.find(names)!.pickerCurrent;
    board.undo();

    expect(board.find(timer)?.timerRunning).toBe(true);
    expect(board.find(names)?.pickerCurrent).toBe(drawn);
  });

  it("goes back to the previous board after opening another", () => {
    const board = createBoard();
    const saved = board.toPortable("Sparad");
    const id = add(board, "analog");
    board.theme = "dark";
    board.libraryId = "min-tavla";

    expect(board.open(saved, { libraryId: "annan-tavla" })).toBe(true);
    expect(board).toMatchObject({ theme: "light", libraryId: "annan-tavla" });
    expect(board.find(id)).toBeUndefined();

    board.undo();
    expect(board).toMatchObject({ theme: "dark", libraryId: "min-tavla" });
    expect(board.find(id)?.type).toBe("analog");

    board.redo();
    expect(board).toMatchObject({ theme: "light", libraryId: "annan-tavla" });
  });

  it("does not draw names from a list that was undone", () => {
    const board = createBoard();
    const id = add(board, "randomName");
    board.setNameList(id, "Alva\nBilal");
    board.drawName(id);
    const drawn = board.find(id)?.pickerCurrent;
    vi.advanceTimersByTime(5000);
    board.setNameList(id, "Cecilia\nDavid");
    board.drawName(id);

    board.undo();
    expect(board.find(id)?.pickerCurrent).toBe(drawn);
    board.drawName(id);
    expect(["Alva", "Bilal"]).toContain(board.find(id)?.pickerCurrent);

    board.redo();
    board.drawName(id);
    expect(["Cecilia", "David"]).toContain(board.find(id)?.pickerCurrent);
  });

  it("does not show groups from a list that was undone", () => {
    const board = createBoard();
    const id = add(board, "groups");
    board.setNameList(id, "Alva\nBilal");
    vi.advanceTimersByTime(5000);
    board.setNameList(id, "Cecilia\nDavid");
    board.makeGroups(id);

    board.undo();
    expect(board.find(id)?.groupResult?.flat() ?? []).toEqual([]);
  });

  it("keeps drawn names when something else is undone", () => {
    const board = createBoard();
    const id = add(board, "randomName");
    board.setNameList(id, "Alva\nBilal");
    dragBy(board, id, 40, 40);
    board.drawName(id);
    const drawn = board.find(id)?.pickerCurrent;

    board.undo();
    expect(board.find(id)?.pickerCurrent).toBe(drawn);
  });

  it("can undo clearing the board", () => {
    const board = createBoard();
    const id = add(board, "analog");
    board.reset();
    expect(board.defaultLayout).toBe(true);
    board.undo();
    expect(board.find(id)).toBeDefined();
    expect(board.defaultLayout).toBe(false);
  });
});

describe("widgets", () => {
  it("never reuses an id, not even after undo", () => {
    const board = createBoard();
    const first = add(board, "timer");
    board.undo();
    expect(add(board, "timer")).not.toBe(first);
  });

  it("duplicates with a copy of its own contents", () => {
    const board = createBoard();
    const id = add(board, "schedule");
    board.setScheduleRows(id, [{ time: "08:15", text: "Start" }]);
    board.duplicate(id);
    const copy = board.find(board.selectedId!)!;

    copy.scheduleRows![0].text = "Ändrad";
    expect(copy.id).not.toBe(id);
    expect(board.find(id)?.scheduleRows?.[0].text).toBe("Start");
  });

  it("starts the next name widget with the same class", () => {
    const board = createBoard();
    board.setNameList(add(board, "randomName"), "Alva\nBilal");
    expect(board.find(add(board, "groups"))?.nameList).toBe("Alva\nBilal");
  });

  it("forgets groups and drawn names when the class changes", () => {
    const board = createBoard();
    const groups = add(board, "groups");
    board.setNameList(groups, "Alva\nBilal");
    board.makeGroups(groups);
    expect(board.find(groups)?.groupResult?.flat()).toHaveLength(2);
    board.setNameList(groups, "Cecilia");
    expect(board.find(groups)?.groupResult).toEqual([]);
  });

  it("swaps layers and stops at the top", () => {
    const board = createBoard();
    const lower = add(board, "text");
    const upper = add(board, "timer");

    board.moveLayer(lower, "forward");
    expect(board.ordered.at(-1)?.id).toBe(lower);
    board.moveLayer(lower, "forward");
    expect(board.ordered.at(-1)?.id).toBe(lower);
    expect(board.ordered.at(-2)?.id).toBe(upper);
  });

  it("moves a widget past another in the same layer", () => {
    const board = createBoard();
    const flags = { showGrid: false, snapToGrid: false, defaultLayout: false };
    const widgets = ["text-1", "text-2"].map((id) => ({ id, type: "text", z: 1 }));
    board.open({ version: 1, board: flags, widgets } as never);

    board.moveLayer("text-1", "forward");
    expect(board.ordered.map((widget) => widget.id)).toEqual(["text-2", "text-1"]);
    board.moveLayer("text-1", "backward");
    expect(board.ordered.map((widget) => widget.id)).toEqual(["text-1", "text-2"]);
  });

  it("gives a picture its proportions and keeps it on the board", () => {
    const board = createBoard();
    const id = add(board, "image");
    board.setImage(id, "data:image/webp;base64,AAAA", 0.5);
    const { w, h, y } = board.getView(board.find(id)!);
    expect(w / h).toBeCloseTo(0.5);
    expect(y + h).toBeLessThanOrEqual(768);
  });
});

describe("storage", () => {
  it("continues where it was after a reload, clocks included", () => {
    const board = createBoard();
    const timer = add(board, "timer");
    board.toggleCountdown(timer);
    board.theme = "dark";
    board.libraryId = "min-tavla";

    const next = new Board();
    next.size = board.size;
    next.resume(JSON.parse(JSON.stringify(board.toPersisted())));

    expect(next).toMatchObject({ theme: "dark", libraryId: "min-tavla", canUndo: false });
    expect(next.toPersisted()).toEqual(board.toPersisted());
    expect(next.clockRunning).toBe(true);
  });

  it("pauses clocks in the copy but not on the board", () => {
    const board = createBoard();
    const timer = add(board, "timer");
    board.toggleCountdown(timer);
    vi.advanceTimersByTime(60_000);

    const copy = board.toPortable().widgets.find((widget) => widget.id === timer);
    expect(copy).toMatchObject({ timerRunning: false, timerRemaining: 14 * 60 });
    expect(board.clockRunning).toBe(true);
  });

  it("reads boards with flags at the top level", () => {
    const board = createBoard();
    board.resume({
      version: 1,
      theme: "dark",
      snapToGrid: true,
      defaultLayout: false,
      widgets: [{ id: "text-1", type: "text", textValue: "Gammal" }],
    } as never);
    expect(board).toMatchObject({ theme: "dark", snapToGrid: true, showGrid: true });
    expect(board.widgets[0].textValue).toBe("Gammal");
  });

  it("keeps the board when a file has nothing to show", () => {
    const board = createBoard();
    const before = board.widgets;
    const empty = { showGrid: false, snapToGrid: false, defaultLayout: false };
    expect(board.open({ version: 1, board: empty, widgets: [] })).toBe(false);
    expect(board.widgets).toBe(before);
    expect(board.canUndo).toBe(false);
  });

  it("stays empty and linked after a reload when everything was removed", () => {
    const board = createBoard();
    board.libraryId = "min-tavla";
    for (const { id } of board.widgets) board.remove(id);

    const next = new Board();
    next.resume(JSON.parse(JSON.stringify(board.toPersisted())));
    expect(next).toMatchObject({ widgets: [], defaultLayout: false, libraryId: "min-tavla" });
  });

  it.each([
    ["none of the widgets", [{ type: "okänd" }, null]],
    ["only some of the widgets", [{ type: "okänd" }, { type: "text" }]],
    ["no list of widgets", undefined],
  ])("is not linked after a reload that could read %s", (_, widgets) => {
    const board = new Board();
    board.resume({ version: 1, libraryId: "min-tavla", widgets } as never);
    expect(board.widgets).not.toHaveLength(0);
    expect(board.libraryId).toBeNull();
  });

  it("drops the link that an older version left on the start layout", () => {
    const board = new Board();
    board.resume({ ...createBoard().toPersisted(), libraryId: "min-tavla" });
    expect(board).toMatchObject({ defaultLayout: true, libraryId: null });
  });

  it("keeps the link to a start layout that was saved, also after undo", () => {
    const board = createBoard();
    const id = add(board, "timer");
    board.link("min-tavla");
    board.remove(id);
    board.undo();
    board.undo();
    expect(board.widgets).toHaveLength(3);

    const next = new Board();
    next.resume(JSON.parse(JSON.stringify(board.toPersisted())));
    expect(next.libraryId).toBe("min-tavla");
  });

  it("opens an empty board from the library", () => {
    const board = createBoard();
    const flags = { showGrid: true, snapToGrid: false, defaultLayout: false };
    const options = { libraryId: "tom-tavla", allowEmpty: true };
    expect(board.open({ version: 1, board: flags, widgets: [] }, options)).toBe(true);
    expect(board).toMatchObject({ widgets: [], showGrid: true, libraryId: "tom-tavla" });

    board.undo();
    expect(board.widgets).toHaveLength(3);
    expect(board.libraryId).toBeNull();
  });

  it("does not open a saved board when none of it can be read", () => {
    const board = createBoard();
    const flags = { showGrid: false, snapToGrid: false, defaultLayout: false };
    const unreadable = { version: 1, board: flags, widgets: [{ type: "okänd" }] } as never;
    expect(board.open(unreadable, { libraryId: "trasig", allowEmpty: true })).toBe(false);
    expect(board).toMatchObject({ libraryId: null, canUndo: false });
  });

  it("opens a partly readable board without the link, so saving keeps the rest", () => {
    const board = createBoard();
    const flags = { showGrid: false, snapToGrid: false, defaultLayout: false };
    const widgets = [{ type: "okänd" }, { type: "text", textValue: "Kvar" }];
    const document = { version: 1, board: flags, widgets } as never;
    expect(board.open(document, { libraryId: "min-tavla" })).toBe(true);
    expect(board.widgets).toHaveLength(1);
    expect(board.libraryId).toBeNull();
  });
});
