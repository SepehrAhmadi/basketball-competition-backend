import prisma from "../../../../config/db.config.ts";
import { createModuleLogger } from "../../../../logger/logger.ts";
import { tehranDayStart } from "../../../../utils/date.util.ts";

const lifecycleLogger = createModuleLogger("league-lifecycle");
import {
  evaluateActiveRequirements,
  isRosterWindowOpen,
  type ActiveRequirementReason,
} from "./league-edition.rules.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import { getLeagueEditionStakeholderUserIds } from "../../../notifications/lib/notification.recipients.ts";

export { evaluateActiveRequirements };
export type { ActiveRequirementReason };

/**
 * Lifecycle rule (single description for the whole module):
 * - REGISTRATION always has a today-or-future deadline; clearing the deadline
 *   moves REGISTRATION back to INACTIVE via updateLeague.
 * - Deadline today/future  → REGISTRATION (window open).
 * - Deadline past          → ACTIVE (window closed), if ACTIVE requirements
 *   hold (≥2 teams, each with ≥1 player). Otherwise stays REGISTRATION.
 * Promotion is owned by the background job (advanceExpiredRegistrations);
 * reads never write. Manual status changes by an admin always remain
 * possible (override), subject to target-status requirements.
 */
/** Single source for "can this edition become ACTIVE?". */
export async function checkActiveRequirements(
  leagueEditionId: number,
): Promise<{ ok: true } | { ok: false; reason: ActiveRequirementReason }> {
  const teams = await prisma.leagueTeam.findMany({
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
              teamSeasonMember: { role: "PLAYER" },
            },
          },
        },
      },
    },
  });
  return evaluateActiveRequirements(teams.map((t) => t._count.members));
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
 * Promotes every REGISTRATION league whose deadline passed and whose ACTIVE
 * requirements hold. Batched: one query for expired leagues, one query for
 * all of their teams' player counts, one conditional write. The conditional
 * write (`status: "REGISTRATION"`) makes concurrent runs idempotent.
 */
export async function advanceExpiredRegistrations(
  now = new Date(),
): Promise<number> {
  // A deadline stored at UTC noon compares exactly like the JS
  // `isRosterWindowOpen` day comparison.
  const expiredBefore = tehranDayStart(now);

  const expired = await prisma.leagueEdition.findMany({
    where: {
      status: "REGISTRATION",
      rosterDeadline: { lt: expiredBefore },
    },
    select: { id: true },
  });
  if (expired.length === 0) return 0;
  const expiredIds = expired.map((l) => l.id);

  const teams = await prisma.leagueTeam.findMany({
    where: {
      leagueEditionId: { in: expiredIds },
      status: "ACTIVE",
      team: { status: { not: "DELETED" } },
    },
    select: {
      leagueEditionId: true,
      _count: {
        select: {
          members: {
            where: {
              status: "ACTIVE",
              teamSeasonMember: { role: "PLAYER" },
            },
          },
        },
      },
    },
  });
  const countsByEdition = new Map<number, number[]>();
  for (const t of teams) {
    const list = countsByEdition.get(t.leagueEditionId);
    if (list) list.push(t._count.members);
    else countsByEdition.set(t.leagueEditionId, [t._count.members]);
  }

  const promotable = expiredIds.filter((id) =>
    evaluateActiveRequirements(countsByEdition.get(id) ?? []).ok,
  );
  if (promotable.length === 0) return 0;

  const result = await prisma.leagueEdition.updateMany({
    where: { id: { in: promotable }, status: "REGISTRATION" },
    data: { status: "ACTIVE" },
  });

  if (result.count > 0) {
    for (const editionId of promotable) {
      await notifyAdminEvent("league_edition.auto_activated", {
        actorUserId: null,
        entityId: editionId,
        metadata: { editionId, status: "ACTIVE", automated: true },
        params: { editionId },
      });
      const { userIds, leagueName } =
        await getLeagueEditionStakeholderUserIds(editionId);
      await notifyUserEvent("league_edition.status_updated", {
        recipientUserIds: userIds,
        actorUserId: null,
        entityId: editionId,
        metadata: { editionId, status: "ACTIVE", automated: true },
        params: { leagueName, status: "ACTIVE" },
      });
    }
  }

  // Hook: invalidate league caches here once caching is introduced.
  return result.count;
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
    select: { id: true, status: true, rosterDeadline: true },
  });
  if (
    !leagueEdition ||
    leagueEdition.status !== "REGISTRATION" ||
    !leagueEdition.rosterDeadline ||
    isRosterWindowOpen(leagueEdition.rosterDeadline, now)
  )
    return;
  if (!(await checkActiveRequirements(leagueEdition.id)).ok) return;
  await prisma.leagueEdition.updateMany({
    where: { id: leagueEdition.id, status: "REGISTRATION" },
    data: { status: "ACTIVE" },
  });
  // Hook: invalidate league caches here once caching is introduced.
}

let lifecycleJobRunning = false;

/**
 * Owns REGISTRATION → ACTIVE promotion. Runs once at startup, then on the
 * interval. Guarded against overlapping runs; errors are logged.
 * Kept as one function so it can later move to node-cron or an external
 * scheduler without touching callers.
 */
export function startLeagueEditionLifecycleJob(intervalMs: number): void {
  const tick = () => {
    if (lifecycleJobRunning) return;
    lifecycleJobRunning = true;
    advanceExpiredRegistrations()
      .catch((err) => {
        lifecycleLogger.error(
          { err },
          "League edition lifecycle job tick failed",
        );
      })
      .finally(() => {
        lifecycleJobRunning = false;
      });
  };
  tick();
  setInterval(tick, intervalMs).unref?.();
}
