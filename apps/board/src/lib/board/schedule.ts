import type { ScheduleRow } from "./types";

function toMinutes(time: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Rows without a time stay after the row they follow. */
export function sortSchedule(rows: ScheduleRow[]): ScheduleRow[] {
  let latest = -1;

  return rows
    .map((row) => ({ row, at: (latest = toMinutes(row.time) ?? latest) }))
    .sort((a, b) => a.at - b.at)
    .map(({ row }) => row);
}

/** Index of the row going on now, or -1 before the first one. */
export function getCurrentScheduleIndex(rows: ScheduleRow[], now: Date): number {
  const minutes = now.getHours() * 60 + now.getMinutes();

  return rows.findLastIndex((row) => {
    const at = toMinutes(row.time);
    return at !== null && at <= minutes;
  });
}
