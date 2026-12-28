import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { messages } from "../../../../language/message.ts";
import type {
  BracketSlot,
  BracketStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import {
  runReadCommittedTransaction,
  type TransactionClient,
} from "../../../../shared/transaction.ts";
import { toEditionSummary } from "../../../leagues/editions/lib/league-edition.mapper.ts";
import { lockLeagueTeams } from "../../../leagues/editions/lib/league-edition.locks.ts";
import { isGroupedFormat } from "../../format/lib/format.rules.ts";
import {
  competitionEditionSelect,
  loadCompetitionEdition,
  type CompetitionEdition,
} from "../../lib/competition.access.ts";
import {
  lockBracket,
  lockBracketSeries,
  lockGroups,
} from "../../lib/competition.locks.ts";
import {
  buildBracketCreateLock,
  buildBracketIssues,
} from "../lib/brackets.advisories.ts";
import {
  loadBracketOrNull,
  loadBracketOrThrow,
  throwBracketCreateDenial,
  throwBracketDeleteDenial,
  throwBracketStatusDenial,
  throwRoundBestOfDenial,
  throwSlotSwapDenial,
} from "../lib/brackets.access.ts";
import {
  buildFeederMap,
  toAdminBracket,
  toBracketTeamItem,
} from "../lib/brackets.mapper.ts";
import {
  loadActiveEditionTeams,
  loadGroupedBracketSeedData,
  type BracketRow,
} from "../lib/brackets.queries.ts";
import {
  buildBracketStructure,
  evaluateBracketCreate,
  evaluateBracketDelete,
  evaluateBracketStatusChange,
  evaluateRoundBestOfChange,
  evaluateSlotSwap,
  nextPowerOfTwo,
  totalRoundsForSize,
  type BestOfValue,
  type BracketSeedInput,
} from "../lib/brackets.rules.ts";
import {
  LEGACY_ADMIN_SCOPE,
  organizerIdFromScope,
  organizerWhere,
  type TenantScope,
} from "../../../../authz/tenant-scope.ts";

interface CreateBracketInput {
  defaultBestOf?: BestOfValue;
  roundBestOf?: Record<string, BestOfValue>;
  seeds?: number[];
}

interface SwapSlotTarget {
  seriesId: number;
  slot: BracketSlot;
}

async function computeCreateLock(
  edition: CompetitionEdition,
  hasBracket: boolean,
  client: typeof prisma | TransactionClient = prisma,
) {
  if (edition.format === null) {
    return buildBracketCreateLock(
      evaluateBracketCreate({
        status: edition.status,
        format: null,
        hasBracket,
        groupsReady: false,
        qualifierCount: 0,
      }),
    );
  }
  if (isGroupedFormat(edition.format)) {
    const groupedData = await loadGroupedBracketSeedData(edition, client);
    return buildBracketCreateLock(
      evaluateBracketCreate({
        status: edition.status,
        format: edition.format,
        hasBracket,
        groupsReady: groupedData.groupsReady,
        qualifierCount: groupedData.seeds.length,
      }),
    );
  }
  const activeCount = await client.leagueTeam.count({
    where: {
      leagueEditionId: edition.id,
      status: "ACTIVE",
      team: { status: { not: "DELETED" } },
    },
  });
  return buildBracketCreateLock(
    evaluateBracketCreate({
      status: edition.status,
      format: edition.format,
      hasBracket,
      groupsReady: true,
      qualifierCount: activeCount,
    }),
  );
}

function buildAdminBracketPayload(
  edition: CompetitionEdition,
  bracket: BracketRow | null,
) {
  return {
    edition: toEditionSummary(edition),
    bracket: bracket ? toAdminBracket(bracket, edition.status) : null,
  };
}

async function getBracket(
  leagueEditionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const bracket = await loadBracketOrNull(leagueEditionId);
  const createLock = await computeCreateLock(leagueEdition, bracket !== null);
  return {
    ...buildAdminBracketPayload(leagueEdition, bracket),
    createLock,
  };
}

async function previewBracket(
  leagueEditionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  const leagueEdition = await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const existingBracket = await loadBracketOrNull(leagueEditionId);
  const hasBracket = existingBracket !== null;

  if (leagueEdition.format === null) {
    const createLock = buildBracketCreateLock(
      evaluateBracketCreate({
        status: leagueEdition.status,
        format: null,
        hasBracket,
        groupsReady: false,
        qualifierCount: 0,
      }),
    );
    return {
      edition: toEditionSummary(leagueEdition),
      createLock,
      canCreate: createLock === null,
      mode: null,
      size: 0,
      totalRounds: 0,
      byeCount: 0,
      firstRoundSeriesCount: 0,
      seeds: [],
      candidates: [],
      issues: [],
    };
  }

  if (isGroupedFormat(leagueEdition.format)) {
    const groupedData = await loadGroupedBracketSeedData(leagueEdition);
    const createLock = buildBracketCreateLock(
      evaluateBracketCreate({
        status: leagueEdition.status,
        format: leagueEdition.format,
        hasBracket,
        groupsReady: groupedData.groupsReady,
        qualifierCount: groupedData.seeds.length,
      }),
    );

    if (groupedData.groupsReady && groupedData.seeds.length >= 2) {
      const planned = buildBracketStructure(
        groupedData.seeds.map((s) => ({
          leagueTeamId: s.leagueTeamId,
          seed: s.seed,
          groupId: s.groupId,
        })),
      );
      const r1Teams = new Set<number>();
      for (const node of planned.seriesNodes) {
        if (node.roundNumber === 1) {
          if (node.teamALeagueTeamId !== null) r1Teams.add(node.teamALeagueTeamId);
          if (node.teamBLeagueTeamId !== null) r1Teams.add(node.teamBLeagueTeamId);
        }
      }
      const seeds = groupedData.seeds.map((s) => ({
        seed: s.seed,
        leagueTeamId: s.leagueTeamId,
        groupId: s.groupId,
        groupName: s.groupName,
        rankInGroup: s.rankInGroup,
        played: s.played,
        won: s.won,
        lost: s.lost,
        points: s.points,
        pointsFor: s.pointsFor,
        pointsAgainst: s.pointsAgainst,
        difference: s.difference,
        avgPoints: s.avgPoints,
        avgDifference: s.avgDifference,
        avgPointsFor: s.avgPointsFor,
        isBye: !r1Teams.has(s.leagueTeamId),
        team: {
          ...s.team,
          logoUrl: getPublicFileUrl(s.team.logoUrl, process.env.BASE_URL),
        },
        organization: s.organization,
      }));
      return {
        edition: toEditionSummary(leagueEdition),
        createLock,
        canCreate: createLock === null,
        mode: "GROUPED" as const,
        size: planned.size,
        totalRounds: planned.totalRounds,
        byeCount: planned.byeCount,
        firstRoundSeriesCount: planned.firstRoundSeriesCount,
        seeds,
        candidates: [],
        issues: buildBracketIssues({
          byeCount: planned.byeCount,
          firstRoundSeriesCount: planned.firstRoundSeriesCount,
          sameGroupMatchups: planned.sameGroupMatchups,
        }),
      };
    }

    return {
      edition: toEditionSummary(leagueEdition),
      createLock,
      canCreate: createLock === null,
      mode: "GROUPED" as const,
      size: 0,
      totalRounds: 0,
      byeCount: 0,
      firstRoundSeriesCount: 0,
      seeds: [],
      candidates: [],
      issues: [],
    };
  }

  const activeTeams = await loadActiveEditionTeams(leagueEditionId);
  const candidates = activeTeams.map((lt) => toBracketTeamItem(lt));
  const createLock = buildBracketCreateLock(
    evaluateBracketCreate({
      status: leagueEdition.status,
      format: leagueEdition.format,
      hasBracket,
      groupsReady: true,
      qualifierCount: activeTeams.length,
    }),
  );

  if (activeTeams.length >= 2) {
    const size = nextPowerOfTwo(activeTeams.length);
    const totalRounds = totalRoundsForSize(size);
    const byeCount = size - activeTeams.length;
    const firstRoundSeriesCount = activeTeams.length - size / 2;
    return {
      edition: toEditionSummary(leagueEdition),
      createLock,
      canCreate: createLock === null,
      mode: "KNOCKOUT_ONLY" as const,
      size,
      totalRounds,
      byeCount,
      firstRoundSeriesCount,
      seeds: [],
      candidates,
      issues: buildBracketIssues({
        byeCount,
        firstRoundSeriesCount,
        sameGroupMatchups: [],
      }),
    };
  }

  return {
    edition: toEditionSummary(leagueEdition),
    createLock,
    canCreate: createLock === null,
    mode: "KNOCKOUT_ONLY" as const,
    size: 0,
    totalRounds: 0,
    byeCount: 0,
    firstRoundSeriesCount: 0,
    seeds: [],
    candidates,
    issues: [],
  };
}

function buildRoundBestOfMap(
  totalRounds: number,
  defaultBestOf: BestOfValue,
  overrides?: Record<string, BestOfValue>,
): Record<number, BestOfValue> {
  const map: Record<number, BestOfValue> = {};
  for (let r = 1; r <= totalRounds; r += 1) {
    map[r] = defaultBestOf;
  }
  if (!overrides) return map;
  for (const [key, value] of Object.entries(overrides)) {
    const roundNumber = Number(key);
    if (
      !Number.isInteger(roundNumber) ||
      roundNumber < 1 ||
      roundNumber > totalRounds
    ) {
      throw new AppError(400, messages.error.bracket.roundNotFound);
    }
    map[roundNumber] = value;
  }
  return map;
}

async function createBracket(
  leagueEditionId: number,
  input: CreateBracketInput,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });

  let createdResult: { edition: CompetitionEdition; bracket: BracketRow };
  try {
    createdResult = await runReadCommittedTransaction(async (tx) => {
      const edition = await tx.leagueEdition.findFirst({
        where: { id: leagueEditionId, ...organizerWhere(scope) },
        select: competitionEditionSelect,
      });
      if (!edition) throw new AppError(404, messages.error.leagueEdition.notFound);

      let existing = await tx.bracket.findUnique({
        where: { leagueEditionId },
        select: { id: true },
      });

      if (edition.format === null) {
        throwBracketCreateDenial(
          evaluateBracketCreate({
            status: edition.status,
            format: null,
            hasBracket: existing !== null,
            groupsReady: false,
            qualifierCount: 0,
          }),
        );
      }

      let seedEntries: BracketSeedInput[];

      if (isGroupedFormat(edition.format!)) {
        if (input.seeds !== undefined) {
          throw new AppError(400, messages.error.bracket.seedsNotAllowed);
        }
        const groupRows = await tx.group.findMany({
          where: { leagueEditionId },
          select: { id: true },
        });
        await lockGroups(
          tx,
          groupRows.map((g) => g.id),
          leagueEditionId,
        );
        existing = await tx.bracket.findUnique({
          where: { leagueEditionId },
          select: { id: true },
        });
        const groupedData = await loadGroupedBracketSeedData(edition, tx);
        throwBracketCreateDenial(
          evaluateBracketCreate({
            status: edition.status,
            format: edition.format,
            hasBracket: existing !== null,
            groupsReady: groupedData.groupsReady,
            qualifierCount: groupedData.seeds.length,
          }),
        );
        seedEntries = groupedData.seeds.map((s) => ({
          leagueTeamId: s.leagueTeamId,
          seed: s.seed,
          groupId: s.groupId,
        }));
      } else {
        const editionTeamIds = (
          await tx.leagueTeam.findMany({
            where: { leagueEditionId, status: "ACTIVE" },
            select: { id: true },
          })
        ).map((t) => t.id);
        await lockLeagueTeams(tx, editionTeamIds, leagueEditionId);
        existing = await tx.bracket.findUnique({
          where: { leagueEditionId },
          select: { id: true },
        });
        const activeTeams = await loadActiveEditionTeams(leagueEditionId, tx);
        throwBracketCreateDenial(
          evaluateBracketCreate({
            status: edition.status,
            format: edition.format,
            hasBracket: existing !== null,
            groupsReady: true,
            qualifierCount: activeTeams.length,
          }),
        );
        if (!input.seeds || input.seeds.length < 2) {
          throw new AppError(400, messages.error.bracket.seedsRequired);
        }
        const activeSet = new Set(activeTeams.map((t) => t.id));
        if (
          new Set(input.seeds).size !== input.seeds.length ||
          input.seeds.some((id) => !activeSet.has(id))
        ) {
          throw new AppError(400, messages.error.bracket.seedsInvalid);
        }
        seedEntries = input.seeds.map((id, index) => ({
          leagueTeamId: id,
          seed: index + 1,
          groupId: null,
        }));
      }

      const size = nextPowerOfTwo(seedEntries.length);
      const totalRounds = totalRoundsForSize(size);
      const roundBestOfMap = buildRoundBestOfMap(
        totalRounds,
        input.defaultBestOf ?? 1,
        input.roundBestOf,
      );
      const planned = buildBracketStructure(seedEntries, roundBestOfMap);

      const bracket = await tx.bracket.create({
        data: {
          leagueEditionId,
          status: "DRAFT",
          size: planned.size,
          totalRounds: planned.totalRounds,
        },
      });

      const roundIdByNumber = new Map<number, number>();
      for (const round of planned.rounds) {
        const createdRound = await tx.bracketRound.create({
          data: {
            bracketId: bracket.id,
            roundNumber: round.roundNumber,
            bestOf: round.bestOf,
          },
        });
        roundIdByNumber.set(round.roundNumber, createdRound.id);
      }

      const seriesIdByKey = new Map<string, number>();
      for (let r = planned.totalRounds; r >= 1; r -= 1) {
        const nodesInRound = planned.seriesNodes.filter(
          (n) => n.roundNumber === r,
        );
        for (const node of nodesInRound) {
          const nextSeriesId =
            node.nextRound !== null && node.nextSlot !== null
              ? (seriesIdByKey.get(`${node.nextRound}:${node.nextSlot}`) ?? null)
              : null;
          const createdSeries = await tx.bracketSeries.create({
            data: {
              bracketId: bracket.id,
              roundId: roundIdByNumber.get(node.roundNumber)!,
              roundNumber: node.roundNumber,
              slot: node.slot,
              teamALeagueTeamId: node.teamALeagueTeamId,
              teamBLeagueTeamId: node.teamBLeagueTeamId,
              teamASeed: node.teamASeed,
              teamBSeed: node.teamBSeed,
              nextSeriesId,
              feedsIntoSlot: node.feedsIntoSlot,
            },
          });
          seriesIdByKey.set(`${node.roundNumber}:${node.slot}`, createdSeries.id);
        }
      }

      const loaded = await loadBracketOrThrow(leagueEditionId, tx);
      return { edition, bracket: loaded };
    });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002") {
      throw new AppError(409, messages.error.bracket.alreadyExists);
    }
    throw err;
  }

  return {
    ...buildAdminBracketPayload(createdResult.edition, createdResult.bracket),
    createLock: buildBracketCreateLock(
      evaluateBracketCreate({
        status: createdResult.edition.status,
        format: createdResult.edition.format,
        hasBracket: true,
        groupsReady: true,
        qualifierCount: 2,
      }),
    ),
  };
}

