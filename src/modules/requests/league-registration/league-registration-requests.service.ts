import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import { loadLeagueEditionContext } from "../../leagues/editions/lib/league-edition.access.ts";
import { throwDenial } from "../../leagues/editions/league-editions.policy.ts";
import { evaluateCreateRegistrationRequest } from "./league-registration-requests.policy.ts";
import { buildLeagueRegistrationPendingKey } from "./lib/league-registration-request.rules.ts";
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

  const seasonRosterCount = await prisma.teamSeasonMember.count({
    where: {
      teamId: input.teamId,
      seasonId: leagueEdition.seasonId,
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
    select: { id: true },
  });
  if (existingPending) {
    throw new AppError(
      409,
      messages.error.leagueRegistrationRequest.duplicatePending,
    );
  }

  try {
    const created = await prisma.leagueRegistrationRequest.create({
      data: {
        leagueEditionId: editionId,
        teamId: input.teamId,
        organizationId: team.organizationId,
        requestedByUserId: actor.userId,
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

  const existing = await prisma.leagueRegistrationRequest.findUnique({
    where: { id: requestId },
    select: { id: true, leagueEditionId: true, organizationId: true, status: true },
  });
  if (
    !existing ||
    (editionId !== undefined && existing.leagueEditionId !== editionId)
  ) {
    throw new AppError(404, messages.error.leagueRegistrationRequest.notFound);
  }

  if (!actor.isAdmin && !actor.managedOrgIds.has(existing.organizationId)) {
    throw new AppError(403, messages.error.leagueRegistrationRequest.notAuthorized);
  }

  if (existing.status !== "PENDING") {
    throw new AppError(409, messages.error.leagueRegistrationRequest.notPending);
  }

  const result = await prisma.leagueRegistrationRequest.updateMany({
    where: { id: requestId, status: "PENDING" },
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
  hydrateByIds,
};
