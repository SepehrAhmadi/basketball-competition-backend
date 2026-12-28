import prisma from "../../../../config/db.config.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";
import {
  effectiveMinPlayersPerTeam,
  evaluateActiveRequirements,
  isRosterWindowOpen,
  type ActiveRequirementReason,
} from "./league-edition.rules.ts";
import {
  notifyAdminEvent,
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import {
  getLeagueEditionStakeholderUserIds,
  getTeamManagerAndHeadCoachUserIds,
} from "../../../notifications/lib/notification.recipients.ts";
import { expireStaleLeagueRegistrationRequests } from "../../../requests/league-registration/lib/league-registration-request.lifecycle.ts";

export { evaluateActiveRequirements };
export type { ActiveRequirementReason };

const HOUR_MS = 60 * 60 * 1000;

export function rosterDeadlineEndUtc(rosterDeadline: Date): Date {
  const isoDate = rosterDeadline.toISOString().slice(0, 10);
  return new Date(`${isoDate}T23:59:59.999+03:30`);
}

export type ReminderWindow = "NONE" | "48H" | "24H";

export function classifyReminderWindow(
  rosterDeadline: Date | null,
  now: Date = new Date(),
): ReminderWindow {
  if (!rosterDeadline) return "NONE";
  const remainingMs = rosterDeadlineEndUtc(rosterDeadline).getTime() - now.getTime();
  if (remainingMs <= 0) return "NONE";
  if (remainingMs <= 24 * HOUR_MS) return "24H";
  if (remainingMs <= 48 * HOUR_MS) return "48H";
  return "NONE";
}

/** Single source for "can this edition become ACTIVE?". */
export async function checkActiveRequirements(
  leagueEditionId: number,
): Promise<{ ok: true } | { ok: false; reason: ActiveRequirementReason }> {
  const [edition, teams] = await Promise.all([
    prisma.leagueEdition.findUnique({
      where: { id: leagueEditionId },
      select: { minPlayersPerTeam: true },
    }),
    prisma.leagueTeam.findMany({
      where: {
        leagueEditionId,
        status: "ACTIVE",
        team: { status: { not: "DELETED" } },
      },
      select: {
        id: true,
        _count: {
          select: {
            members: {
              where: {
                status: "ACTIVE",
                role: "PLAYER",
              },
            },
          },
        },
      },
    }),
  ]);
  const res = evaluateActiveRequirements(
    teams.map((t) => t._count.members),
    edition?.minPlayersPerTeam,
  );
  return res.ok ? { ok: true } : { ok: false, reason: res.reason };
}

/** Initial status for a newly created / edited league. */
export function initialStatusForDeadline(
  rosterDeadline: Date | null,
  now = new Date(),
): "INACTIVE" | "REGISTRATION" {
  if (!rosterDeadline) return "INACTIVE";
  return isRosterWindowOpen(rosterDeadline, now) ? "REGISTRATION" : "INACTIVE";
}

/**
 * Sends idempotent 48h and 24h pre-deadline reminders to org managers and head coaches
 * of ACTIVE league teams whose player count is below the edition's effective minimum.
 */
export async function processPreDeadlineRosterReminders(
  now = new Date(),
): Promise<number> {
  const todayStart = tehranDayStart(now);
  const candidates = await prisma.leagueEdition.findMany({
    where: {
      status: "REGISTRATION",
      rosterDeadline: { gte: todayStart },
      organizer: { status: "ACTIVE" },
    },
    select: {
      id: true,
      organizerId: true,
      rosterDeadline: true,
      minPlayersPerTeam: true,
      series: { select: { id: true, name: true } },
      ageCategoryCutoff: { select: { seasonId: true } },
    },
  });

  const windowed = candidates
    .map((ed) => ({
      edition: ed,
      window: classifyReminderWindow(ed.rosterDeadline, now),
    }))
    .filter((x) => x.window !== "NONE");

  if (windowed.length === 0) return 0;

  const editionIds = windowed.map((x) => x.edition.id);
  const teams = await prisma.leagueTeam.findMany({
    where: {
      leagueEditionId: { in: editionIds },
      status: "ACTIVE",
      team: { status: { not: "DELETED" } },
    },
    select: {
      id: true,
      leagueEditionId: true,
      teamId: true,
      reminder48hSentAt: true,
      reminder24hSentAt: true,
      team: { select: { name: true, organizationId: true } },
      _count: {
        select: {
          members: {
            where: {
              status: "ACTIVE",
              role: "PLAYER",
            },
          },
        },
      },
    },
  });

  const byEdition = new Map<number, typeof teams>();
  for (const t of teams) {
    const list = byEdition.get(t.leagueEditionId) ?? [];
    list.push(t);
    byEdition.set(t.leagueEditionId, list);
  }

  let sentCount = 0;

  for (const { edition, window } of windowed) {
    const minPlayers = effectiveMinPlayersPerTeam(edition.minPlayersPerTeam);
    const editionTeams = byEdition.get(edition.id) ?? [];

    for (const lt of editionTeams) {
      const currentPlayers = lt._count.members;
      if (currentPlayers >= minPlayers) continue;

      if (window === "48H" && lt.reminder48hSentAt === null) {
        const claimed = await prisma.leagueTeam.updateMany({
          where: { id: lt.id, reminder48hSentAt: null },
          data: { reminder48hSentAt: now },
        });
        if (claimed.count > 0) {
          const recipientUserIds = await getTeamManagerAndHeadCoachUserIds(
            lt.teamId,
            lt.team.organizationId,
          );
          await notifyUserEvent("league_roster.deadline_reminder_48h", {
            recipientUserIds,
            actorUserId: null,
            entityId: edition.id,
            metadata: {
              organizerId: edition.organizerId,
              editionId: edition.id,
              seriesId: edition.series.id,
              leagueTeamId: lt.id,
              teamId: lt.teamId,
            },
            params: {
              teamName: lt.team.name,
              leagueName: edition.series.name,
              currentPlayers,
              minPlayers,
            },
          });
          sentCount += 1;
        }
      } else if (window === "24H" && lt.reminder24hSentAt === null) {
        const claimed = await prisma.leagueTeam.updateMany({
          where: { id: lt.id, reminder24hSentAt: null },
          data: { reminder24hSentAt: now },
        });
        if (claimed.count > 0) {
          const recipientUserIds = await getTeamManagerAndHeadCoachUserIds(
            lt.teamId,
            lt.team.organizationId,
          );
          await notifyUserEvent("league_roster.deadline_reminder_24h", {
            recipientUserIds,
            actorUserId: null,
            entityId: edition.id,
            metadata: {
              organizerId: edition.organizerId,
              editionId: edition.id,
              seriesId: edition.series.id,
              leagueTeamId: lt.id,
              teamId: lt.teamId,
            },
            params: {
              teamName: lt.team.name,
              leagueName: edition.series.name,
              currentPlayers,
              minPlayers,
            },
          });
          sentCount += 1;
        }
      }
    }
  }

  return sentCount;
}

/**
 * Promotes every REGISTRATION league whose deadline passed and whose ACTIVE
 * requirements hold. For expired editions whose teams have incomplete rosters,
 * does NOT auto-delete teams — instead sends one-time alerts to admins and
 * incomplete teams' managers/head coaches.
 */
export async function advanceExpiredRegistrations(
  now = new Date(),
): Promise<number> {
  const expiredBefore = tehranDayStart(now);

  const expired = await prisma.leagueEdition.findMany({
    where: {
      status: "REGISTRATION",
      rosterDeadline: { lt: expiredBefore },
      organizer: { status: "ACTIVE" },
    },
    select: {
      id: true,
      organizerId: true,
      minPlayersPerTeam: true,
      deadlineBlockedNotifiedAt: true,
      series: { select: { id: true, name: true } },
      ageCategoryCutoff: { select: { seasonId: true } },
    },
  });
  if (expired.length === 0) return 0;
  const expiredIds = expired.map((l) => l.id);
  const editionById = new Map(expired.map((e) => [e.id, e]));

  const teams = await prisma.leagueTeam.findMany({
    where: {
      leagueEditionId: { in: expiredIds },
      status: "ACTIVE",
      team: { status: { not: "DELETED" } },
    },
    select: {
      id: true,
      leagueEditionId: true,
      teamId: true,
      deadlineIncompleteNotifiedAt: true,
      team: { select: { name: true, organizationId: true } },
      _count: {
        select: {
          members: {
            where: {
              status: "ACTIVE",
              role: "PLAYER",
            },
          },
        },
      },
    },
  });

  const teamsByEdition = new Map<number, typeof teams>();
  for (const t of teams) {
    const list = teamsByEdition.get(t.leagueEditionId) ?? [];
    list.push(t);
    teamsByEdition.set(t.leagueEditionId, list);
  }

  const promotable: number[] = [];
  const blocked: typeof expired = [];

  for (const edition of expired) {
    const editionTeams = teamsByEdition.get(edition.id) ?? [];
    const req = evaluateActiveRequirements(
      editionTeams.map((t) => t._count.members),
      edition.minPlayersPerTeam,
    );
    if (req.ok) {
      promotable.push(edition.id);
    } else {
      blocked.push(edition);
    }
  }

  // Handle blocked editions (one-time admin + incomplete-team notifications, NO auto-delete)
  for (const edition of blocked) {
    const minPlayers = effectiveMinPlayersPerTeam(edition.minPlayersPerTeam);
    const editionTeams = teamsByEdition.get(edition.id) ?? [];
    const incompleteTeams = editionTeams.filter(
      (t) => t._count.members < minPlayers,
    );

    if (edition.deadlineBlockedNotifiedAt === null) {
      const claimed = await prisma.leagueEdition.updateMany({
        where: { id: edition.id, deadlineBlockedNotifiedAt: null },
        data: { deadlineBlockedNotifiedAt: now },
      });
      if (claimed.count > 0) {
        await Promise.all([
          notifyAdminEvent("league_edition.activation_blocked", {
            actorUserId: null,
            entityId: edition.id,
            metadata: {
              editionId: edition.id,
              seriesId: edition.series.id,
              incompleteCount: incompleteTeams.length,
            },
            params: {
              leagueName: edition.series.name,
              incompleteCount: incompleteTeams.length,
            },
          }),
          notifyOrganizerEvent(
            edition.organizerId,
            "league_edition.activation_blocked",
            {
              actorUserId: null,
              entityId: edition.id,
              metadata: {
                organizerId: edition.organizerId,
                editionId: edition.id,
                seriesId: edition.series.id,
                incompleteCount: incompleteTeams.length,
              },
              params: {
                leagueName: edition.series.name,
                incompleteCount: incompleteTeams.length,
              },
            },
          ),
        ]);
      }
    }

    for (const lt of incompleteTeams) {
      if (lt.deadlineIncompleteNotifiedAt !== null) continue;
      const claimedTeam = await prisma.leagueTeam.updateMany({
        where: { id: lt.id, deadlineIncompleteNotifiedAt: null },
        data: { deadlineIncompleteNotifiedAt: now },
      });
      if (claimedTeam.count > 0) {
        const recipientUserIds = await getTeamManagerAndHeadCoachUserIds(
          lt.teamId,
          lt.team.organizationId,
        );
        await notifyUserEvent("league_roster.deadline_incomplete", {
          recipientUserIds,
          actorUserId: null,
          entityId: edition.id,
          metadata: {
            editionId: edition.id,
            seriesId: edition.series.id,
            leagueTeamId: lt.id,
            teamId: lt.teamId,
          },
          params: {
            teamName: lt.team.name,
            leagueName: edition.series.name,
            currentPlayers: lt._count.members,
            minPlayers,
          },
        });
      }
    }
  }

  if (promotable.length === 0) return 0;

  let promotedCount = 0;
  for (const editionId of promotable) {
    const claimed = await prisma.leagueEdition.updateMany({
      where: { id: editionId, status: "REGISTRATION" },
      data: { status: "ACTIVE" },
    });
    if (claimed.count !== 1) continue;
    promotedCount += 1;

    await expireStaleLeagueRegistrationRequests(now, {
      leagueEditionId: editionId,
    });
    await notifyEditionAutoActivated(
      editionId,
      editionById.get(editionId)?.organizerId,
    );
  }

  return promotedCount;
}

async function notifyEditionAutoActivated(
  editionId: number,
  organizerId?: number,
): Promise<void> {
  await Promise.all([
    notifyAdminEvent("league_edition.auto_activated", {
      actorUserId: null,
      entityId: editionId,
      metadata: { editionId, status: "ACTIVE", automated: true },
      params: { editionId },
    }),
    ...(organizerId !== undefined
      ? [
          notifyOrganizerEvent(
            organizerId,
            "league_edition.auto_activated",
            {
              actorUserId: null,
              entityId: editionId,
              metadata: {
                organizerId,
                editionId,
                status: "ACTIVE",
                automated: true,
              },
              params: { editionId },
            },
          ),
        ]
      : []),
  ]);
  const { userIds, leagueName } =
    await getLeagueEditionStakeholderUserIds(editionId);
  await notifyUserEvent("league_edition.status_updated", {
    recipientUserIds: userIds,
    actorUserId: null,
    entityId: editionId,
    metadata: {
      editionId,
      ...(organizerId !== undefined ? { organizerId } : {}),
      status: "ACTIVE",
      automated: true,
    },
    params: { leagueName, status: "ACTIVE" },
  });
}

/**
 * Post-write promotion for a single edition (e.g. after the deadline moves
 * to the past in updateLeagueEdition). Reads never call this.
 */
export async function advanceLeagueEditionIfExpired(
  leagueEditionId: number,
  now = new Date(),
): Promise<void> {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: leagueEditionId },
    select: { id: true, organizerId: true, status: true, rosterDeadline: true },
  });
  if (
    !leagueEdition ||
    leagueEdition.status !== "REGISTRATION" ||
    !leagueEdition.rosterDeadline ||
    isRosterWindowOpen(leagueEdition.rosterDeadline, now)
  )
    return;
  if (!(await checkActiveRequirements(leagueEdition.id)).ok) return;
  const updated = await prisma.leagueEdition.updateMany({
    where: { id: leagueEdition.id, status: "REGISTRATION" },
    data: { status: "ACTIVE" },
  });
  if (updated.count > 0) {
    await expireStaleLeagueRegistrationRequests(now, {
      leagueEditionId: leagueEdition.id,
    });
    await notifyEditionAutoActivated(
      leagueEdition.id,
      leagueEdition.organizerId,
    );
  }
}