async function updateRoundBestOf(
  leagueEditionId: number,
  roundNumber: number,
  bestOf: BestOfValue,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const existing = await loadBracketOrThrow(leagueEditionId);
  if (!existing.rounds.some((r) => r.roundNumber === roundNumber)) {
    throw new AppError(404, messages.error.bracket.roundNotFound);
  }

  const updated = await runReadCommittedTransaction(async (tx) => {
    const edition = await tx.leagueEdition.findFirst({
      where: { id: leagueEditionId, ...organizerWhere(scope) },
      select: competitionEditionSelect,
    });
    if (!edition) throw new AppError(404, messages.error.leagueEdition.notFound);

    await lockBracket(tx, existing.id, leagueEditionId);
    const roundSeriesIds = existing.series
      .filter((s) => s.roundNumber === roundNumber)
      .map((s) => s.id);
    await lockBracketSeries(tx, roundSeriesIds, existing.id);

    const freshBracket = await loadBracketOrThrow(leagueEditionId, tx);
    const round = freshBracket.rounds.find(
      (r) => r.roundNumber === roundNumber,
    );
    if (!round) throw new AppError(404, messages.error.bracket.roundNotFound);

    const seriesInRound = freshBracket.series.filter(
      (s) => s.roundNumber === roundNumber,
    );
    const hasStartedRoundGames = seriesInRound.some((s) =>
      s.games.some((g) => g.status === "LIVE" || g.status === "FINISHED"),
    );
    const maxNonCanceledGamesInRound = seriesInRound.reduce(
      (max, s) =>
        Math.max(max, s.games.filter((g) => g.status !== "CANCELED").length),
      0,
    );

    throwRoundBestOfDenial(
      evaluateRoundBestOfChange({
        leagueStatus: edition.status,
        bestOf,
        hasStartedRoundGames,
        maxNonCanceledGamesInRound,
      }),
    );

    if (round.bestOf !== bestOf) {
      await tx.bracketRound.update({
        where: { id: round.id },
        data: { bestOf },
      });
    }

    const reloaded = await loadBracketOrThrow(leagueEditionId, tx);
    return { edition, bracket: reloaded };
  });

  return {
    ...buildAdminBracketPayload(updated.edition, updated.bracket),
    createLock: buildBracketCreateLock(
      evaluateBracketCreate({
        status: updated.edition.status,
        format: updated.edition.format,
        hasBracket: true,
        groupsReady: true,
        qualifierCount: 2,
      }),
    ),
  };
}

