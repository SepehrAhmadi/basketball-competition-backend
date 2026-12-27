import type { Actor } from "../../../authz/actor.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import {
  canEditByStatus,
  isEditionFull,
  isRosterWindowOpen,
} from "./lib/league-edition.rules.ts";
import type { LeagueTeamAccess } from "./lib/league-edition.types.ts";
import type { LeagueStatus } from "../../../prisma/generated/prisma/enums.ts";

export interface LeagueEditionCan {
  view: boolean;
  registerTeam: boolean;
}

export interface LeagueTeamCan {
  manageRoster: boolean;
  unregister: boolean;
}

export type LockReason = "OWN_ROW" | "MANAGER_ONLY" | null;

export interface RosterRowDecision {
  canToggle: boolean;
  lockReason: LockReason;
}

export interface LeagueEditionState {
  status: LeagueStatus;
  rosterDeadline: Date | null;
  maxTeams?: number | null;
  activeTeamsCount?: number;
}

export type Denial =
  | "NOT_AUTHORIZED"
  | "STATUS_CLOSED"
  | "WINDOW_CLOSED"
  | "CAPACITY_FULL"
  | "UNREGISTER_IN_ACTIVE"
  | "HAS_GAMES";

export type Evaluation =
  | { allowed: true }
  | { allowed: false; reason: Denial };

/** Maps a policy denial to the matching HTTP error. */
export function throwDenial(reason: Denial): never {
  switch (reason) {
    case "NOT_AUTHORIZED":
      throw new AppError(403, messages.error.leagueEdition.notAuthorized);
    case "STATUS_CLOSED":
      throw new AppError(409, messages.error.leagueEdition.registrationClosed);
    case "WINDOW_CLOSED":
      throw new AppError(409, messages.error.leagueEdition.rosterClosed);
    case "CAPACITY_FULL":
      throw new AppError(409, messages.error.leagueEdition.capacityFull);
    case "UNREGISTER_IN_ACTIVE":
      throw new AppError(409, messages.error.leagueEdition.cannotUnregisterInActive);
    case "HAS_GAMES":
      throw new AppError(409, messages.error.leagueEdition.teamHasGames);
  }
}

/**
 * Single source for "may this actor register a team in this league?".
 * Check order is identity (403) → status (409) → window (409) → capacity (409).
 */
