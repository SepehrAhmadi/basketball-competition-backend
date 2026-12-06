import prisma from "../../../../../config/db.config.ts";
import type { Actor } from "../../../../../authz/actor.ts";
import {
  toAdminMemberItem,
  toLeagueTeamListItem,
  toLeagueTeamMemberRow,
} from "../../lib/league-edition.mapper.ts";
import {
  mapAdminCandidate,
  type CandidatesQuery,
} from "../../lib/league-edition.candidates.ts";
import { buildDenialLock } from "../../lib/league-edition.advisories.ts";
import {
  evaluateRegister,
  evaluateRosterEdit,
  evaluateUnregister,
} from "../../league-editions.policy.ts";
import {
  createOrReactivateLeagueTeam,
  fetchLeagueTeamsPage,
  type LeagueTeamsQuery,
} from "../../services/league-teams.service.ts";
import {
  fetchCandidatesPage,
  fetchMembersPage,
  persistAddedMembers,
  type MembersQuery,
} from "../../services/league-roster.service.ts";

async function loadLeagueTeamIdsWithGames(ids: number[]): Promise<Set<number>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.leagueTeam.findMany({
    where: {
      id: { in: ids },
      OR: [{ homeGames: { some: {} } }, { awayGames: { some: {} } }],
    },
    select: { id: true },
  });
  return new Set(rows.map((row) => row.id));
}

async function listLeagueTeams(
  leagueEditionId: number,
  query: LeagueTeamsQuery,
  actor: Actor,
) {
  const { leagueEdition, items, total } = await fetchLeagueTeamsPage(
    leagueEditionId,
    query,
    actor,
    { allowInactive: true },
  );
  const idsWithGames = await loadLeagueTeamIdsWithGames(items.map((i) => i.id));
  const registerDecision = evaluateRegister(actor, leagueEdition, 0);
  const registerLock = buildDenialLock(
    registerDecision.allowed ? null : registerDecision.reason,
  );

  return {
    items: items.map((row) => {
      const decision = evaluateUnregister(
        actor,
        leagueEdition,
        row.team.organization.id,
        { hasGames: idsWithGames.has(row.id) },
      );
      return {
        ...toLeagueTeamListItem(row),
        ...(leagueEdition.status === "FINISHED"
          ? { teamStatus: row.team.status }
          : {}),
        unregisterLock: buildDenialLock(
          decision.allowed ? null : decision.reason,
        ),
      };
    }),
    total,
    page: query.page,
    pageSize: query.pageSize,
    registerLock,
  };
}

async function registerTeam(
  leagueEditionId: number,
  teamId: number,
  actor: Actor,
) {
  const { leagueEdition, team, row } = await createOrReactivateLeagueTeam(
    leagueEditionId,
    teamId,
    actor,
    { allowInactive: true },
  );
  const decision = evaluateUnregister(actor, leagueEdition, team.organizationId, {
    hasGames: false,
  });
  return {
    ...toLeagueTeamListItem(row),
    unregisterLock: buildDenialLock(decision.allowed ? null : decision.reason),
  };
}

async function listMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  query: MembersQuery,
  actor: Actor,
) {
  const { leagueEdition, items, total, access } = await fetchMembersPage(
    leagueEditionId,
    leagueTeamId,
    query,
    actor,
    { allowInactive: true },
  );
  const rows = items.map((row) =>
    toAdminMemberItem(toLeagueTeamMemberRow(row)),
  );
  const decision = evaluateRosterEdit(access, leagueEdition);
  return {
    items: rows,
    total,
    page: query.page,
    pageSize: query.pageSize,
    rosterLock: buildDenialLock(decision.allowed ? null : decision.reason),
  };
}

async function listCandidates(
  leagueEditionId: number,
  leagueTeamId: number,
  query: CandidatesQuery,
  actor: Actor,
) {
  const { leagueEdition, access, members, total, otherUserIds } =
    await fetchCandidatesPage(leagueEditionId, leagueTeamId, query, actor, {
      allowInactive: true,
    });
  const items = members.map((m) =>
    mapAdminCandidate(m, leagueEdition, otherUserIds),
  );
  const decision = evaluateRosterEdit(access, leagueEdition);
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    rosterLock: buildDenialLock(decision.allowed ? null : decision.reason),
  };
}

async function addMembers(
  leagueEditionId: number,
  leagueTeamId: number,
  teamSeasonMemberIds: number[],
  actor: Actor,
) {
  const created = await persistAddedMembers(
    leagueEditionId,
    leagueTeamId,
    teamSeasonMemberIds,
    actor,
    { allowInactive: true },
  );
  return created.map((r) => toAdminMemberItem(toLeagueTeamMemberRow(r)));
}

export default {
  listLeagueTeams,
  registerTeam,
  listMembers,
  listCandidates,
  addMembers,
};
