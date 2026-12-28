import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import { runReadCommittedTransaction } from "../../../shared/transaction.ts";
import { loadLeagueEditionContext } from "../../leagues/editions/lib/league-edition.access.ts";
import { lockLeagueEdition } from "../../leagues/editions/lib/league-edition.locks.ts";
import { createOrReactivateLeagueTeamInTx } from "../../leagues/editions/lib/league-team.writes.ts";
import { throwDenial } from "../../leagues/editions/league-editions.policy.ts";
import { evaluateCreateRegistrationRequest } from "./league-registration-requests.policy.ts";
import {
  buildLeagueRegistrationPendingKey,
  evaluateApproveRequest,
  type ApproveLockCode,
} from "./lib/league-registration-request.rules.ts";
import { expireStaleLeagueRegistrationRequests } from "./lib/league-registration-request.lifecycle.ts";
import {
  leagueRegistrationRequestInclude,
  loadTeamEligibilitySnapshots,
  toUserLeagueRegistrationRequestItem,
} from "./lib/league-registration-request.mapper.ts";

export interface CreateLeagueRegistrationRequestInput {
  teamId: number;
  note?: string;
}

function throwApproveDenial(code: ApproveLockCode): never {
  switch (code) {
    case "NOT_PENDING":
      throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
    case "EDITION_STATUS_CLOSED":
      throw new AppError(409, messages.error.leagueEdition.registrationClosed);
    case "WINDOW_CLOSED":
      throw new AppError(409, messages.error.leagueRegistrationRequest.windowClosed);
    case "CAPACITY_FULL":
      throw new AppError(409, messages.error.leagueEdition.capacityFull);
    case "TEAM_NOT_ACTIVE":
    case "ORG_NOT_ACTIVE":
      throw new AppError(400, messages.error.leagueRegistrationRequest.teamNotActive);
    case "NO_SEASON_ROSTER":
      throw new AppError(400, messages.error.leagueRegistrationRequest.noSeasonRoster);
    case "ALREADY_REGISTERED":
      throw new AppError(
        409,
        messages.error.leagueRegistrationRequest.alreadyRegistered,
      );
  }
}

async function createRequest(
  editionId: number,
  input: CreateLeagueRegistrationRequestInput,
  actor: Actor,
) {
  if (actor.userId === null) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  await expireStaleLeagueRegistrationRequests(new Date(), {
    leagueEditionId: editionId,
    organizationId: { in: [...actor.managedOrgIds] },
  });

  const leagueEdition = await loadLeagueEditionContext(editionId, actor);

  const team = await prisma.team.findUnique({
    where: { id: input.teamId },
    include: { organization: { select: { id: true, status: true } } },
  });
  if (!team || team.status === "DELETED") {
    throw new AppError(404, messages.error.team.notFound);
  }

  const evalResult = evaluateCreateRegistrationRequest(
    actor,
    leagueEdition,
    team.organizationId,
  );
  if (!evalResult.allowed) throwDenial(evalResult.reason);

  if (leagueEdition.registrationMode !== "APPROVAL_REQUIRED") {
    throw new AppError(409, messages.error.leagueEdition.registrationOpenOnly);
  }

  if (team.status !== "ACTIVE" || team.organization.status !== "ACTIVE") {
    throw new AppError(400, messages.error.leagueRegistrationRequest.teamNotActive);
  }

  const seasonRosterCount = await prisma.teamMember.count({
    where: {
      teamId: input.teamId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
  });
  if (seasonRosterCount === 0) {
    throw new AppError(
      400,
      messages.error.leagueRegistrationRequest.noSeasonRoster,
    );
  }

  const existingLeagueTeam = await prisma.leagueTeam.findUnique({
    where: {
      leagueEditionId_teamId: {
        leagueEditionId: editionId,
        teamId: input.teamId,
      },
    },
    select: { status: true },
  });
  if (existingLeagueTeam?.status === "ACTIVE") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.alreadyRegistered,
    );
  }

  const pendingKey = buildLeagueRegistrationPendingKey(editionId, input.teamId);
  const existingPending = await prisma.leagueRegistrationRequest.findUnique({
    where: { pendingKey },
    select: { id: true, direction: true },
  });
  if (existingPending) {
    throw new AppError(
      409,
      existingPending.direction === "ORGANIZER_INVITE"
        ? messages.error.leagueRegistrationRequest.inviteAlreadyPending
        : messages.error.leagueRegistrationRequest.duplicatePending,
    );
  }

  try {
    const created = await prisma.leagueRegistrationRequest.create({
      data: {
        leagueEditionId: editionId,
        teamId: input.teamId,
        organizationId: team.organizationId,
        requestedByUserId: actor.userId,
        direction: "CLUB_REQUEST",
        status: "PENDING",
        note: input.note?.trim() || null,
        pendingKey,
      },
      include: leagueRegistrationRequestInclude,
    });

    const snapshots = await loadTeamEligibilitySnapshots([created]);
    const item = toUserLeagueRegistrationRequestItem(
      created,
      actor,
      snapshots.get(created.id),
    );
    return {
      item,
      notifyMeta: {
        requestId: created.id,
        organizerId: leagueEdition.organizerId,
        editionId,
        seriesId: leagueEdition.series.id,
        seasonId: leagueEdition.seasonId,
        teamId: team.id,
        organizationId: team.organizationId,
        teamName: created.team.name,
        leagueName: created.leagueEdition.series.name,
      },
    };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002") {
      throw new AppError(
        409,
        messages.error.leagueRegistrationRequest.duplicatePending,
      );
    }
    throw err;
  }
}