export function evaluateRegister(
  actor: Actor,
  leagueEdition: LeagueEditionState,
  organizationId: number,
  now?: Date,
): Evaluation {
  if (!actor.isAdmin && !actor.managedOrgIds.has(organizationId))
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  if (!canEditByStatus(leagueEdition.status, actor.isAdmin))
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!actor.isAdmin && !isRosterWindowOpen(leagueEdition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  if (
    leagueEdition.maxTeams !== undefined &&
    leagueEdition.activeTeamsCount !== undefined &&
    isEditionFull(leagueEdition.activeTeamsCount, leagueEdition.maxTeams)
  ) {
    return { allowed: false, reason: "CAPACITY_FULL" };
  }
  return { allowed: true };
}

/**
 * Single source for "may this actor unregister a team?".
 * Order: identity (403) → ACTIVE league (409) → HAS_GAMES (409) → shared status/window rule.
 * Note: capacity does not block unregistering a team.
 */
export function evaluateUnregister(
  actor: Actor,
  leagueEdition: LeagueEditionState,
  organizationId: number,
  input: { hasGames: boolean },
  now?: Date,
): Evaluation {
  if (!actor.isAdmin && !actor.managedOrgIds.has(organizationId))
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  if (leagueEdition.status === "ACTIVE")
    return { allowed: false, reason: "UNREGISTER_IN_ACTIVE" };
  if (input.hasGames) return { allowed: false, reason: "HAS_GAMES" };
  if (!canEditByStatus(leagueEdition.status, actor.isAdmin))
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!actor.isAdmin && !isRosterWindowOpen(leagueEdition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  return { allowed: true };
}

/**
 * Single source for "may this roster role edit this league's roster?".
 * Check order is identity (403) → status (409) → window (409).
 */
export function evaluateRosterEdit(
  access: LeagueTeamAccess,
  leagueEdition: LeagueEditionState,
  now?: Date,
): Evaluation {
  if (access.rosterRole === null || access.rosterRole === "MEMBER")
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  const isAdmin = access.rosterRole === "ADMIN";
  if (!canEditByStatus(leagueEdition.status, isAdmin))
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!isAdmin && !isRosterWindowOpen(leagueEdition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  return { allowed: true };
}

/**
 * Single source for "may an admin invite or directly add a team right now?".
 * Unlike `evaluateRegister`, invites strictly require `REGISTRATION` status
 * and an open `rosterDeadline` window (since stale invites auto-expire).
 */
export function evaluateAdminInviteEdition(
  leagueEdition: LeagueEditionState,
  now?: Date,
): Evaluation {
  if (leagueEdition.status !== "REGISTRATION")
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!isRosterWindowOpen(leagueEdition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  if (
    leagueEdition.maxTeams !== undefined &&
    leagueEdition.activeTeamsCount !== undefined &&
    isEditionFull(leagueEdition.activeTeamsCount, leagueEdition.maxTeams)
  ) {
    return { allowed: false, reason: "CAPACITY_FULL" };
  }
  return { allowed: true };
}

export function evaluateEditionRegisterDecision(
  actor: Actor,
  leagueEdition: LeagueEditionState,
  now?: Date,
): Evaluation {
  if (actor.isAdmin) {
    return evaluateRegister(actor, leagueEdition, 0, now);
  }
  if (actor.userId !== null && actor.managedOrgIds.size > 0) {
    const [firstOrg] = actor.managedOrgIds;
    return evaluateRegister(actor, leagueEdition, firstOrg, now);
  }
  return { allowed: false, reason: "NOT_AUTHORIZED" };
}

export function leagueEditionPolicy(
  actor: Actor,
  leagueEdition: LeagueEditionState,
  now?: Date,
): LeagueEditionCan {
  const view = leagueEdition.status !== "INACTIVE" || actor.isAdmin;
  const registerTeam = evaluateEditionRegisterDecision(actor, leagueEdition, now).allowed;
  return { view, registerTeam };
}

export function leagueTeamPolicy(
  leagueEdition: LeagueEditionState,
  access: LeagueTeamAccess,
  now?: Date,
): LeagueTeamCan {
  const allowed = evaluateRosterEdit(access, leagueEdition, now).allowed;
  switch (access.rosterRole) {
    case "ADMIN":
      return {
        manageRoster: allowed,
        // Mirrors evaluateUnregister: admins may unregister unless ACTIVE.
        unregister: allowed && leagueEdition.status !== "ACTIVE",
      };
    case "MANAGER":
      return { manageRoster: allowed, unregister: allowed };
    case "HEAD_COACH":
      return { manageRoster: allowed, unregister: false };
    case "MEMBER":
      // View-only: may see the roster but never edit it.
      return { manageRoster: false, unregister: false };
    default:
      return { manageRoster: false, unregister: false };
  }
}

export function rosterRowPolicy(
  access: LeagueTeamAccess,
  leagueEdition: LeagueEditionState,
  target: { teamMemberId: number | null; isHeadCoach: boolean },
  now?: Date,
): RosterRowDecision {
  if (!leagueTeamPolicy(leagueEdition, access, now).manageRoster)
    return { canToggle: false, lockReason: null };

  if (access.rosterRole === "HEAD_COACH") {
    if (
      access.ownTeamMemberId !== null &&
      target.teamMemberId !== null &&
      access.ownTeamMemberId === target.teamMemberId
    )
      return { canToggle: false, lockReason: "OWN_ROW" };
    if (target.isHeadCoach)
      return { canToggle: false, lockReason: "MANAGER_ONLY" };
  }
  return { canToggle: true, lockReason: null };
}

/** Picks the 403 message matching why a head-coach row toggle was locked. */
export function lockReasonMessage(reason: LockReason): string {
  return reason === "OWN_ROW"
    ? messages.error.leagueRoster.ownRowLocked
    : messages.error.leagueRoster.headCoachRowManagerOnly;
}