async function swapSlots(
  leagueEditionId: number,
  input: { first: SwapSlotTarget; second: SwapSlotTarget },
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  if (
    input.first.seriesId === input.second.seriesId &&
    input.first.slot === input.second.slot
  ) {
    throw new AppError(400, messages.error.bracket.swapSameSlot);
  }

  await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const existing = await loadBracketOrThrow(leagueEditionId);

  const updated = await runReadCommittedTransaction(async (tx) => {
    const edition = await tx.leagueEdition.findFirst({
      where: { id: leagueEditionId, ...organizerWhere(scope) },
      select: competitionEditionSelect,
    });
    if (!edition) throw new AppError(404, messages.error.leagueEdition.notFound);

    await lockBracket(tx, existing.id, leagueEditionId);
    await lockBracketSeries(
      tx,
      [input.first.seriesId, input.second.seriesId],
      existing.id,
    );

    const freshBracket = await loadBracketOrThrow(leagueEditionId, tx);
    const firstSeries = freshBracket.series.find(
      (s) => s.id === input.first.seriesId,
    );
    const secondSeries = freshBracket.series.find(
      (s) => s.id === input.second.seriesId,
    );
    if (!firstSeries || !secondSeries) {
      throw new AppError(404, messages.error.bracket.swapSlotNotFound);
    }

    const feederMap = buildFeederMap(freshBracket.series);

    const validateTarget = (
      series: typeof firstSeries,
      target: SwapSlotTarget,
    ) => {
      const fromSeriesId =
        feederMap.get(`${series.id}:${target.slot}`) ?? null;
      const teamId =
        target.slot === "A"
          ? series.teamALeagueTeamId
          : series.teamBLeagueTeamId;
      const seed = target.slot === "A" ? series.teamASeed : series.teamBSeed;
      const hasNonCanceled = series.games.some((g) => g.status !== "CANCELED");
      throwSlotSwapDenial(
        evaluateSlotSwap({
          leagueStatus: edition.status,
          isInitialSlot: fromSeriesId === null,
          hasTeam: teamId !== null,
          seriesHasNonCanceledGames: hasNonCanceled,
        }),
      );
      return { teamId, seed };
    };

    const firstVal = validateTarget(firstSeries, input.first);
    const secondVal = validateTarget(secondSeries, input.second);

    if (firstSeries.id === secondSeries.id) {
      await tx.bracketSeries.update({
        where: { id: firstSeries.id },
        data:
          input.first.slot === "A"
            ? {
                teamALeagueTeamId: secondVal.teamId,
                teamASeed: secondVal.seed,
                teamBLeagueTeamId: firstVal.teamId,
                teamBSeed: firstVal.seed,
              }
            : {
                teamALeagueTeamId: firstVal.teamId,
                teamASeed: firstVal.seed,
                teamBLeagueTeamId: secondVal.teamId,
                teamBSeed: secondVal.seed,
              },
      });
    } else {
      await tx.bracketSeries.update({
        where: { id: firstSeries.id },
        data:
          input.first.slot === "A"
            ? {
                teamALeagueTeamId: secondVal.teamId,
                teamASeed: secondVal.seed,
              }
            : {
                teamBLeagueTeamId: secondVal.teamId,
                teamBSeed: secondVal.seed,
              },
      });
      await tx.bracketSeries.update({
        where: { id: secondSeries.id },
        data:
          input.second.slot === "A"
            ? {
                teamALeagueTeamId: firstVal.teamId,
                teamASeed: firstVal.seed,
              }
            : {
                teamBLeagueTeamId: firstVal.teamId,
                teamBSeed: firstVal.seed,
              },
      });
    }

    const reloaded = await loadBracketOrThrow(leagueEditionId, tx);
    return { edition, bracket: reloaded };
  });

  return {
    ...buildAdminBracketPayload(updated.edition, updated.bracket),
    createLock: buildBracketCreateLock(
      evaluateBracketCreate({
        status: updated.edition.status,
        format: updated.edition.format,
        hasBracket: true,
        groupsReady: true,
        qualifierCount: 2,
      }),
    ),
  };
}

