import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import { isGroupedFormat } from "../../format/lib/format.rules.ts";
import { activeLeagueTeamWhere } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { isLeagueFinished } from "../../../leagues/editions/lib/league-edition.rules.ts";
import {
  effectiveQualifiers,
  evaluateCreateGroup,
  getGroupsLockReason,
} from "../lib/groups.rules.ts";
import {
  buildGroupsLock,
  buildUnassignedIssue,
} from "../lib/groups.advisories.ts";
import {
  assertGroupsEditable,
  loadAssignmentContext,
  loadGroup,
  loadGroupsEdition,
  loadRemovalContext,
} from "../lib/groups.access.ts";
import {
  runReadCommittedTransaction,
  type TransactionClient,
} from "../../../../shared/transaction.ts";
import { lockGroups } from "../../lib/competition.locks.ts";
import { lockLeagueTeams } from "../../../leagues/editions/lib/league-edition.locks.ts";
import { toGroupItem, toGroupTeamItem } from "../lib/groups.mapper.ts";
import { toEditionSummary } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { buildGroupsStandings } from "../../standings/lib/standings.build.ts";
import {
  countUnassigned,
  groupWithTeamsInclude,
  leagueTeamWithTeamInclude,
  loadGroupGameCounts,
  loadGroupSummaries,
} from "../lib/groups.queries.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

async function listGroups(
  leagueEditionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadGroupsEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const includeDeleted = isLeagueFinished(leagueEdition.status);
  const lock = buildGroupsLock(getGroupsLockReason(leagueEdition.status));

  if (!isGroupedFormat(leagueEdition.format)) {
    return {
      edition: toEditionSummary(leagueEdition),
      lock,
      groups: [],
      unassignedCount: 0,
      issues: [],
    };
  }

  const [groups, unassignedCount, gameCounts, bracketCount] = await Promise.all([
    prisma.group.findMany({
      where: { leagueEditionId },
      orderBy: { id: "asc" },
      include: groupWithTeamsInclude,
    }),
    countUnassigned(leagueEditionId),
    loadGroupGameCounts(leagueEditionId),
    prisma.bracket.count({ where: { leagueEditionId } }),
  ]);
  const hasBracket = bracketCount > 0;
  const prepared = groups.map((g) => {
    const teams = g.teams
      .map((t) => t.leagueTeam)
      .filter((lt) => includeDeleted || lt.team.status !== "DELETED")
      .map((lt) => toGroupTeamItem(lt, { includeStatus: includeDeleted }));
    return {
      group: g,
      teams,
      qualifiers: effectiveQualifiers(
        g.qualifiersOverride,
        leagueEdition.defaultQualifiersPerGroup,
      ),
    };
  });
  const standingsByGroup = await buildGroupsStandings({
    edition: {
      id: leagueEdition.id,
      winPoints: leagueEdition.winPoints,
      lossPoints: leagueEdition.lossPoints,
      groupRoundType: leagueEdition.groupRoundType,
    },
    groups: prepared.map((p) => ({
      id: p.group.id,
      name: p.group.name,
      qualifiers: p.qualifiers,
      teams: p.teams,
    })),
  });
  const items = prepared.map((p) => {
    const entry = standingsByGroup.get(p.group.id);
    return toGroupItem(p.group, leagueEdition.defaultQualifiersPerGroup, {
      includeDeleted,
      hasBracket,
      gameCounts: gameCounts.get(p.group.id),
      standings: entry?.standings ?? [],
      tieIssues: entry?.tieIssues ?? [],
    });
  });

  return {
    edition: toEditionSummary(leagueEdition),
    lock,
    groups: items,
    unassignedCount,
    issues: buildUnassignedIssue(unassignedCount),
  };
}

