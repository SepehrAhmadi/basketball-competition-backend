import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type { SeriesLockCode, SeriesStatusLockCode } from "./league-series.rules.ts";

/** Why a league series cannot be deleted right now. */
export function buildSeriesDeleteLock(
  reason: SeriesLockCode,
): Advisory<SeriesLockCode> {
  return makeAdvisory(
    reason,
    "BLOCKER",
    messages.advisory.leagueSeries.hasEditions,
  );
}

export function buildSeriesStatusLock(
  reason: SeriesStatusLockCode,
): Advisory<SeriesStatusLockCode> {
  return makeAdvisory(
    reason,
    "BLOCKER",
    messages.advisory.leagueSeries.hasOpenEdition,
  );
}
