import type { Board } from "./board.svelte";
import {
  deleteBoardLibraryItem,
  getBoardLibraryItem,
  listBoardLibraryItems,
  saveBoardLibraryItem,
} from "./libraryStorage";
import type { BoardLibraryItemKind, BoardLibraryItemV1 } from "./types";

/**
 * Saved boards and templates. A board stays linked when opened, so it can be
 * saved again. A template opens as an unlinked copy and is never overwritten
 * by the lesson that starts from it.
 */
export class BoardLibrary {
  items = $state.raw<BoardLibraryItemV1[]>([]);
  #board: Board;

  constructor(board: Board) {
    this.#board = board;
  }

  /** The saved board that is open. */
  get current() {
    return this.items.find((item) => item.id === this.#board.libraryId);
  }

  async refresh() {
    this.items = await listBoardLibraryItems();
  }

  /** After a reload, so that saving never replaces another board than the one shown. */
  dropWrongLink() {
    const { current } = this;
    // Removed in another tab or together with the browser's data.
    const isRemoved = !current;
    // Older versions showed the start layout after an emptied board was reloaded, still linked.
    const isStartLayout = this.#board.defaultLayout && !current?.board.board?.defaultLayout;
    if (isRemoved || isStartLayout) this.#board.libraryId = null;
  }

  async saveAs(name: string, kind: BoardLibraryItemKind) {
    const board = this.#board.toPortable(name);
    const item = await saveBoardLibraryItem({ name, kind, board });
    if (kind === "screen") this.#board.libraryId = item.id;
    await this.refresh();
  }

  async saveCurrent() {
    const item = this.current;
    if (!item) return;

    await saveBoardLibraryItem({ ...item, board: this.#board.toPortable(item.name) });
    await this.refresh();
  }

  async rename(id: string, name: string) {
    // Read again, in case the board was saved in another tab.
    const item = await getBoardLibraryItem(id);
    if (item) {
      const board = { ...item.board, meta: { ...item.board.meta, name } };
      await saveBoardLibraryItem({ ...item, name, board });
    }
    await this.refresh();
  }

  async remove(id: string) {
    await deleteBoardLibraryItem(id);
    if (this.#board.libraryId === id) this.#board.libraryId = null;
    await this.refresh();
  }

  /** The saved item, or null if it was removed in another tab. */
  async read(id: string) {
    const item = await getBoardLibraryItem(id);
    if (!item) await this.refresh();
    return item;
  }
}
