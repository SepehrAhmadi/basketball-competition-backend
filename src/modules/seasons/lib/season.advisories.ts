import { makeAdvisory, type Advisory } from "../../../shared/advisory.ts";
import { messages } from "../../../language/message.ts";
import type { SeasonLockCode } from "./season.rules.ts";

export function buildSeasonUsageLock(reason: SeasonLockCode): Advisory<SeasonLockCode> {
  return makeAdvisory(reason, "BLOCKER", messages.advisory.season.inUse);
}