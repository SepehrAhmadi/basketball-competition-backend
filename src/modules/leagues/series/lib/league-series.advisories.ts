import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import { messages } from "../../../../language/message.ts";
import type { SeriesLockCode } from "./league-series.rules.ts";

/** Why a league series cannot be deleted right now. */
export function buildSeriesDeleteLock(
  reason: SeriesLockCode,
): Advisory<SeriesLockCode> | null {
  if (reason !== "HAS_EDITIONS") return null;
  return makeAdvisory(
    reason,
    "BLOCKER",
    messages.advisory.leagueSeries.hasEditions,
  );
}
