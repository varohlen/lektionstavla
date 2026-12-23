import { expect, test as base, type Page } from "@playwright/test";

const BOARD_KEY = "lektionstavla.board.v1";

type StoredWidget = { id: string; type: string; [field: string]: unknown };

export function widget(type: string, fields: Record<string, unknown> = {}): StoredWidget {
  return { id: `${type}-1`, type, x: 100, y: 100, w: 400, h: 220, z: 1, ...fields };
}

/** Opens the page with these widgets already on the board. */
export async function openBoard(page: Page, widgets: StoredWidget[], darkMode = false) {
  const board = { darkMode, showGrid: false, snapToGrid: false, defaultLayout: false };
  const stored = { version: 1, theme: darkMode ? "dark" : "light", board, widgets };

  await page.addInitScript(
    ([key, value]) => {
      // Only the first time, so that a reload shows what the page saved.
      if (sessionStorage.getItem("e2e")) return;
      sessionStorage.setItem("e2e", "1");
      localStorage.setItem(key, value);
    },
    [BOARD_KEY, JSON.stringify(stored)],
  );
  await page.goto("/");
  await expect(page.locator(".widget")).toHaveCount(widgets.length);
}

export async function addWidget(page: Page, name: string) {
  await page.getByLabel("Lägg till widget").click();
  await page.getByLabel(`Lägg till ${name}`, { exact: true }).click();
  await page.keyboard.press("Escape");
}

/** Clicks beside all widgets. */
export async function deselect(page: Page) {
  await page.mouse.click(1340, 20);
}

/** Fails the test if the page throws an error. */
export const test = base.extend<{ pageErrors: void }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
