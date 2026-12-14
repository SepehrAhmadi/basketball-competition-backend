import type { TransactionClient } from "../../../shared/transaction.ts";
import { syncHeadCoachToRegistrationLeagues } from "../../leagues/editions/lib/league-edition.head-coach-sync.ts";

/**
 * Demotes any active head coaches on `(teamId, seasonId)` other than `exceptMemberId`.
 * Head-coach uniqueness is not a DB constraint, so every path that promotes
 * a head coach runs through this helper inside the same transaction.
 */
export async function demoteOtherHeadCoaches(
  tx: TransactionClient,
  teamId: number,
  seasonId: number,
  exceptMemberId?: number,
): Promise<void> {
  await tx.teamSeasonMember.updateMany({
    where: {
      teamId,
      seasonId,
      isHeadCoach: true,
      status: "ACTIVE",
      ...(exceptMemberId !== undefined && { id: { not: exceptMemberId } }),
    },
    data: { isHeadCoach: false },
  });
}

export interface UpsertTeamSeasonMemberInput {
  teamId: number;
  seasonId: number;
  userId: number;
  organizationId: number;
  role: "COACH" | "PLAYER";
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  fallbackNullJerseyOnConflict?: boolean;
}

/**
 * Reactivates a soft-deleted `TeamSeasonMember` row or creates a new ACTIVE row,
 * handles head-coach demotion + registration-stage league sync, and optionally
 * falls back to `jerseyNumber = null` if another active teammate already holds
 * the suggested jersey number.
 */
export async function upsertTeamSeasonMember(
  tx: TransactionClient,
  input: UpsertTeamSeasonMemberInput,
) {
  let effectiveJerseyNumber = input.role === "PLAYER" ? input.jerseyNumber : null;
  let jerseyCleared = false;

  if (
    input.fallbackNullJerseyOnConflict &&
    input.role === "PLAYER" &&
    effectiveJerseyNumber !== null
  ) {
    const jerseyHolder = await tx.teamSeasonMember.findFirst({
      where: {
        teamId: input.teamId,
        seasonId: input.seasonId,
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

  const existingDeletedMember = await tx.teamSeasonMember.findFirst({
    where: {
      teamId: input.teamId,
      seasonId: input.seasonId,
      userId: input.userId,
      role: input.role,
      status: "DELETED",
    },
  });

  if (input.isHeadCoach) {
    await demoteOtherHeadCoaches(
      tx,
      input.teamId,
      input.seasonId,
      existingDeletedMember?.id,
    );
  }

  const member = existingDeletedMember
    ? await tx.teamSeasonMember.update({
        where: { id: existingDeletedMember.id },
        data: {
          status: "ACTIVE",
          jerseyNumber: effectiveJerseyNumber,
          isHeadCoach: input.isHeadCoach,
          organizationId: input.organizationId,
        },
      })
    : await tx.teamSeasonMember.create({
        data: {
          teamId: input.teamId,
          seasonId: input.seasonId,
          userId: input.userId,
          organizationId: input.organizationId,
          role: input.role,
          jerseyNumber: effectiveJerseyNumber,
          isHeadCoach: input.isHeadCoach,
          status: "ACTIVE",
        },
      });

  if (input.isHeadCoach) {
    await syncHeadCoachToRegistrationLeagues(tx, {
      teamId: input.teamId,
      seasonId: input.seasonId,
      teamSeasonMemberId: member.id,
    });
  }

  return { member, jerseyCleared };
}
