export type SeriesLockCode = "HAS_EDITIONS";
export type SeriesStatusLockCode = "HAS_OPEN_EDITION";

export function evaluateSeriesStatusChange(input: {
  to: "ACTIVE" | "INACTIVE";
  openEditionCount: number;
}): { allowed: true } | { allowed: false; reason: SeriesStatusLockCode } {
  if (input.to === "INACTIVE" && input.openEditionCount > 0)
    return { allowed: false, reason: "HAS_OPEN_EDITION" };
  return { allowed: true };
}

export function evaluateSeriesDelete(
  editionsCount: number,
): { allowed: true } | { allowed: false; reason: SeriesLockCode } {
  if (editionsCount > 0) return { allowed: false, reason: "HAS_EDITIONS" };
  return { allowed: true };
}
