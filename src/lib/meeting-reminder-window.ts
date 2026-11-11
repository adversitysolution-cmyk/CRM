export function reminderWindow(kind: "24h" | "1h" | "10m", now: Date) {
  return kind === "24h"
    ? {
        gt: new Date(now.getTime() + 60 * 60000),
        lte: new Date(now.getTime() + 24 * 60 * 60000),
      }
    : { gt: now, lte: new Date(now.getTime() + (kind === "10m" ? 10 : 60) * 60000) };
}
