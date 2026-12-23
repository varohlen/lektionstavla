import { describe, expect, it } from "vite-plus/test";
import { getNoiseLevel, isTooLoud, smoothNoiseLevel } from "./noise";

const tone = (volume: number) =>
  Float32Array.from({ length: 2048 }, (_, i) => volume * Math.sin(i / 5));

describe("noise level", () => {
  it("goes from 0 in silence to 100 when loud", () => {
    expect(getNoiseLevel(new Float32Array(2048))).toBe(0);
    expect(getNoiseLevel(tone(0.0001))).toBe(0);
    expect(getNoiseLevel(tone(1))).toBe(100);
  });

  it("rises evenly with the volume", () => {
    const levels = [0.002, 0.01, 0.05, 0.2].map((volume) => getNoiseLevel(tone(volume)));
    expect(levels).toEqual(levels.toSorted((a, b) => a - b));
    expect(levels[0]).toBeGreaterThan(0);
    expect(levels[3]).toBeLessThan(100);
  });

  it("ignores a cough but notices a loud class", () => {
    let level = 30;
    for (let i = 0; i < 3; i += 1) level = smoothNoiseLevel(level, 90);
    expect(isTooLoud(level, 60, false)).toBe(false);

    for (let i = 0; i < 20; i += 1) level = smoothNoiseLevel(level, 90);
    expect(isTooLoud(level, 60, false)).toBe(true);
  });

  it("does not flicker at the limit", () => {
    expect(isTooLoud(58, 60, true)).toBe(true);
    expect(isTooLoud(58, 60, false)).toBe(false);
    expect(isTooLoud(54, 60, true)).toBe(false);
  });
});
