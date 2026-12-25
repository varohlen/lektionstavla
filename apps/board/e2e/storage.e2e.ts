/// <reference types="node" />
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { addWidget, expect, openBoard, test, widget } from "./board";

const heading = widget("text", { textValue: "Original", w: 300, h: 80, scaleH: 80 });

test("a board can be saved, changed and opened again", async ({ page }) => {
  await openBoard(page, [heading]);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByLabel("Namn på den nya tavlan").fill("Ma 7B");
  await page.keyboard.press("Enter");
  await expect(page.locator(".message")).toHaveText("”Ma 7B” är sparad.");
  await page.keyboard.press("Escape");

  await addWidget(page, "Analog klocka");
  await expect(page.locator(".widget")).toHaveCount(2);
  await page.getByLabel("Sparade tavlor").click();
  await page.locator("button.open", { hasText: "Ma 7B" }).click();
  await expect(page.locator(".widget")).toHaveCount(1);
});

test("a board can be exported and imported", async ({ page }, testInfo) => {
  await openBoard(page, [heading]);
  await page.getByLabel("Sparade tavlor").click();
  const downloading = page.waitForEvent("download");
  await page.getByText("Exportera till fil").click();
  const file = testInfo.outputPath("tavla.json");
  await (await downloading).saveAs(file);
  expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ version: 1 });
  await page.keyboard.press("Escape");

  await addWidget(page, "Analog klocka");
  await expect(page.locator(".widget")).toHaveCount(2);
  await page.getByLabel("Sparade tavlor").click();
  await page.locator(".panel input[type=file]").setInputFiles(file);
  await expect(page.locator(".widget")).toHaveCount(1);
  await expect(page.locator(".widget")).toHaveText("Original");
});

test("a dark board is dark from the start and nothing is fetched from elsewhere", async ({
  page,
  baseURL,
}) => {
  const elsewhere: string[] = [];
  page.on("request", (request) => {
    const { protocol, origin } = new URL(request.url());
    if (protocol.startsWith("http") && origin !== baseURL) elsewhere.push(request.url());
  });
  await openBoard(page, [widget("digital")], true);
  await page.waitForLoadState("networkidle");

  await expect(page.locator(".screen-shell")).toHaveAttribute("data-theme", "dark");
  expect(elsewhere).toEqual([]);
});

test("the board keeps its layout when the window shrinks for a while", async ({ page }) => {
  await openBoard(page, [widget("bodyText", { x: 300, w: 900, h: 500, textValue: "<p>x</p>" })]);
  const getBox = () => page.locator(".widget").boundingBox();
  await page.setViewportSize({ width: 700, height: 400 });
  await expect.poll(async () => (await getBox())!.width).toBeLessThan(500);

  await page.setViewportSize({ width: 1366, height: 768 });
  await expect.poll(getBox).toEqual({ x: 300, y: 100, width: 900, height: 500 });
});

async function saveAs(page: Page, name: string, button = "Spara som ny tavla") {
  await page.getByLabel("Sparade tavlor").click();
  await page.getByLabel("Namn på den nya tavlan").fill(name);
  await page.getByRole("button", { name: button }).click();
  await expect(page.locator(".message")).toHaveText(`”${name}” är sparad.`);
  await page.keyboard.press("Escape");
}

async function removeHeading(page: Page) {
  await page.locator(".widget").click();
  await page.getByRole("button", { name: "Ta bort Rubrik" }).click();
  await expect(page.locator(".widget")).toHaveCount(0);
}

test("an emptied board is still empty after a reload, and the saved one is kept", async ({
  page,
}) => {
  await openBoard(page, [heading]);
  await saveAs(page, "Ma 7B");
  await removeHeading(page);

  await page.reload();
  await expect(page.getByText("Lägg till widgets med knappen nedan")).toBeVisible();
  await expect(page.locator(".widget")).toHaveCount(0);

  await page.getByLabel("Sparade tavlor").click();
  await expect(page.locator(".current")).toContainText("Ma 7B");
  await page.locator("button.open", { hasText: "Ma 7B" }).click();
  await expect(page.locator(".widget")).toHaveText("Original");
});

