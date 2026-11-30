import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import { LEAGUE_STATUSES_BLOCKING_TEAM_DELETE } from "../../leagues/editions/lib/league-edition.rules.ts";
import { getTeamDeleteDenial, type TeamDeleteDenial } from "./team.rules.ts";

export async function loadOpenLeagueTeamIds(
  teamIds: number[],
): Promise<Set<number>> {
  if (teamIds.length === 0) return new Set();
  const rows = await prisma.leagueTeam.findMany({
    where: {
      teamId: { in: teamIds },
      status: "ACTIVE",
      leagueEdition: {
        status: { in: [...LEAGUE_STATUSES_BLOCKING_TEAM_DELETE] },
      },
    },
    select: { teamId: true },
  });
  return new Set(rows.map((r) => r.teamId));
}

/** Team ids that have at least one game in any edition (any game status). */
export async function loadTeamIdsWithGames(teamIds: number[]): Promise<Set<number>> {
  if (teamIds.length === 0) return new Set();
  const rows = await prisma.leagueTeam.findMany({
    where: {
      teamId: { in: teamIds },
      OR: [{ homeGames: { some: {} } }, { awayGames: { some: {} } }],
    },
    select: { teamId: true },
  });
  return new Set(rows.map((r) => r.teamId));
}

/** Single-team denial reason for delete (null when deletable). */
export async function loadTeamDeleteDenial(teamId: number): Promise<TeamDeleteDenial | null> {
  const [openIds, gameIds] = await Promise.all([
    loadOpenLeagueTeamIds([teamId]),
    loadTeamIdsWithGames([teamId]),
  ]);
  return getTeamDeleteDenial({
    inOpenLeague: openIds.has(teamId),
    hasGames: gameIds.has(teamId),
  });
}

/** Batch: denial reason per team id, computed with two queries total. */
export async function loadTeamDeleteDenials(
  teamIds: number[],
): Promise<Map<number, TeamDeleteDenial | null>> {
  const [openIds, gameIds] = await Promise.all([
    loadOpenLeagueTeamIds(teamIds),
    loadTeamIdsWithGames(teamIds),
  ]);
  return new Map(
    teamIds.map((id) => [
      id,
      getTeamDeleteDenial({
        inOpenLeague: openIds.has(id),
        hasGames: gameIds.has(id),
      }),
    ]),
  );
}

export async function assertTeamDeletable(teamId: number): Promise<void> {
  const denial = await loadTeamDeleteDenial(teamId);
  if (denial === "HAS_GAMES") throw new AppError(409, messages.error.team.hasGames);
  if (denial === "IN_OPEN_LEAGUE") throw new AppError(409, messages.error.team.inOpenLeague);
}
