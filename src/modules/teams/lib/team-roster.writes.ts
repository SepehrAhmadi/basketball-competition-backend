import type { TransactionClient } from "../../../shared/transaction.ts";
import {
  syncDemotedHeadCoachesInRegistrationLeagues,
  syncHeadCoachToRegistrationLeagues,
} from "../../leagues/editions/lib/league-edition.head-coach-sync.ts";

/**
 * Demotes any active head coaches on `teamId` other than `exceptMemberId`,
 * and mirrors the demotion to REGISTRATION-stage league snapshots only.
 * ACTIVE and FINISHED league snapshots remain immutable.
 */
export async function demoteOtherHeadCoaches(
  tx: TransactionClient,
  teamId: number,
  exceptMemberId?: number,
): Promise<void> {
  await tx.teamMember.updateMany({
    where: {
      teamId,
      isHeadCoach: true,
      status: "ACTIVE",
      ...(exceptMemberId !== undefined && { id: { not: exceptMemberId } }),
    },
    data: { isHeadCoach: false },
  });

  await syncDemotedHeadCoachesInRegistrationLeagues(tx, teamId, exceptMemberId);
}

/**
 * Syncs live jerseyNumber / isHeadCoach edits ONLY to ACTIVE league rosters
 * whose edition is currently in REGISTRATION status.
 */
export async function syncMemberSnapshotToRegistrationLeagues(
  tx: TransactionClient,
  params: {
    teamMemberId: number;
    jerseyNumber?: number | null;
    isHeadCoach?: boolean;
  },
): Promise<void> {
  const data: { jerseyNumber?: number | null; isHeadCoach?: boolean } = {};
  if (params.jerseyNumber !== undefined) data.jerseyNumber = params.jerseyNumber;
  if (params.isHeadCoach !== undefined) data.isHeadCoach = params.isHeadCoach;
  if (Object.keys(data).length === 0) return;

  await tx.leagueTeamMember.updateMany({
    where: {
      teamMemberId: params.teamMemberId,
      status: "ACTIVE",
      leagueTeam: {
        status: "ACTIVE",
        leagueEdition: { status: "REGISTRATION" },
      },
    },
    data,
  });
}

export interface UpsertTeamMemberInput {
  teamId: number;
  userId: number;
  organizationId: number;
  role: "COACH" | "PLAYER";
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  fallbackNullJerseyOnConflict?: boolean;
}

/**
 * Reactivates a `LEFT` `TeamMember` row or creates a new ACTIVE row,
 * handles head-coach demotion + registration-stage league sync, and optionally
 * falls back to `jerseyNumber = null` if another active teammate already holds
 * the suggested jersey number.
 */
export async function upsertTeamMember(
  tx: TransactionClient,
  input: UpsertTeamMemberInput,
) {
  let effectiveJerseyNumber = input.role === "PLAYER" ? input.jerseyNumber : null;
  let jerseyCleared = false;

  if (
    input.fallbackNullJerseyOnConflict &&
    input.role === "PLAYER" &&
    effectiveJerseyNumber !== null
  ) {
    const jerseyHolder = await tx.teamMember.findFirst({
      where: {
        teamId: input.teamId,
        jerseyNumber: effectiveJerseyNumber,
        status: "ACTIVE",
        userId: { not: input.userId },
      },
      select: { id: true },
    });
    if (jerseyHolder) {
      effectiveJerseyNumber = null;
      jerseyCleared = true;
    }
  }

  const existingLeftMember = await tx.teamMember.findFirst({
    where: {
      teamId: input.teamId,
      userId: input.userId,
      role: input.role,
      status: "LEFT",
    },
  });

  if (input.isHeadCoach) {
    await demoteOtherHeadCoaches(
      tx,
      input.teamId,
      existingLeftMember?.id,
    );
  }

  const now = new Date();
  const member = existingLeftMember
    ? await tx.teamMember.update({
        where: { id: existingLeftMember.id },
        data: {
          status: "ACTIVE",
          jerseyNumber: effectiveJerseyNumber,
          isHeadCoach: input.isHeadCoach,
          organizationId: input.organizationId,
          joinedAt: now,
          leftAt: null,
        },
      })
    : await tx.teamMember.create({
        data: {
          teamId: input.teamId,
          userId: input.userId,
          organizationId: input.organizationId,
          role: input.role,
          jerseyNumber: effectiveJerseyNumber,
          isHeadCoach: input.isHeadCoach,
          status: "ACTIVE",
          joinedAt: now,
        },
      });

  if (input.isHeadCoach) {
    await syncHeadCoachToRegistrationLeagues(tx, {
      teamId: input.teamId,
      headCoach: {
        teamMemberId: member.id,
        userId: member.userId,
      },
    });
  }

  return { member, jerseyCleared };
}
