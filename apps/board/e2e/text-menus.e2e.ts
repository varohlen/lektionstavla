import type { Locator, Page } from "@playwright/test";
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

/** The size that the text in a block is drawn with. */
const getTextSize = (block: Locator) =>
  block.evaluate((element) => {
    let text: Element = element;
    while (text.firstElementChild) text = text.firstElementChild;
    return getComputedStyle(text).fontSize;
  });

for (const template of ["agenda", "checklist", "instruction"]) {
  test(`the heading in the template ${template} has the size the menu shows`, async ({ page }) => {
    await openBoard(page, [bodyText("")]);
    await page.locator(".body-text-editor").click();
    await page.getByTitle("Infoga mall").selectOption(template);
    const heading = page.locator(".body-text-editor h2");
    await heading.click();

    await expect(page.getByTitle("Textstorlek")).toHaveValue("24px");
    expect(await getTextSize(heading)).toBe("24px");
  });
}

for (const [style, size] of [
  ["h2", "24px"],
  ["h3", "20px"],
] as const) {
  test(`${style} without a chosen size has the size the menu shows`, async ({ page }) => {
    await openBoard(page, [bodyText(`<${style}>Sparad</${style}><p>Vald</p>`)]);
    const headings = page.locator(`.body-text-editor ${style}`);
    await headings.first().click();
    await expect(page.getByTitle("Textstorlek")).toHaveValue(size);
    expect(await getTextSize(headings.first())).toBe(size);

    await page.locator(".body-text-editor p").first().click();
    await moveCursor(page);
    await page.getByTitle("Texttyp").selectOption(style);
    await expect(headings).toHaveText(["Sparad", "Vald"]);
    await expect(page.getByTitle("Textstorlek")).toHaveValue(size);
    expect(await getTextSize(headings.last())).toBe(size);
  });
}

/** With pauses, since the editor hears about a moved cursor a few milliseconds later. */
async function moveCursor(page: Page, ...keys: string[]) {
  await page.waitForTimeout(50);
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(50);
  }
}

for (const [name, format] of [
  ["a size of its own", (page: Page) => page.getByTitle("Textstorlek").selectOption("32px")],
  ["the style of the menu", (page: Page) => page.getByTitle("Texttyp").selectOption("h3")],
] as const) {
  test(`the line after a heading with ${name} is ordinary text in the same font`, async ({
    page,
  }) => {
    await openBoard(page, [bodyText("<h2>Agenda</h2><p>Sist</p>")]);
    const text = page.locator(".body-text-editor");
    await text.locator("h2").click();
    await text.locator("h2").selectText();
    await page.getByTitle("Typsnitt", { exact: true }).selectOption("sans");
    await format(page);
    await moveCursor(page, "End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ny rad");

    const line = text.locator("p", { hasText: "Ny rad" });
    await expect(line).toBeVisible();
    expect(await getTextSize(line)).toBe("16px");
    await expect(line.locator("strong")).toHaveCount(0);
    await expect(page.getByTitle("Textstorlek")).toHaveValue("16px");
    await expect(page.getByTitle("Typsnitt", { exact: true })).toHaveValue("sans");
  });
}

test("the line after a heading can be made a heading of full size", async ({ page }) => {
  await openBoard(page, [bodyText("<h2>Agenda</h2><p>Sist</p>")]);
  const headings = page.locator(".body-text-editor h2");
  await headings.click();
  await moveCursor(page, "End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ny rad");
  await page.getByTitle("Texttyp").selectOption("h2");

  await expect(headings).toHaveText(["Agenda", "Ny rad"]);
  await expect(page.getByTitle("Textstorlek")).toHaveValue("24px");
  expect(await getTextSize(headings.last())).toBe("24px");
});

