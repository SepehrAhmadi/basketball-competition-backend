import prisma from "../../../../config/db.config.ts";
import AppError from "../../../../utils/appError.ts";
import { messages } from "../../../../language/message.ts";
import type { TransactionClient } from "../../../../shared/transaction.ts";
import { isPlayerAgeEligible } from "./league-edition.rules.ts";
import { memberInclude } from "./league-edition.mapper.ts";
import type { LeagueEditionContext, LeagueTeamAccess } from "./league-edition.types.ts";
import { findPlayerUserIdsInOtherTeams } from "./league-edition.players.ts";
import { rosterRowPolicy, lockReasonMessage } from "../league-editions.policy.ts";

export type AddableRow = {
  id: number;
  userId: number;
  role: "COACH" | "PLAYER";
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  user: { id: number; birthDate: Date | null };
};

/** Loads and validates the toggle permission of the requested live team members. */
export async function loadAddableRows(
  ids: number[],
  teamId: number,
  access: LeagueTeamAccess,
  leagueEdition: LeagueEditionContext,
): Promise<AddableRow[]> {
  const rows = await prisma.teamMember.findMany({
    where: {
      id: { in: ids },
      teamId,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
    include: { user: { select: { id: true, birthDate: true } } },
  });
  if (rows.length !== ids.length) {
    const found = new Set(rows.map((r) => r.id));
    const missing = ids.filter((id) => !found.has(id));
    throw new AppError(
      404,
      `${messages.error.leagueRoster.teamMemberNotFound}: ${missing.join(", ")}`,
    );
  }

  for (const row of rows) {
    const decision = rosterRowPolicy(access, leagueEdition, {
      teamMemberId: row.id,
      isHeadCoach: row.isHeadCoach,
    });
    if (!decision.canToggle)
      throw new AppError(403, lockReasonMessage(decision.lockReason));
  }
  return rows;
}

/** Enforces age eligibility and the one-team-per-league rule for players. */
export async function assertPlayersEligible(
  rows: AddableRow[],
  leagueEditionId: number,
  leagueTeamId: number,
  minBirthDate: Date | null,
): Promise<void> {
  const playerUserIds = rows
    .filter((r) => r.role === "PLAYER")
    .map((r) => r.userId);
  const clashUserIds = await findPlayerUserIdsInOtherTeams(
    leagueEditionId,
    leagueTeamId,
    playerUserIds,
  );

  for (const row of rows) {
    if (row.role !== "PLAYER") continue;
    const age = isPlayerAgeEligible(row.user.birthDate, minBirthDate);
    if (!age.ok) {
      throw new AppError(
        400,
        age.reason === "BIRTH_DATE_MISSING"
          ? messages.error.leagueRoster.birthDateRequired
          : messages.error.leagueRoster.ageIneligible,
      );
    }
    if (clashUserIds.has(row.userId))
      throw new AppError(409, messages.error.leagueRoster.playerInOtherTeam);
  }
}

/** Reactivates DELETED snapshot rows and creates missing ones inside an active tx, then reloads for output. */
export async function persistRosterRowsInTx(
  tx: TransactionClient,
  leagueTeamId: number,
  rows: AddableRow[],
) {
  if (rows.length === 0) return [];

  const existing = await tx.leagueTeamMember.findMany({
    where: {
      leagueTeamId,
      OR: rows.map((r) => ({ userId: r.userId, role: r.role })),
    },
  });
  const byUserRole = new Map(existing.map((e) => [`${e.userId}:${e.role}`, e]));
  for (const row of rows) {
    if (byUserRole.get(`${row.userId}:${row.role}`)?.status === "ACTIVE") {
      throw new AppError(409, messages.error.leagueRoster.alreadyInRoster);
    }
  }

  const missing: AddableRow[] = [];
  for (const row of rows) {
    const existingRow = byUserRole.get(`${row.userId}:${row.role}`);
    if (existingRow) {
      await tx.leagueTeamMember.update({
        where: { id: existingRow.id },
        data: {
          status: "ACTIVE",
          teamMemberId: row.id,
          jerseyNumber: row.jerseyNumber,
          isHeadCoach: row.isHeadCoach,
        },
      });
    } else {
      missing.push(row);
    }
  }

  if (missing.length > 0) {
    await tx.leagueTeamMember.createMany({
      data: missing.map((row) => ({
        leagueTeamId,
        teamMemberId: row.id,
        userId: row.userId,
        role: row.role,
        jerseyNumber: row.jerseyNumber,
        isHeadCoach: row.isHeadCoach,
        status: "ACTIVE",
      })),
    });
  }

  const created = await tx.leagueTeamMember.findMany({
    where: {
      leagueTeamId,
      OR: rows.map((r) => ({ userId: r.userId, role: r.role })),
    },
    include: memberInclude,
  });
  const byKey = new Map(created.map((r) => [`${r.userId}:${r.role}`, r]));
  return rows.map((r) => byKey.get(`${r.userId}:${r.role}`)!);
}

/** Reactivates DELETED rows and creates missing ones, then reloads for output. */
export async function persistRosterRows(leagueTeamId: number, rows: AddableRow[]) {
  return prisma.$transaction((tx) =>
    persistRosterRowsInTx(tx, leagueTeamId, rows),
  );
}
