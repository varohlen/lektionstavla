import { expect, openBoard, test, widget } from "./board";

type FakeRoom = Window & { room: { tracks: MediaStreamTrack[]; setVolume(volume: number): void } };

test("the noise meter follows the room until it is turned off or removed", async ({ page }) => {
  // A tone instead of a microphone, so the test decides how loud it is.
  await page.addInitScript(() => {
    const tracks: MediaStreamTrack[] = [];
    let gain: GainNode;
    const setVolume = (volume: number) => void (gain.gain.value = volume);
    Object.assign(window, { room: { tracks, setVolume } });
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const tone = context.createOscillator();
      const output = context.createMediaStreamDestination();
      gain = context.createGain();
      setVolume(0.002);
      tone.connect(gain).connect(output);
      tone.start();
      tracks.push(...output.stream.getTracks());
      return output.stream;
    };
  });
  const setVolume = (volume: number) =>
    page.evaluate((value) => (window as unknown as FakeRoom).room.setVolume(value), volume);
  const getStates = () =>
    page.evaluate(() =>
      (window as unknown as FakeRoom).room.tracks.map((track) => track.readyState),
    );
  const start = page.getByRole("button", { name: "Starta mikrofonen" });
  const status = page.locator(".noise .status");

  await openBoard(page, [widget("noiseMeter", { noiseLimit: 60 })]);
  await start.click();
  await expect
    .poll(async () => Number(await page.getByRole("meter").getAttribute("aria-valuenow")))
    .toBeGreaterThan(5);
  await expect(status).toHaveText("Lagom");
  await setVolume(0.5);
  await expect(status).toHaveText("För högt");
  await setVolume(0.002);
  await expect(status).toHaveText("Lagom");
  expect(await getStates()).toEqual(["live"]);

  await page.getByRole("button", { name: "Stäng av" }).click();
  await expect(start).toBeVisible();
  expect(await getStates()).toEqual(["ended"]);

  await start.click();
  await expect(page.getByRole("meter")).toBeVisible();
  await page.getByLabel("Ta bort Ljudmätare").click();
  await expect(page.locator(".widget")).toHaveCount(0);
  expect(await getStates()).toEqual(["ended", "ended"]);
});

test("the noise meter explains when the microphone is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
  });
  await openBoard(page, [widget("noiseMeter")]);
  await page.getByRole("button", { name: "Starta mikrofonen" }).click();

  await expect(page.getByRole("alert")).toContainText("Tillåt den i adressfältet");
});

test("the microphone is let go when the sound cannot be measured", async ({ page }) => {
  await page.addInitScript(() => {
    const { stream } = new AudioContext().createMediaStreamDestination();
    Object.assign(window, { room: { tracks: stream.getTracks() } });
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(stream);
    AudioContext.prototype.createAnalyser = () => {
      throw new Error("No audio");
    };
  });
  await openBoard(page, [widget("noiseMeter")]);
  await page.getByRole("button", { name: "Starta mikrofonen" }).click();

  await expect(page.getByRole("alert")).toHaveText("Det gick inte att starta mikrofonen.");
  const states = await page.evaluate(() =>
    (window as unknown as FakeRoom).room.tracks.map((track) => track.readyState),
  );
  expect(states).toEqual(["ended"]);
});
