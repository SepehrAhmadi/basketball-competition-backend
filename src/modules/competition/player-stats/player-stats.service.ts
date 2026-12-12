import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { loadCompetitionEdition } from "../lib/competition.access.ts";
import { gameInclude } from "../games/lib/games.queries.ts";
import {
  loadGameEvents,
  loadGameStats,
  loadTeamEligiblePlayers,
} from "./lib/stats.queries.ts";
import { toPublicScoresheet } from "./lib/stats.mapper.ts";

const publicVisibilityWhere: Prisma.GameWhereInput = {
  OR: [
    { bracketSeriesId: null },
    { bracketSeries: { bracket: { status: "PUBLISHED" } } },
  ],
};

async function getPublicScoresheet(
  leagueEditionId: number,
  gameId: number,
  actor: Actor,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    hideInactiveFrom: actor,
  });
  const game = await prisma.game.findFirst({
    where: { id: gameId, leagueEditionId, ...publicVisibilityWhere },
    include: gameInclude,
  });
  if (!game) throw new AppError(404, messages.error.game.notFound);

  const [players, stats, events] = await Promise.all([
    loadTeamEligiblePlayers([game.homeLeagueTeamId, game.awayLeagueTeamId]),
    loadGameStats(game.id),
    loadGameEvents(game.id),
  ]);

  return toPublicScoresheet({
    leagueEdition,
    game,
    players,
    stats,
    events,
  });
}

export default { getPublicScoresheet };