async function listMyEditionRequests(editionId: number, actor: Actor) {
  const leagueEdition = await loadLeagueEditionContext(editionId, actor);
  if (actor.userId === null || actor.managedOrgIds.size === 0) {
    return { items: [], edition: leagueEdition.summary };
  }

  await expireStaleLeagueRegistrationRequests(new Date(), {
    leagueEditionId: editionId,
    organizationId: { in: [...actor.managedOrgIds] },
  });

  const rows = await prisma.leagueRegistrationRequest.findMany({
    where: {
      leagueEditionId: editionId,
      organizationId: { in: [...actor.managedOrgIds] },
      team: { status: { not: "DELETED" } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: leagueRegistrationRequestInclude,
  });

  const snapshots = await loadTeamEligibilitySnapshots(rows);
  return {
    edition: leagueEdition.summary,
    items: rows.map((row) =>
      toUserLeagueRegistrationRequestItem(row, actor, snapshots.get(row.id)),
    ),
  };
}

async function cancelRequest(
  requestId: number,
  actor: Actor,
  editionId?: number,
) {
  if (actor.userId === null) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  await expireStaleLeagueRegistrationRequests(new Date(), { id: requestId });

  const existing = await prisma.leagueRegistrationRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      leagueEditionId: true,
      organizationId: true,
      direction: true,
      status: true,
    },
  });
  if (
    !existing ||
    (editionId !== undefined && existing.leagueEditionId !== editionId)
  ) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }

  if (existing.direction !== "CLUB_REQUEST") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }

  if (!actor.isAdmin && !actor.managedOrgIds.has(existing.organizationId)) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  if (existing.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const result = await prisma.leagueRegistrationRequest.updateMany({
    where: { id: requestId, status: "PENDING", direction: "CLUB_REQUEST" },
    data: { status: "CANCELED", pendingKey: null },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const updated = await prisma.leagueRegistrationRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: leagueRegistrationRequestInclude,
  });
  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return toUserLeagueRegistrationRequestItem(
    updated,
    actor,
    snapshots.get(updated.id),
  );
}

