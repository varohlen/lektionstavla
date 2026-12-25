import { expect, openBoard, test, widget } from "./board";

test("a running timer continues after a reload", async ({ page }) => {
  await openBoard(page, [widget("timer", { timerDuration: 600, timerRemaining: 600 })]);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.reload();

  await expect(page.getByRole("button", { name: "Paus" })).toBeVisible();
  await expect(page.locator(".timer-readout-shell")).toHaveText(/^\s*0?9:5\d\s*$/);
});

test("a finished timer sounds and lets the screen sleep", async ({ page }) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { log });
    window.AudioContext = class extends AudioContext {
      createOscillator() {
        log.push("tone");
        return super.createOscillator();
      }
    };
    const request = async () => {
      log.push("awake");
      return { released: false, release: async () => void log.push("asleep") };
    };
    Object.defineProperty(navigator, "wakeLock", { value: { request } });
  });
  await openBoard(page, [widget("timer", { timerDuration: 2, timerRemaining: 2 })]);
  await page.getByRole("button", { name: "Start", exact: true }).click();

  const getLog = () => page.evaluate(() => (window as unknown as { log: string[] }).log);
  await expect.poll(getLog).toContain("asleep");
  expect(await getLog()).toContain("tone");
  expect((await getLog())[0]).toBe("awake");
});

test("the timer buttons fit on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await openBoard(page, [
    widget("timer", { x: 10, y: 200, w: 350, h: 180, timerDuration: 600, timerRemaining: 600 }),
  ]);
  await page.locator(".widget").click({ position: { x: 8, y: 8 } });

  await expect(page.getByLabel("Ta bort Digital timer")).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("Ställ på 5 minuter")).toBeInViewport({ ratio: 1 });
});

test("a timer set to zero has not finished", async ({ page }) => {
  await openBoard(page, [widget("timer", { timerDuration: 0, timerRemaining: 0 })]);

  await expect(page.locator(".timer-readout-shell")).toHaveText(/0:00/);
  await expect(page.locator(".timer-layout")).not.toHaveClass(/expired/);
});
