import { makeAdvisory, type Advisory } from "../../../shared/advisory.ts";
import { messages } from "../../../language/message.ts";
import type { TeamDeleteDenial } from "./team.rules.ts";

export type TeamLockCode = TeamDeleteDenial;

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