async function acceptInvite(
  requestId: number,
  actor: Actor,
  editionId?: number,
) {
  if (actor.userId === null) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  await expireStaleLeagueRegistrationRequests(new Date(), { id: requestId });

  const initial = await prisma.leagueRegistrationRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      leagueEditionId: true,
      organizationId: true,
      teamId: true,
      direction: true,
      status: true,
    },
  });
  if (
    !initial ||
    (editionId !== undefined && initial.leagueEditionId !== editionId)
  ) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }
  if (!actor.managedOrgIds.has(initial.organizationId)) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }
  if (initial.direction !== "ORGANIZER_INVITE") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }
  if (initial.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const { updated, createdLeagueTeamId } = await runReadCommittedTransaction(
    async (tx) => {
      await lockLeagueEdition(tx, initial.leagueEditionId);

      const reqRow = await tx.leagueRegistrationRequest.findUnique({
        where: { id: requestId },
        include: {
          team: {
            select: {
              id: true,
              status: true,
              organization: { select: { id: true, status: true } },
            },
          },
          leagueEdition: {
            select: {
              id: true,
              status: true,
              rosterDeadline: true,
              maxTeams: true,
            },
          },
        },
      });
      if (!reqRow) {
        throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
      }
      if (reqRow.direction !== "ORGANIZER_INVITE") {
        throw new AppError(
          409,
          messages.error.leagueRegistrationRequest.directionMismatch,
        );
      }

      const [activeTeamsCount, seasonRosterCount, existingLeagueTeam] =
        await Promise.all([
          tx.leagueTeam.count({
            where: {
              leagueEditionId: reqRow.leagueEditionId,
              status: "ACTIVE",
              team: { status: { not: "DELETED" } },
            },
          }),
          tx.teamMember.count({
            where: {
              teamId: reqRow.teamId,
              status: "ACTIVE",
              user: { status: "ACTIVE" },
            },
          }),
          tx.leagueTeam.findUnique({
            where: {
              leagueEditionId_teamId: {
                leagueEditionId: reqRow.leagueEditionId,
                teamId: reqRow.teamId,
              },
            },
            select: { status: true },
          }),
        ]);

      const denial = evaluateApproveRequest({
        requestStatus: reqRow.status,
        editionStatus: reqRow.leagueEdition.status,
        rosterDeadline: reqRow.leagueEdition.rosterDeadline,
        activeTeamsCount,
        maxTeams: reqRow.leagueEdition.maxTeams,
        teamStatus: reqRow.team.status,
        organizationStatus: reqRow.team.organization.status,
        seasonRosterCount,
        alreadyActiveInEdition: existingLeagueTeam?.status === "ACTIVE",
      });
      if (denial !== null) throwApproveDenial(denial);

      const createdTeamRow = await createOrReactivateLeagueTeamInTx(tx, {
        leagueEditionId: reqRow.leagueEditionId,
        teamId: reqRow.teamId,
      });

      const approved = await tx.leagueRegistrationRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          pendingKey: null,
          reviewedByUserId: actor.userId,
          reviewedAt: new Date(),
          resultingLeagueTeamId: createdTeamRow.id,
        },
        include: leagueRegistrationRequestInclude,
      });

      return { updated: approved, createdLeagueTeamId: createdTeamRow.id };
    },
  );

  const editionOwner = await prisma.leagueEdition.findUnique({
    where: { id: updated.leagueEditionId },
    select: { organizerId: true },
  });
  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return {
    item: toUserLeagueRegistrationRequestItem(
      updated,
      actor,
      snapshots.get(updated.id),
    ),
    notifyMeta: {
      requestId: updated.id,
      organizerId: editionOwner?.organizerId ?? null,
      editionId: updated.leagueEditionId,
      teamId: updated.teamId,
      organizationId: updated.organizationId,
      leagueTeamId: createdLeagueTeamId,
      teamName: updated.team.name,
      leagueName: updated.leagueEdition.series.name,
    },
  };
}

async function rejectInvite(
  requestId: number,
  input: { responseNote?: string },
  actor: Actor,
  editionId?: number,
) {
  if (actor.userId === null) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  await expireStaleLeagueRegistrationRequests(new Date(), { id: requestId });

  const existing = await prisma.leagueRegistrationRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      leagueEditionId: true,
      organizationId: true,
      direction: true,
      status: true,
    },
  });
  if (
    !existing ||
    (editionId !== undefined && existing.leagueEditionId !== editionId)
  ) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }
  if (!actor.managedOrgIds.has(existing.organizationId)) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }
  if (existing.direction !== "ORGANIZER_INVITE") {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.directionMismatch,
    );
  }
  if (existing.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const result = await prisma.leagueRegistrationRequest.updateMany({
    where: {
      id: requestId,
      status: "PENDING",
      direction: "ORGANIZER_INVITE",
    },
    data: {
      status: "REJECTED",
      pendingKey: null,
      responseNote: input.responseNote?.trim() || null,
      reviewedByUserId: actor.userId,
      reviewedAt: new Date(),
    },
  });
  if (result.count === 0) {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const updated = await prisma.leagueRegistrationRequest.findUniqueOrThrow({
    where: { id: requestId },
    include: leagueRegistrationRequestInclude,
  });
  const editionOwner = await prisma.leagueEdition.findUnique({
    where: { id: updated.leagueEditionId },
    select: { organizerId: true },
  });
  const snapshots = await loadTeamEligibilitySnapshots([updated]);
  return {
    item: toUserLeagueRegistrationRequestItem(
      updated,
      actor,
      snapshots.get(updated.id),
    ),
    notifyMeta: {
      requestId: updated.id,
      organizerId: editionOwner?.organizerId ?? null,
      editionId: updated.leagueEditionId,
      teamId: updated.teamId,
      organizationId: updated.organizationId,
      teamName: updated.team.name,
      leagueName: updated.leagueEdition.series.name,
      responseNote: updated.responseNote,
    },
  };
}

async function hydrateByIds(ids: number[], actor: Actor) {
  if (ids.length === 0) {
    return new Map<
      number,
      ReturnType<typeof toUserLeagueRegistrationRequestItem>
    >();
  }
  const rows = await prisma.leagueRegistrationRequest.findMany({
    where: { id: { in: ids } },
    include: leagueRegistrationRequestInclude,
  });
  const snapshots = await loadTeamEligibilitySnapshots(rows);
  return new Map(
    rows.map((row) => [
      row.id,
      toUserLeagueRegistrationRequestItem(row, actor, snapshots.get(row.id)),
    ]),
  );
}

export default {
  createRequest,
  listMyEditionRequests,
  cancelRequest,
  acceptInvite,
  rejectInvite,
  hydrateByIds,
};
