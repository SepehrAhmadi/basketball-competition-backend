export type SeriesLockCode = "HAS_EDITIONS";

export function evaluateSeriesDelete(
  editionsCount: number,
): { allowed: true } | { allowed: false; reason: SeriesLockCode } {
  if (editionsCount > 0) return { allowed: false, reason: "HAS_EDITIONS" };
  return { allowed: true };
}
