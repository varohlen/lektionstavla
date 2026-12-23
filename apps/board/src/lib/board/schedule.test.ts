import { expect, it } from "vite-plus/test";
import { getCurrentScheduleIndex, sortSchedule } from "./schedule";

const row = (time: string, text = time) => ({ time, text });
const at = (time: string) => new Date(`2026-01-15T${time}:00`);

it("sorts by time and keeps untimed rows after the one they follow", () => {
  const rows = [row("09:30"), row("", "Paus"), row("08:15"), row("", "Läxa")];
  expect(sortSchedule(rows).map((r) => r.text)).toEqual(["08:15", "Läxa", "09:30", "Paus"]);
});

it("finds the row going on now", () => {
  const rows = [row("08:15"), row("09:30"), row("", "Läxa")];
  expect(getCurrentScheduleIndex(rows, at("08:14"))).toBe(-1);
  expect(getCurrentScheduleIndex(rows, at("08:15"))).toBe(0);
  expect(getCurrentScheduleIndex(rows, at("23:00"))).toBe(1);
  expect(getCurrentScheduleIndex([], at("08:15"))).toBe(-1);
});
