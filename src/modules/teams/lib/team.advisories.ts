import { makeAdvisory, type Advisory } from "../../../shared/advisory.ts";
import type { AgeIneligibilityReason } from "../../../shared/age-eligibility.ts";
import { messages } from "../../../language/message.ts";
import type { TeamDeleteDenial } from "./team.rules.ts";

export type TeamLockCode = TeamDeleteDenial;
export type TeamAgeAdvisoryCode = AgeIneligibilityReason;

export function buildTeamLock(
  reason: TeamLockCode | null,
): Advisory<TeamLockCode> | null {
  if (reason === null) return null;
  const message =
    reason === "HAS_GAMES"
      ? messages.advisory.team.hasGames
      : messages.advisory.team.inOpenLeague;
  return makeAdvisory(reason, "BLOCKER", message);
}

/** Soft warning shown on team roster / player pickers; never blocks assignment. */
export function buildTeamAgeAdvisory(
  reason: AgeIneligibilityReason | null,
): Advisory<TeamAgeAdvisoryCode> | null {
  if (reason === null) return null;
  const message =
    reason === "BIRTH_DATE_MISSING"
      ? messages.advisory.team.birthDateMissing
      : messages.advisory.team.tooOld;
  return makeAdvisory(reason, "WARNING", message);
}