test("an empty board can be saved and opened again", async ({ page }) => {
  await openBoard(page, [heading]);
  await saveAs(page, "Ma 7B");
  await removeHeading(page);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByRole("button", { name: "Spara ändringar" }).click();
  await expect(page.locator(".message")).toHaveText("Ändringarna i ”Ma 7B” är sparade.");
  await page.keyboard.press("Escape");
  await saveAs(page, "Tom mall", "Spara som mall");

  for (const name of ["Ma 7B", "Tom mall"]) {
    await addWidget(page, "Analog klocka");
    await expect(page.locator(".widget")).toHaveCount(1);
    await page.getByLabel("Sparade tavlor").click();
    await page.locator("button.open", { hasText: name }).click();
    await expect(page.locator(".widget")).toHaveCount(0);
  }
});

/** Stores what the older version did when an emptied board was reloaded. Runs at the next load. */
async function linkStartLayout(page: Page) {
  await page.addInitScript(() => {
    const key = "lektionstavla.board.v1";
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored.board.defaultLayout = true;
    stored.widgets = [{ id: "date-1", type: "date" }];
    localStorage.setItem(key, JSON.stringify(stored));
  });
}

test("a start layout that an older version linked to a saved board cannot replace it", async ({
  page,
}) => {
  await openBoard(page, [heading]);
  await saveAs(page, "Ma 7B");
  await linkStartLayout(page);
  await page.reload();
  await page.getByLabel("Sparade tavlor").click();

  await expect(page.locator("button.open", { hasText: "Ma 7B" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Spara ändringar" })).toHaveCount(0);
  await page.locator("button.open", { hasText: "Ma 7B" }).click();
  await expect(page.locator(".widget")).toHaveText("Original");
});

test("undoing a shared link does not bring back the wrong link to a saved board", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openBoard(page, [heading]);
  await saveAs(page, "Ma 7B");
  await page.getByLabel("Sparade tavlor").click();
  await page.getByText("Kopiera länk till tavlan").click();
  await expect(page.locator(".message")).toHaveText("Länken är kopierad.");
  // In the address, but not followed until the page is loaded again.
  await page.evaluate(async () => {
    history.replaceState(null, "", await navigator.clipboard.readText());
  });

  await linkStartLayout(page);
  // The library is read slower than the link.
  await page.addInitScript(() => {
    const getAll = Reflect.get(IDBObjectStore.prototype, "getAll") as () => IDBRequest<unknown[]>;
    IDBObjectStore.prototype.getAll = function () {
      const request = getAll.call(this);
      const late = { result: [] as unknown[], onsuccess: () => {} };
      request.onsuccess = () =>
        setTimeout(() => {
          late.result = request.result;
          late.onsuccess();
        }, 500);
      return late as unknown as IDBRequest<unknown[]>;
    };
  });
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.locator(".widget")).toHaveText("Original");
  await page.getByLabel("Sparade tavlor").click();
  await expect(page.locator("button.open", { hasText: "Ma 7B" })).toBeVisible();

  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(page.getByText("Original")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Spara ändringar" })).toHaveCount(0);
});

test("a wrong link does not survive when the library cannot be read at first", async ({ page }) => {
  await openBoard(page, [heading]);
  await saveAs(page, "Ma 7B");
  await linkStartLayout(page);
  await page.addInitScript(() => {
    const getAll = Reflect.get(IDBObjectStore.prototype, "getAll") as () => IDBRequest<unknown[]>;
    IDBObjectStore.prototype.getAll = () => {
      IDBObjectStore.prototype.getAll = getAll;
      throw new Error("Tillfälligt fel");
    };
  });
  await page.reload();
  // Reads the library again.
  await saveAs(page, "Mall", "Spara som mall");
  await page.getByLabel("Sparade tavlor").click();

  await expect(page.locator("button.open", { hasText: "Ma 7B" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Spara ändringar" })).toHaveCount(0);
});

test("a shared link stays in the address until it can be opened", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openBoard(page, [heading]);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByText("Kopiera länk till tavlan").click();
  await expect(page.locator(".message")).toHaveText("Länken är kopierad.");
  await page.evaluate(async () => {
    history.replaceState(null, "", await navigator.clipboard.readText());
  });
  // The library never answers.
  await page.addInitScript(() => {
    IDBObjectStore.prototype.getAll = () => ({}) as IDBRequest<unknown[]>;
  });
  await page.reload();
  await expect(page.locator(".widget")).toHaveCount(1);

  await page.waitForTimeout(500);
  expect(new URL(page.url()).hash).toContain("#tavla=");
});
