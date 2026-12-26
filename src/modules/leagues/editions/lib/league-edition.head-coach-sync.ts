import type { TransactionClient } from "../../../../shared/transaction.ts";

export interface HeadCoachSnapshotTarget {
  leagueTeamId: number;
  teamMemberId: number;
  userId: number;
}

/**
 * Activates head-coach roster snapshot rows in batch: reactivates/updates
 * existing (leagueTeamId, userId, role="COACH") rows and creates missing ones.
 */
async function activateHeadCoachRosterRows(
  tx: TransactionClient,
  targets: HeadCoachSnapshotTarget[],
): Promise<void> {
  if (targets.length === 0) return;
  const leagueTeamIds = [...new Set(targets.map((t) => t.leagueTeamId))];
  const userIds = [...new Set(targets.map((t) => t.userId))];

  const existing = await tx.leagueTeamMember.findMany({
    where: {
      leagueTeamId: { in: leagueTeamIds },
      userId: { in: userIds },
      role: "COACH",
    },
    select: { id: true, leagueTeamId: true, userId: true },
  });

  const existingByKey = new Map(
    existing.map((e) => [`${e.leagueTeamId}:${e.userId}`, e.id]),
  );

  const missing: HeadCoachSnapshotTarget[] = [];
  for (const t of targets) {
    const existingId = existingByKey.get(`${t.leagueTeamId}:${t.userId}`);
    if (existingId !== undefined) {
      await tx.leagueTeamMember.update({
        where: { id: existingId },
        data: {
          status: "ACTIVE",
          teamMemberId: t.teamMemberId,
          jerseyNumber: null,
          isHeadCoach: true,
        },
      });
    } else {
      missing.push(t);
    }
  }

  if (missing.length > 0) {
    await tx.leagueTeamMember.createMany({
      data: missing.map((t) => ({
        leagueTeamId: t.leagueTeamId,
        teamMemberId: t.teamMemberId,
        userId: t.userId,
        role: "COACH",
        jerseyNumber: null,
        isHeadCoach: true,
        status: "ACTIVE",
      })),
      skipDuplicates: true,
    });
  }
}

/**
 * Adds the team's ACTIVE head coach to the league roster snapshot.
 * No-op when the team has no head coach.
 */
export async function addHeadCoachToLeagueRoster(
  tx: TransactionClient,
  params: { leagueTeamId: number; teamId: number },
): Promise<void> {
  const headCoach = await tx.teamMember.findFirst({
    where: {
      teamId: params.teamId,
      role: "COACH",
      isHeadCoach: true,
      status: "ACTIVE",
      user: { status: "ACTIVE" },
    },
    select: { id: true, userId: true },
  });
  if (!headCoach) return;
  await activateHeadCoachRosterRows(tx, [
    {
      leagueTeamId: params.leagueTeamId,
      teamMemberId: headCoach.id,
      userId: headCoach.userId,
    },
  ]);
}

/**
 * After a team-level head-coach assignment: adds/updates the head coach snapshot
 * in every ACTIVE league registration of the team whose league is in REGISTRATION.
 */
export async function syncHeadCoachToRegistrationLeagues(
  tx: TransactionClient,
  params: { teamId: number; headCoach: { teamMemberId: number; userId: number } },
): Promise<void> {
  const leagueTeams = await tx.leagueTeam.findMany({
    where: {
      teamId: params.teamId,
      status: "ACTIVE",
      leagueEdition: { status: "REGISTRATION" },
    },
    select: { id: true },
  });
  await activateHeadCoachRosterRows(
    tx,
    leagueTeams.map((lt) => ({
      leagueTeamId: lt.id,
      teamMemberId: params.headCoach.teamMemberId,
      userId: params.headCoach.userId,
    })),
  );
}

/**
 * Mirrors head-coach demotion to REGISTRATION-stage league snapshots ONLY.
 * ACTIVE and FINISHED league snapshots remain immutable.
 */
export async function syncDemotedHeadCoachesInRegistrationLeagues(
  tx: TransactionClient,
  teamId: number,
  exceptTeamMemberId?: number,
): Promise<void> {
  await tx.leagueTeamMember.updateMany({
    where: {
      isHeadCoach: true,
      status: "ACTIVE",
      ...(exceptTeamMemberId !== undefined && {
        OR: [
          { teamMemberId: null },
          { teamMemberId: { not: exceptTeamMemberId } },
        ],
      }),
      leagueTeam: {
        teamId,
        status: "ACTIVE",
        leagueEdition: { status: "REGISTRATION" },
      },
    },
    data: { isHeadCoach: false },
  });
}