test("a line written as body text can be made a heading of full size", async ({ page }) => {
  await openBoard(page, [bodyText("")]);
  const text = page.locator(".body-text-editor");
  await text.click();
  await page.getByTitle("Texttyp").selectOption("h3");
  await page.getByTitle("Texttyp").selectOption("paragraph");
  await moveCursor(page);
  await page.keyboard.type("Ny rad");
  await page.getByTitle("Texttyp").selectOption("h2");

  await expect(text.locator("h2")).toHaveText("Ny rad");
  await expect(page.getByTitle("Textstorlek")).toHaveValue("24px");
  expect(await getTextSize(text.locator("h2"))).toBe("24px");
});

test("the style menu changes the whole line at the cursor and no other", async ({ page }) => {
  const line = (word: string) => `<p><span style="font-size: 32px">${word}</span> liten</p>`;
  await openBoard(page, [bodyText(line("Ett") + line("Stor") + line("Tre"))]);
  const text = page.locator(".body-text-editor");
  await text.locator("p").nth(1).click();
  await moveCursor(page, "Home", "ArrowRight");
  await page.getByTitle("Texttyp").selectOption("h2");

  const heading = text.locator("h2");
  await expect(heading).toHaveText("Stor liten");
  for (const part of await heading.locator("strong").all()) {
    await expect(part).toHaveCSS("font-size", "24px");
  }
  await expect(heading.locator("strong")).toHaveText(["Stor", " liten"]);
  for (const other of await text.locator("p").all()) {
    await expect(other.locator("span")).toHaveCSS("font-size", "32px");
    await expect(other.locator("strong")).toHaveCount(0);
  }

  // The cursor stays where it was.
  await moveCursor(page);
  await page.keyboard.type("x");
  await expect(heading).toHaveText("Sxtor liten");

  await page.getByTitle("Texttyp").selectOption("paragraph");
  const paragraph = text.locator("p").nth(1);
  await expect(paragraph).toHaveText("Sxtor liten");
  expect(await getTextSize(paragraph)).toBe("16px");
  await expect(paragraph.locator("strong")).toHaveCount(0);
});

test("Enter in the middle of a heading keeps its size on both lines", async ({ page }) => {
  await openBoard(page, [
    bodyText('<h2><span style="font-size: 32px">Agenda</span></h2><p>Sist</p>'),
  ]);
  const headings = page.locator(".body-text-editor h2");
  await headings.click();
  await moveCursor(page, "Home", "ArrowRight");
  await page.keyboard.press("Enter");

  await expect(headings).toHaveText(["A", "genda"]);
  expect(await getTextSize(headings.first())).toBe("32px");
  expect(await getTextSize(headings.last())).toBe("32px");
});

for (const [type, textValue] of [
  ["bodyText", "<p>Hej</p>"],
  ["text", "Hej"],
] as const) {
  for (const [direction, z] of [
    ["framåt", 1],
    ["bakåt", 3],
  ] as const) {
    test(`typing continues in ${type} after it is moved ${direction}`, async ({ page }) => {
      const fields = { x: 450, y: 250, w: 600, h: 200, scaleH: 80, z, textValue };
      await openBoard(page, [widget("timer", { x: 50, y: 50, z: 2 }), widget(type, fields)]);
      const widgets = page.locator(".widget");
      const moved = widgets.filter({ has: page.locator('[contenteditable="true"]') });
      await page.getByText("Hej").click();
      await page.keyboard.press("End");
      await page.getByRole("button", { name: new RegExp(`^Flytta .* ${direction}$`) }).click();
      await expect(moved).toHaveCSS("z-index", direction === "framåt" ? "2" : "1");
      await page.keyboard.press("Backspace");

      await expect(widgets).toHaveCount(2);
      const editable = moved.locator('[contenteditable="true"]');
      await expect(editable).toHaveText("He");
      await expect(editable).toBeFocused();
    });
  }
}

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

test("an emptied heading is replaced by what is typed after a colour is chosen", async ({
  page,
}) => {
  await openBoard(page, [heading]);
  const text = page.getByRole("textbox", { name: "Redigera rubrik" });
  await text.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "Öppna stilinställningar" }).press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Ingen bakgrund" }).click();
  await page.keyboard.type("Ny");

  await expect(text).toHaveText("Ny");
});

