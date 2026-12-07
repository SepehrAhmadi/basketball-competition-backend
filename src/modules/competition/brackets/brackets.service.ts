import type { Actor } from "../../../authz/actor.ts";
import { toEditionSummary } from "../../leagues/editions/lib/league-edition.mapper.ts";
import { loadCompetitionEdition } from "../lib/competition.access.ts";
import { loadBracketOrNull } from "./lib/brackets.access.ts";
import { toPublicBracket } from "./lib/brackets.mapper.ts";

async function getPublicBracket(leagueEditionId: number, actor: Actor) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    hideInactiveFrom: actor,
  });
  const bracket = await loadBracketOrNull(leagueEditionId);
  if (!bracket || bracket.status !== "PUBLISHED") {
    return {
      edition: toEditionSummary(leagueEdition),
      bracket: null,
    };
  }
  return {
    edition: toEditionSummary(leagueEdition),
    bracket: toPublicBracket(bracket, leagueEdition.status),
  };
}

export default {
  getPublicBracket,
};
