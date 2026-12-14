import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import { LEAGUE_STATUSES_BLOCKING_TEAM_DELETE } from "../../leagues/editions/lib/league-edition.rules.ts";
import { isSeasonEditable } from "../../seasons/lib/season.rules.ts";
import {
  getMemberLeaveDenial,
  getTeamDeleteDenial,
  type MemberLeaveDenial,
  type TeamDeleteDenial,
} from "./team.rules.ts";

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

export interface MemberLeaveCheckInput {
  id: number;
  teamId: number;
  seasonId: number;
  role: "COACH" | "PLAYER";
  isHeadCoach: boolean;
  season: { isActive: boolean; endDate: Date };
}

export async function loadMemberLeaveDenials(
  members: readonly MemberLeaveCheckInput[],
  now: Date = new Date(),
): Promise<Map<number, MemberLeaveDenial | null>> {
  const result = new Map<number, MemberLeaveDenial | null>();
  if (members.length === 0) return result;

  const memberIds = members.map((m) => m.id);
  const headCoachPairs = members
    .filter((m) => m.isHeadCoach)
    .map((m) => ({ teamId: m.teamId, seasonId: m.seasonId }));
  const uniquePairMap = new Map<string, { teamId: number; seasonId: number }>();
  for (const p of headCoachPairs) {
    uniquePairMap.set(`${p.teamId}:${p.seasonId}`, p);
  }
  const uniquePairs = [...uniquePairMap.values()];

  const [leagueRows, statRows, eventRows, coachCounts] = await Promise.all([
    prisma.leagueTeamMember.findMany({
      where: {
        teamSeasonMemberId: { in: memberIds },
        status: "ACTIVE",
        leagueTeam: {
          status: "ACTIVE",
          leagueEdition: { status: { in: ["REGISTRATION", "ACTIVE", "FINISHED"] } },
        },
      },
      select: {
        teamSeasonMemberId: true,
        leagueTeam: {
          select: { leagueEdition: { select: { status: true } } },
        },
      },
    }),
    prisma.playerGameStat.findMany({
      where: { leagueTeamMember: { teamSeasonMemberId: { in: memberIds } } },
      select: { leagueTeamMember: { select: { teamSeasonMemberId: true } } },
    }),
    prisma.gameEvent.findMany({
      where: { leagueTeamMember: { teamSeasonMemberId: { in: memberIds } } },
      select: { leagueTeamMember: { select: { teamSeasonMemberId: true } } },
    }),
    uniquePairs.length > 0
      ? prisma.teamSeasonMember.groupBy({
          by: ["teamId", "seasonId"],
          where: {
            role: "COACH",
            status: "ACTIVE",
            OR: uniquePairs,
          },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);

  const statusesByMember = new Map<number, Set<string>>();
  for (const row of leagueRows) {
    const set = statusesByMember.get(row.teamSeasonMemberId) ?? new Set<string>();
    set.add(row.leagueTeam.leagueEdition.status);
    statusesByMember.set(row.teamSeasonMemberId, set);
  }

  const gameRecordIds = new Set<number>();
  for (const row of statRows) {
    gameRecordIds.add(row.leagueTeamMember.teamSeasonMemberId);
  }
  for (const row of eventRows) {
    gameRecordIds.add(row.leagueTeamMember.teamSeasonMemberId);
  }

  const coachCountByPair = new Map<string, number>();
  for (const c of coachCounts) {
    coachCountByPair.set(`${c.teamId}:${c.seasonId}`, c._count._all);
  }

  for (const m of members) {
    const statuses = statusesByMember.get(m.id);
    const denial = getMemberLeaveDenial({
      seasonEditable: isSeasonEditable(m.season, now),
      hasGameRecords: gameRecordIds.has(m.id),
      inActiveLeague: statuses?.has("ACTIVE") ?? false,
      inFinishedLeague: statuses?.has("FINISHED") ?? false,
      inRegistrationLeague: statuses?.has("REGISTRATION") ?? false,
      isHeadCoach: m.isHeadCoach,
      activeCoachCount: m.isHeadCoach
        ? (coachCountByPair.get(`${m.teamId}:${m.seasonId}`) ?? 1)
        : 2,
    });
    result.set(m.id, denial);
  }

  return result;
}

export async function loadMemberLeaveDenial(
  member: MemberLeaveCheckInput,
  now: Date = new Date(),
): Promise<MemberLeaveDenial | null> {
  const map = await loadMemberLeaveDenials([member], now);
  return map.get(member.id) ?? null;
}

export async function assertMemberLeavable(
  member: MemberLeaveCheckInput,
  now: Date = new Date(),
): Promise<void> {
  const denial = await loadMemberLeaveDenial(member, now);
  switch (denial) {
    case "SEASON_CLOSED":
      throw new AppError(409, messages.error.team.seasonClosed);
    case "HAS_GAME_RECORDS":
      throw new AppError(409, messages.error.team.leaveHasGameRecords);
    case "IN_ACTIVE_LEAGUE":
      throw new AppError(409, messages.error.team.leaveInActiveLeague);
    case "IN_FINISHED_LEAGUE":
      throw new AppError(409, messages.error.team.leaveInFinishedLeague);
    case "IN_REGISTRATION_LEAGUE":
      throw new AppError(409, messages.error.team.leaveInRegistrationLeague);
    case "LAST_HEAD_COACH":
      throw new AppError(409, messages.error.team.leaveLastHeadCoach);
    case null:
      return;
  }
}