// A read: allowed in every league status (the groups list carries the lock).
async function listUnassignedTeams(
  leagueEditionId: number,
  query: { page: number; pageSize: number; search?: string },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  await loadGroupsEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const search = query.search?.trim();
  const where = {
    ...activeLeagueTeamWhere(leagueEditionId),
    groupTeam: null,
    ...(search ? { team: { status: { not: "DELETED" as const }, name: { contains: search } } } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.leagueTeam.findMany({
      where,
      orderBy: [{ id: "asc" as const }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: leagueTeamWithTeamInclude,
    }),
    prisma.leagueTeam.count({ where }),
  ]);
  return {
    items: items.map((lt) => toGroupTeamItem(lt)),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function assertNoBracket(
  leagueEditionId: number,
  client: typeof prisma | TransactionClient = prisma,
): Promise<void> {
  const bracketCount = await client.bracket.count({
    where: { leagueEditionId },
  });
  if (bracketCount > 0)
    throw new AppError(409, messages.error.group.bracketExists);
}

async function createGroup(
  leagueEditionId: number,
  input: { name: string; qualifiersOverride?: number | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadGroupsEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  assertGroupsEditable(leagueEdition);
  await assertNoBracket(leagueEditionId);
  const groupCount = await prisma.group.count({ where: { leagueEditionId } });
  const check = evaluateCreateGroup(leagueEdition.format, groupCount);
  if (!check.allowed)
    throw new AppError(
      409,
      check.reason === "FORMAT_NOT_GROUPED"
        ? messages.error.group.formatNotGrouped
        : messages.error.group.singleGroupOnly,
    );
  try {
    const created = await prisma.group.create({
      data: {
        leagueEditionId,
        name: input.name,
        qualifiersOverride: input.qualifiersOverride ?? null,
      },
    });
    // A new group has no teams yet.
    return toGroupItem(
      { ...created, teams: [], _count: { games: 0 } },
      leagueEdition.defaultQualifiersPerGroup,
      { gameCounts: { gamesCount: 0, finishedGamesCount: 0 } },
    );
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002")
      throw new AppError(409, messages.error.group.nameExists);
    throw err;
  }
}

async function assertGroupHasNoGames(
  groupId: number,
  client: typeof prisma | TransactionClient = prisma,
): Promise<void> {
  const gameCount = await client.game.count({ where: { groupId } });
  if (gameCount > 0)
    throw new AppError(409, messages.error.group.hasGames);
}

async function updateGroup(
  leagueEditionId: number,
  groupId: number,
  input: { name?: string; qualifiersOverride?: number | null },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadGroupsEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  assertGroupsEditable(leagueEdition);
  const group = await loadGroup(leagueEditionId, groupId);
  const bracketCount = await prisma.bracket.count({
    where: { leagueEditionId },
  });
  const hasBracket = bracketCount > 0;
  if (
    hasBracket &&
    input.qualifiersOverride !== undefined &&
    input.qualifiersOverride !== group.qualifiersOverride
  ) {
    throw new AppError(409, messages.error.group.bracketExists);
  }
  const data: { name?: string; qualifiersOverride?: number | null } = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.qualifiersOverride !== undefined)
    data.qualifiersOverride = input.qualifiersOverride;
  try {
    const [updated, gameCounts] = await Promise.all([
      prisma.group.update({
        where: { id: groupId },
        data,
        include: groupWithTeamsInclude,
      }),
      loadGroupGameCounts(leagueEditionId, [groupId]),
    ]);
    const includeDeleted = isLeagueFinished(leagueEdition.status);
    const teams = updated.teams
      .map((t) => t.leagueTeam)
      .filter((lt) => includeDeleted || lt.team.status !== "DELETED")
      .map((lt) => toGroupTeamItem(lt, { includeStatus: includeDeleted }));
    const entry = (
      await buildGroupsStandings({
        edition: {
          id: leagueEdition.id,
          winPoints: leagueEdition.winPoints,
          lossPoints: leagueEdition.lossPoints,
          groupRoundType: leagueEdition.groupRoundType,
        },
        groups: [
          {
            id: updated.id,
            name: updated.name,
            qualifiers: effectiveQualifiers(
              updated.qualifiersOverride,
              leagueEdition.defaultQualifiersPerGroup,
            ),
            teams,
          },
        ],
      })
    ).get(updated.id);
    return toGroupItem(updated, leagueEdition.defaultQualifiersPerGroup, {
      includeDeleted,
      hasBracket,
      gameCounts: gameCounts.get(groupId),
      standings: entry?.standings ?? [],
      tieIssues: entry?.tieIssues ?? [],
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002")
      throw new AppError(409, messages.error.group.nameExists);
    if (code === "P2025")
      throw new AppError(404, messages.error.group.notFound);
    throw err;
  }
}

async function deleteGroup(
  leagueEditionId: number,
  groupId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadGroupsEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  assertGroupsEditable(leagueEdition);
  await loadGroup(leagueEditionId, groupId);
  await assertNoBracket(leagueEditionId);
  await assertGroupHasNoGames(groupId);
  try {
    await prisma.$transaction([
      prisma.groupTeam.deleteMany({ where: { groupId } }),
      prisma.group.delete({ where: { id: groupId } }),
    ]);
  } catch (err: unknown) {
    // Backstop for the Restrict FK from games.group_id (a game created concurrently).
    if ((err as { code?: string })?.code === "P2003")
      throw new AppError(409, messages.error.group.hasGames);
    throw err;
  }
  const unassignedCount = await countUnassigned(leagueEditionId);
  return { unassignedCount, issues: buildUnassignedIssue(unassignedCount) };
}

async function buildPlacementResult(
  leagueEditionId: number,
  groupIds: number[],
  leagueDefault: number | null,
) {
  const [affectedGroups, unassignedCount] = await Promise.all([
    loadGroupSummaries(leagueEditionId, groupIds, leagueDefault),
    countUnassigned(leagueEditionId),
  ]);
  return {
    affectedGroups,
    unassignedCount,
    issues: buildUnassignedIssue(unassignedCount),
  };
}

async function assignTeam(
  leagueEditionId: number,
  groupId: number,
  leagueTeamId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition } = await loadAssignmentContext(
    leagueEditionId,
    groupId,
    leagueTeamId,
    { organizerId: organizerIdFromScope(scope) },
  );
  await assertNoBracket(leagueEditionId);
  let assignment: { changed: boolean; previousGroupId: number | null };
  try {
    assignment = await runReadCommittedTransaction(async (tx) => {
      await lockLeagueTeams(tx, [leagueTeamId], leagueEditionId);
      const activeCount = await tx.leagueTeam.count({
        where: { id: leagueTeamId, leagueEditionId, status: "ACTIVE" },
      });
      if (activeCount === 0)
        throw new AppError(404, messages.error.leagueTeam.notFound);

      // 1. Unlocked read: find the group the team is in right now.
      const before = await tx.groupTeam.findUnique({
        where: { leagueTeamId },
      });

      // 2. Lock the target group and the current group, once, in sorted order.
      const groupIdsToLock =
        before && before.groupId !== groupId
          ? [groupId, before.groupId]
          : [groupId];
      await lockGroups(tx, groupIdsToLock, leagueEditionId);

      // 3. Re-read after acquiring locks: the team may have moved meanwhile.
      const existing = await tx.groupTeam.findUnique({
        where: { leagueTeamId },
      });

      if (existing?.groupId !== before?.groupId) {
        // Moved between the unlocked read and the lock: report a conflict
        // instead of retrying inside the transaction; the client retries
        // with fresh state.
        throw new AppError(409, messages.error.group.teamAssignConflict);
      }

      if (existing && existing.groupId === groupId) {
        return { changed: false, previousGroupId: existing.groupId };
      }

      await assertNoBracket(leagueEditionId, tx);
      await assertGroupHasNoGames(groupId, tx);
      if (existing) await assertGroupHasNoGames(existing.groupId, tx);

      await tx.groupTeam.upsert({
        where: { leagueTeamId },
        create: { groupId, leagueTeamId },
        update: { groupId },
      });
      return { changed: true, previousGroupId: existing?.groupId ?? null };
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "P2002")
      throw new AppError(409, messages.error.group.teamAssignConflict);
    throw err;
  }

  // Re-assigning to the same group is a no-op: idempotent, not blocked by the group lock.
  if (!assignment.changed) {
    return buildPlacementResult(leagueEditionId, [groupId], leagueEdition.defaultQualifiersPerGroup);
  }

  return buildPlacementResult(
    leagueEditionId,
    assignment.previousGroupId !== null
      ? [groupId, assignment.previousGroupId]
      : [groupId],
    leagueEdition.defaultQualifiersPerGroup,
  );
}

async function removeTeam(
  leagueEditionId: number,
  groupId: number,
  leagueTeamId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const { leagueEdition } = await loadRemovalContext(
    leagueEditionId,
    groupId,
    { organizerId: organizerIdFromScope(scope) },
  );
  await assertNoBracket(leagueEditionId);
  await runReadCommittedTransaction(async (tx) => {
    await lockLeagueTeams(tx, [leagueTeamId], leagueEditionId);
    await lockGroups(tx, [groupId], leagueEditionId);
    await assertNoBracket(leagueEditionId, tx);
    await assertGroupHasNoGames(groupId, tx);
    const row = await tx.groupTeam.findFirst({
      where: { leagueTeamId, groupId },
    });
    if (!row) throw new AppError(404, messages.error.group.teamNotInGroup);
    await tx.groupTeam.delete({ where: { id: row.id } });
  });
  return buildPlacementResult(
    leagueEditionId,
    [groupId],
    leagueEdition.defaultQualifiersPerGroup,
  );
}

export default {
  listGroups,
  listUnassignedTeams,
  createGroup,
  updateGroup,
  deleteGroup,
  assignTeam,
  removeTeam,
};
