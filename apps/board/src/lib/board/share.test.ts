import { describe, expect, it, vi } from "vite-plus/test";
import { Board } from "./board.svelte";
import { createShareLink, LinkTooLongError, readShareHash } from "./share";

const ORIGIN = "https://tavla.example";

function createBoard() {
  const board = new Board("dark");
  board.size = { width: 1366, height: 768 };
  board.resume(null);
  return board;
}

function add(board: Board, type: Parameters<Board["add"]>[0]) {
  board.add(type);
  return board.selectedId!;
}

const getHash = (url: string) => new URL(url).hash;

async function unpack(url: string) {
  const document = await readShareHash(getHash(url));
  return JSON.stringify(document);
}

describe("share link", () => {
  it("opens as the same board", async () => {
    const board = createBoard();
    board.setText(add(board, "bodyText"), "<p>Räkna uppgift 4–9 på sidan 112 ✏️</p>");
    const { url, omitted } = await createShareLink(board.toPortable("Ma 7B"), ORIGIN);
    expect(omitted).toEqual([]);

    const opened = createBoard();
    expect(opened.open((await readShareHash(getHash(url)))!)).toBe(true);
    expect(opened.toPortable().widgets).toEqual(board.toPortable().widgets);
    expect(opened.libraryId).toBeNull();
  });

  it("keeps the board out of what the browser sends to the server", async () => {
    const { url } = await createShareLink(createBoard().toPortable(), ORIGIN);
    expect(new URL(url).pathname + new URL(url).search).toBe("/");
  });

  it("leaves out names, pictures and exam codes, and says so", async () => {
    const board = createBoard();
    const picker = add(board, "randomName");
    board.setNameList(picker, "Alva Andersson\nBilal Berg");
    board.drawName(picker);
    const groups = add(board, "groups");
    board.setNameList(groups, "Cecilia Carlsson\nDavid Dahl");
    board.makeGroups(groups);
    board.setImage(add(board, "image"), "data:image/png;base64,AAAABBBB", 1.5);
    const trelson = board.toPortable();
    trelson.widgets.push({
      ...trelson.widgets[0],
      id: "trelson-9",
      type: "trelson",
      trelsonPins: { start: "987654", resume: "", submit: "", close: "" },
    });

    const { url, omitted } = await createShareLink(trelson, ORIGIN);
    expect(omitted.toSorted()).toEqual(["Trelson-koder", "bilder", "namnlistor"]);
    const text = await unpack(url);
    expect(text).toContain("trelson-9");
    for (const secret of ["Alva", "Bilal", "Cecilia", "David", "AAAABBBB", "987654"]) {
      expect(text).not.toContain(secret);
    }
    // The board itself keeps everything.
    expect(board.find(picker)?.nameList).toContain("Alva");
  });

  it("refuses a link that would be cut off", async () => {
    const board = createBoard();
    const noise = Array.from({ length: 30_000 }, () => Math.random().toString(36)[2]).join("");
    board.setText(add(board, "bodyText"), noise);
    await expect(createShareLink(board.toPortable(), ORIGIN)).rejects.toThrow(LinkTooLongError);
  });

  it("refuses a board that the link could not open, however short the link", async () => {
    const board = createBoard();
    board.setText(add(board, "bodyText"), "a".repeat(2_000_001));
    await expect(createShareLink(board.toPortable(), ORIGIN)).rejects.toThrow(LinkTooLongError);
  });

  it.each(["#tavla=", "#tavla=%%%", "#tavla=AAAA", "#annat", ""])("ignores %j", async (hash) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await readShareHash(hash)).toBeNull();
  });

  it("stops a small link that unpacks to something huge", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const zeros = new Blob([new Uint8Array(50_000_000)]).stream();
    const packed = await new Response(
      zeros.pipeThrough(new CompressionStream("deflate-raw")),
    ).bytes();
    const hash = `#tavla=${Buffer.from(packed).toString("base64url")}`;
    expect(hash.length).toBeLessThan(100_000);
    expect(await readShareHash(hash)).toBeNull();
  });
});
