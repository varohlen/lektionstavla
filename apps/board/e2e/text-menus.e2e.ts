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
