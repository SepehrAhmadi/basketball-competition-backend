import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import { loadCompetitionEdition } from "../lib/competition.access.ts";
import {
  buildGamesWhere,
  gameInclude,
  gamesOrderBy,
  type GamesListQuery,
} from "./lib/games.queries.ts";
import { toPublicGameItem } from "./lib/games.mapper.ts";
import { toEditionSummary } from "../../leagues/editions/lib/league-edition.mapper.ts";

const publicVisibilityWhere: Prisma.GameWhereInput = {
  OR: [
    { bracketSeriesId: null },
    { bracketSeries: { bracket: { status: "PUBLISHED" } } },
  ],
};

async function listPublicGames(
  leagueEditionId: number,
  query: GamesListQuery,
  actor: Actor,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    hideInactiveFrom: actor,
  });
  if (leagueEdition.format === null) {
    return {
      edition: toEditionSummary(leagueEdition),
      items: [],
      total: 0,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
  const where: Prisma.GameWhereInput = {
    AND: [buildGamesWhere(leagueEditionId, query), publicVisibilityWhere],
  };
  const [rows, total] = await prisma.$transaction([
    prisma.game.findMany({
      where,
      orderBy: gamesOrderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: gameInclude,
    }),
    prisma.game.count({ where }),
  ]);
  const includeTeamStatus = leagueEdition.status === "FINISHED";
  return {
    edition: toEditionSummary(leagueEdition),
    items: rows.map((row) => toPublicGameItem(row, { includeTeamStatus })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function getPublicGame(leagueEditionId: number, gameId: number, actor: Actor) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    hideInactiveFrom: actor,
  });
  const game = await prisma.game.findFirst({
    where: { id: gameId, leagueEditionId, ...publicVisibilityWhere },
    include: gameInclude,
  });
  if (!game) throw new AppError(404, messages.error.game.notFound);
  return toPublicGameItem(game, {
    includeTeamStatus: leagueEdition.status === "FINISHED",
  });
}

export default { listPublicGames, getPublicGame };
