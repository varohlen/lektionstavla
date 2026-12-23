import { clamp } from "./geometry";

/** From a silent room to a loud class, in decibels below the loudest the microphone can record. */
const QUIET_DB = -65;
const LOUD_DB = -15;

/** Loudness 0–100 of a short piece of sound. */
export function getNoiseLevel(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  if (sum === 0) return 0;

  const decibels = 10 * Math.log10(sum / samples.length);
  return clamp(((decibels - QUIET_DB) / (LOUD_DB - QUIET_DB)) * 100, 0, 100);
}

/** Follows the class, not a single cough or dropped book. Call ten times a second. */
export function smoothNoiseLevel(previous: number, next: number): number {
  return previous + (next - previous) * (next > previous ? 0.12 : 0.06);
}

/** Has to drop a bit below the limit before it is fine again, so the text does not flicker. */
const MARGIN = 5;

export function isTooLoud(level: number, limit: number, wasTooLoud: boolean): boolean {
  return level > (wasTooLoud ? limit - MARGIN : limit);
}
