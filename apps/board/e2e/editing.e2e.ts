import { addWidget, deselect, expect, openBoard, test, widget } from "./board";

test("a removed widget comes back with undo", async ({ page }) => {
  await openBoard(page, [widget("analog", { w: 300, h: 300 })]);
  await page.locator(".widget").click({ position: { x: 20, y: 20 } });
  await page.keyboard.press("Delete");
  await expect(page.locator(".widget")).toHaveCount(0);

  await page.keyboard.press("Control+z");
  await expect(page.locator(".widget")).toHaveCount(1);
});

test("typing in a heading keeps the cursor in place", async ({ page }) => {
  await openBoard(page, [widget("text", { textValue: "Ett", w: 300, h: 80, scaleH: 80 })]);
  await page.locator(".widget").click();
  await page.locator(".widget [contenteditable=true]").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" två tre");
  await deselect(page);

  await expect(page.locator(".widget .widget-body")).toHaveText("Ett två tre");
});

test("body text is saved and can be undone", async ({ page }) => {
  await openBoard(page, [widget("bodyText", { h: 300, textValue: "<p>Ett</p>" })]);
  const editor = page.locator(".body-text-editor");
  await editor.locator("p").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" två");
  await expect(editor).toHaveText("Ett två");
  await deselect(page);

  await page.getByLabel("Ångra", { exact: true }).click();
  await expect(editor).toHaveText("Ett");
});

test("every widget can be added", async ({ page }) => {
  await openBoard(page, [widget("date")]);
  await page.getByLabel("Lägg till widget").click();
  const buttons = page.locator('button[aria-label^="Lägg till "]:not([aria-label$=" widget"])');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(15);
  for (let i = 0; i < count; i += 1) await buttons.nth(i).click();

  await expect(page.locator(".widget")).toHaveCount(count + 1);
});

test("names are drawn once each and survive a reload", async ({ page }) => {
  await openBoard(page, [widget("date")]);
  await addWidget(page, "Slumpa elev");
  await page.locator("textarea").fill("Alva\nBilal");
  await deselect(page);

  const name = page.locator(".widget .name");
  await page.getByRole("button", { name: "Slumpa", exact: true }).click();
  await expect(name).toHaveText(/Alva|Bilal/);
  const first = await name.innerText();
  await page.getByRole("button", { name: "Slumpa", exact: true }).click();
  await expect(name).toHaveText(first === "Alva" ? "Bilal" : "Alva");

  await page.reload();
  await expect(name).toHaveText(first === "Alva" ? "Bilal" : "Alva");
});
