import type { Locator } from "@playwright/test";
import { expect, openBoard, test, widget } from "./board";

const heading = widget("text", { textValue: "Rubrik", w: 300, h: 80, scaleH: 80 });
const bodyText = (textValue: string) =>
  widget("bodyText", { x: 450, y: 250, w: 600, h: 300, z: 2, textValue });

test("the style button looks like the other toolbar buttons", async ({ page }) => {
  await openBoard(page, [heading]);
  await page.locator(".widget").click();

  const getLook = (name: string) =>
    page
      .getByRole("button", { name })
      .evaluate((button: HTMLElement) => [
        getComputedStyle(button).borderRadius,
        button.offsetHeight,
      ]);
  expect(await getLook("Öppna stilinställningar")).toEqual(await getLook("Flytta Rubrik bakåt"));
});

test("the style menu opens with the keyboard", async ({ page }) => {
  await openBoard(page, [heading]);
  await page.locator(".widget").click();
  await page.getByRole("button", { name: "Öppna stilinställningar" }).press("Enter");

  await expect(page.getByRole("dialog", { name: "Stilinställningar" })).toBeVisible();
});

test("the body text colour menus open with the keyboard", async ({ page }) => {
  await openBoard(page, [bodyText("<p>Text</p>")]);
  await page.locator(".body-text-editor p").click();
  await page.getByRole("button", { name: "Välj textfärg" }).press("Enter");
  await expect(page.getByRole("dialog", { name: "Välj textfärg" })).toBeVisible();

  await page.getByRole("button", { name: "Välj bakgrundsfärg" }).press("Enter");
  await expect(page.getByRole("dialog", { name: "Välj bakgrundsfärg" })).toBeVisible();
});

test("an open menu does not come back when the widget is selected again", async ({ page }) => {
  await openBoard(page, [heading, bodyText("<p>Text</p>")]);
  const headingBody = page.locator(".widget").first().locator(".widget-body");
  const editor = page.locator(".body-text-editor p");
  const styleMenu = page.getByRole("dialog", { name: "Stilinställningar" });
  const colourMenu = page.getByRole("dialog", { name: "Välj textfärg" });

  await headingBody.click();
  await page.getByRole("button", { name: "Öppna stilinställningar" }).click();
  await expect(styleMenu).toBeVisible();

  await editor.click();
  await page.getByRole("button", { name: "Välj textfärg" }).click();
  await expect(colourMenu).toBeVisible();

  await headingBody.click();
  await expect(page.getByRole("button", { name: "Öppna stilinställningar" })).toBeVisible();
  await expect(styleMenu).toHaveCount(0);

  await editor.click();
  await expect(page.getByRole("button", { name: "Välj textfärg" })).toBeVisible();
  await expect(colourMenu).toHaveCount(0);
});

test("a heading in body text gets the chosen size and font", async ({ page }) => {
  await openBoard(page, [bodyText("<h2>Agenda</h2>")]);
  await page.locator(".body-text-editor h2").click();
  await page.keyboard.press("Control+a");

  await page.getByTitle("Textstorlek").selectOption("16px");
  await page.getByTitle("Typsnitt", { exact: true }).selectOption("sans");

  const getLook = () =>
    page.locator(".body-text-editor h2").evaluate((heading) => {
      let text: Element = heading;
      while (text.firstElementChild) text = text.firstElementChild;
      const { fontSize, fontFamily } = getComputedStyle(text);
      return { fontSize, fontFamily };
    });
  const fontFamily = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  await expect.poll(getLook).toEqual({ fontSize: "16px", fontFamily });
  await expect(page.getByTitle("Textstorlek")).toHaveValue("16px");
  await expect(page.getByTitle("Typsnitt", { exact: true })).toHaveValue("sans");
});

test("typing continues in the text after a colour is chosen with the keyboard", async ({
  page,
}) => {
  await openBoard(page, [bodyText("<p>Text</p>")]);
  await page.locator(".body-text-editor p").click();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "Välj textfärg" }).press("Enter");
  await page
    .getByRole("dialog", { name: "Välj textfärg" })
    .getByRole("button")
    .last()
    .press("Enter");
  await page.keyboard.press("Backspace");

  await expect(page.locator(".body-text-editor")).toHaveText("Tex");
});

test("the same template can be chosen again", async ({ page }) => {
  await openBoard(page, [bodyText("")]);
  await page.locator(".body-text-editor").click();
  await page.getByTitle("Infoga mall").selectOption("agenda");

  await expect(page.locator(".body-text-editor h2")).toHaveText("Agenda");
  await expect(page.getByTitle("Infoga mall")).toHaveValue("");
});

for (const [name, choose] of [
  ["the mouse", (button: Locator) => button.click()],
  ["the keyboard", (button: Locator) => button.press("Enter")],
] as const) {
  test(`typing continues in the heading after a colour is chosen with ${name}`, async ({
    page,
  }) => {
    await openBoard(page, [heading]);
    const text = page.getByRole("textbox", { name: "Redigera rubrik" });
    const chooseColour = async (colour: string) => {
      await choose(page.getByRole("button", { name: "Öppna stilinställningar" }));
      const menu = page.getByRole("dialog", { name: "Stilinställningar" });
      await choose(menu.locator("section", { hasText: colour }).getByRole("button").last());
    };
    await text.click();
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowLeft");

    await chooseColour("Textfärg");
    await page.keyboard.press("Backspace");
    await expect(text).toHaveText("Rubrk");

    await chooseColour("Bakgrund");
    await page.keyboard.press("Backspace");
    await expect(text).toHaveText("Rubk");
  });
}

test.describe("with touch", () => {
  test.use({ hasTouch: true });

  const paragraph = `<p>${"Ett ord till. ".repeat(40)}</p>`;

  // Where the toolbar shows up: the font menu, the colour button and the list button.
  for (const x of [200, 380, 460]) {
    test(`the first tap on body text reaches the text, ${x} px in`, async ({ page }) => {
      await openBoard(page, [bodyText(paragraph)]);
      const editor = page.locator(".body-text-editor");
      await editor.tap({ position: { x, y: 15 } });

      await expect(page.getByTitle("Typsnitt", { exact: true })).toBeVisible();
      await expect(editor).toBeFocused();
      await expect(editor.locator("li")).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.getByRole("button", { name: "Välj textfärg" }).tap();
      await expect(page.getByRole("dialog", { name: "Välj textfärg" })).toBeVisible();
    });
  }

  test("the body text toolbar shows after a swipe, which gives no click", async ({ page }) => {
    await openBoard(page, [bodyText(paragraph)]);
    const { x, y } = (await page.locator(".body-text-editor").boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const touchPoints = [{ x: x + 200, y: y + 15 }];
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
    touchPoints[0].x += 60;
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await expect(page.getByTitle("Typsnitt", { exact: true })).toBeVisible();
  });
});