test("holding Enter on a colour does not add lines to the heading", async ({ page }) => {
  await openBoard(page, [heading]);
  const text = page.getByRole("textbox", { name: "Redigera rubrik" });
  await text.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Öppna stilinställningar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ingen bakgrund" }).focus();
  // Pressed again without being released, as when a key repeats.
  for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");

  await expect(text).toBeFocused();
  expect(await text.innerText()).toBe("Rubrik");
});

test("choosing a colour does not scroll to text below the edge of the board", async ({ page }) => {
  await openBoard(page, [{ ...heading, y: 630, textValue: "Rad\nRad\nRad" }]);
  const text = page.getByRole("textbox", { name: "Redigera rubrik" });
  await page.mouse.click(160, 762);
  await expect(text).toBeFocused();

  // Playwright's own click would scroll the board.
  const click = (button: Locator) => button.evaluate((element: HTMLElement) => element.click());
  await page.getByRole("button", { name: "Öppna stilinställningar" }).focus();
  await page.locator(".board").evaluate((board) => (board.scrollTop = 0));
  await click(page.getByRole("button", { name: "Öppna stilinställningar" }));
  await click(page.getByRole("dialog").getByRole("button", { name: "Ingen bakgrund" }));

  await expect(text).toBeFocused();
  expect(await page.locator(".board").evaluate((board) => board.scrollTop)).toBe(0);
});

// The browser takes the focus from the text in the middle of the removal. `test` fails on page errors.
test("a body text can be removed while the cursor is in it, and brought back", async ({ page }) => {
  await openBoard(page, [bodyText("<p>Text</p>")]);
  const editor = page.locator(".body-text-editor");
  await editor.locator("p").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" till");
  await expect(editor).toBeFocused();

  await page.getByRole("button", { name: "Ta bort Brödtext" }).click();
  await expect(page.locator(".widget")).toHaveCount(0);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(editor).toHaveText("Text till");
});

test("a heading can be removed while the cursor is in it", async ({ page }) => {
  await openBoard(page, [heading]);
  await page.getByRole("textbox", { name: "Redigera rubrik" }).click();
  await page.keyboard.type("Ny");
  await page.getByRole("button", { name: "Ta bort Rubrik" }).click();
  await expect(page.locator(".widget")).toHaveCount(0);
});

test("the toolbar follows the cursor after the text has lost focus", async ({ page }) => {
  await openBoard(page, [bodyText("<p><strong>Fet</strong></p><p>Vanlig</p>")]);
  const bold = page.getByTitle(/^Fetstil/);
  await page.locator(".body-text-editor strong").click();
  await expect(bold).toHaveClass(/active/);

  await page.getByRole("button", { name: "Välj textfärg" }).focus();
  await expect(page.locator(".body-text-editor")).not.toBeFocused();
  await expect(bold).toHaveClass(/active/);

  await page.locator(".body-text-editor p").last().click();
  await expect(bold).not.toHaveClass(/active/);
});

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

  /** Sent without waiting in between, so that the taps come close together. */
  async function startTouch(page: Page) {
    const { x, y } = (await page.locator(".body-text-editor").boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", dx?: number) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: dx === undefined ? [] : [{ x: x + dx, y: y + 15 }],
      });
    return send;
  }

  test("the second tap of a double tap also reaches the text", async ({ page }) => {
    await openBoard(page, [bodyText(paragraph)]);
    const send = await startTouch(page);
    await Promise.all([
      send("touchStart", 200),
      send("touchEnd"),
      send("touchStart", 200),
      send("touchEnd"),
    ]);

    await expect(page.getByTitle("Typsnitt", { exact: true })).toBeVisible();
    await expect(page.locator(".body-text-editor")).toBeFocused();
  });

  test("the body text toolbar shows after a swipe, which gives no click", async ({ page }) => {
    await openBoard(page, [bodyText(paragraph)]);
    const send = await startTouch(page);
    await send("touchStart", 200);
    await send("touchMove", 260);
    await send("touchEnd");

    await expect(page.getByTitle("Typsnitt", { exact: true })).toBeVisible();
  });
});