async function updateBracketStatus(
  leagueEditionId: number,
  targetStatus: BracketStatus,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const existing = await loadBracketOrThrow(leagueEditionId);

  const updated = await runReadCommittedTransaction(async (tx) => {
    const edition = await tx.leagueEdition.findFirst({
      where: { id: leagueEditionId, ...organizerWhere(scope) },
      select: competitionEditionSelect,
    });
    if (!edition) throw new AppError(404, messages.error.leagueEdition.notFound);

    await lockBracket(tx, existing.id, leagueEditionId);
    const freshBracket = await loadBracketOrThrow(leagueEditionId, tx);
    const hasStartedBracketGames = freshBracket.series.some((s) =>
      s.games.some((g) => g.status === "LIVE" || g.status === "FINISHED"),
    );

    throwBracketStatusDenial(
      evaluateBracketStatusChange({
        leagueStatus: edition.status,
        currentStatus: freshBracket.status,
        targetStatus,
        hasStartedBracketGames,
      }),
    );

    if (freshBracket.status !== targetStatus) {
      await tx.bracket.update({
        where: { id: freshBracket.id },
        data: { status: targetStatus },
      });
    }

    const reloaded = await loadBracketOrThrow(leagueEditionId, tx);
    return { edition, bracket: reloaded };
  });

  return {
    ...buildAdminBracketPayload(updated.edition, updated.bracket),
    createLock: buildBracketCreateLock(
      evaluateBracketCreate({
        status: updated.edition.status,
        format: updated.edition.format,
        hasBracket: true,
        groupsReady: true,
        qualifierCount: 2,
      }),
    ),
  };
}

