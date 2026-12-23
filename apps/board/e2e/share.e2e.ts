import { addWidget, deselect, expect, openBoard, test, widget } from "./board";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test("a board can be sent as a link, without the name list", async ({ page, browser }) => {
  await openBoard(page, [
    widget("text", { textValue: "Prov på fredag", w: 500, h: 80, scaleH: 80 }),
  ]);
  await addWidget(page, "Slumpa elev");
  await page.locator("textarea").fill("Alva\nBilal");
  await deselect(page);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByText("Kopiera länk till tavlan").click();
  await expect(page.locator(".message")).toHaveText(
    "Länken är kopierad. Följer inte med: namnlistor.",
  );
  const link = await page.evaluate(() => navigator.clipboard.readText());

  // Someone else, with nothing saved.
  const other = await (await browser.newContext()).newPage();
  const sent: string[] = [];
  other.on("request", (request) => sent.push(request.url()));
  await other.goto(link);
  await expect(other.locator(".widget")).toHaveCount(2);
  await expect(other.getByText("Prov på fredag")).toBeVisible();
  await expect(other.getByText("Klicka för att lägga till namn")).toBeVisible();
  // The address no longer opens it again, over what is changed from now on.
  expect(new URL(other.url()).hash).toBe("");

  await other.getByText("Prov på fredag").click();
  await other.keyboard.press("Escape");
  await other.reload();
  await expect(other.locator(".widget")).toHaveCount(2);
  await other.context().close();
});

test("a link also asks when only the start layout has been moved", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".widget")).toHaveCount(3);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByText("Kopiera länk till tavlan").click();
  await expect(page.locator(".message")).toHaveText("Länken är kopierad.");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  await page.keyboard.press("Escape");

  const clock = page.locator(".widget").last();
  const before = (await clock.boundingBox())!;
  await clock.click();
  await page.mouse.move(before.x + 20, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 320, before.y + 320, { steps: 4 });
  await page.mouse.up();
  const moved = (await clock.boundingBox())!;
  expect(moved.y).toBeGreaterThan(before.y + 100);

  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.message());
    void dialog.dismiss();
  });
  await page.goto("about:blank");
  await page.goto(link);
  await expect.poll(() => questions.length).toBe(1);
  expect((await clock.boundingBox())!.y).toBeCloseTo(moved.y, 0);
});

test("a link asks before it replaces a board, and can be undone", async ({ page }) => {
  await openBoard(page, [widget("analog", { w: 300, h: 300 })]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByLabel("Sparade tavlor").click();
  await page.getByText("Kopiera länk till tavlan").click();
  await expect(page.locator(".message")).toHaveText("Länken är kopierad.");
  const hash = await page.evaluate(async () => new URL(await navigator.clipboard.readText()).hash);
  await page.keyboard.press("Escape");
  await addWidget(page, "Datum");
  await deselect(page);

  const questions: string[] = [];
  let answer = false;
  page.on("dialog", (dialog) => {
    questions.push(dialog.message());
    void (answer ? dialog.accept() : dialog.dismiss());
  });
  const follow = () => page.evaluate((value) => void (window.location.hash = value), hash);

  await follow();
  await expect.poll(() => questions.length).toBe(1);
  await expect(page.locator(".widget")).toHaveCount(2);

  answer = true;
  await follow();
  await expect(page.locator(".widget")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".widget")).toHaveCount(2);

  await page.evaluate(() => void (window.location.hash = "#tavla=trasig"));
  await expect.poll(() => questions.at(-1)).toContain("Länken är trasig");
  await expect(page.locator(".widget")).toHaveCount(2);
});