async function deleteBracket(
  leagueEditionId: number,
  scope: TenantScope = LEGACY_ADMIN_SCOPE,
) {
  await loadCompetitionEdition(leagueEditionId, {
    organizerId: organizerIdFromScope(scope),
  });
  const existing = await loadBracketOrThrow(leagueEditionId);

  await runReadCommittedTransaction(async (tx) => {
    const edition = await tx.leagueEdition.findFirst({
      where: { id: leagueEditionId, ...organizerWhere(scope) },
      select: competitionEditionSelect,
    });
    if (!edition) throw new AppError(404, messages.error.leagueEdition.notFound);

    await lockBracket(tx, existing.id, leagueEditionId);
    const seriesRows = await tx.bracketSeries.findMany({
      where: { bracketId: existing.id },
      select: { id: true },
    });
    await lockBracketSeries(
      tx,
      seriesRows.map((s) => s.id),
      existing.id,
    );

    const startedCount = await tx.game.count({
      where: {
        bracketSeries: { bracketId: existing.id },
        status: { in: ["LIVE", "FINISHED"] },
      },
    });

    throwBracketDeleteDenial(
      evaluateBracketDelete({
        status: edition.status,
        hasStartedBracketGames: startedCount > 0,
      }),
    );

    await tx.game.updateMany({
      where: {
        bracketSeries: { bracketId: existing.id },
        rescheduledFromGameId: { not: null },
      },
      data: { rescheduledFromGameId: null },
    });
    await tx.game.deleteMany({
      where: { bracketSeries: { bracketId: existing.id } },
    });
    await tx.bracketSeries.updateMany({
      where: { bracketId: existing.id, nextSeriesId: { not: null } },
      data: { nextSeriesId: null },
    });
    await tx.bracketSeries.deleteMany({
      where: { bracketId: existing.id },
    });
    await tx.bracketRound.deleteMany({
      where: { bracketId: existing.id },
    });
    await tx.bracket.delete({ where: { id: existing.id } });
  });

  return { deleted: true };
}

export default {
  getBracket,
  previewBracket,
  createBracket,
  updateRoundBestOf,
  swapSlots,
  updateBracketStatus,
  deleteBracket,
};
