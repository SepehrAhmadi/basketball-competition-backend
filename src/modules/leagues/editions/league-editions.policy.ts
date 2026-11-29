import type { Actor } from "../../../authz/actor.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import {
  canEditByStatus,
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
}

export type Denial =
  | "NOT_AUTHORIZED"
  | "STATUS_CLOSED"
  | "WINDOW_CLOSED"
  | "UNREGISTER_IN_ACTIVE";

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
    case "UNREGISTER_IN_ACTIVE":
      throw new AppError(409, messages.error.leagueEdition.cannotUnregisterInActive);
  }
}

/**
 * Single source for "may this actor register a team in this league?".
 * Check order is identity (403) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ status (409) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ window (409).
 */
export function evaluateRegister(
  actor: Actor,
  edition: LeagueEditionState,
  organizationId: number,
  now?: Date,
): Evaluation {
  if (!actor.isAdmin && !actor.managedOrgIds.has(organizationId))
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  if (!canEditByStatus(edition.status, actor.isAdmin))
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!actor.isAdmin && !isRosterWindowOpen(edition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  return { allowed: true };
}

/**
 * Single source for "may this actor unregister a team?".
 * Order: identity (403) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ ACTIVE league (409) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ shared status/window rule.
 * Head coaches are rejected at the identity step.
 */
export function evaluateUnregister(
  actor: Actor,
  edition: LeagueEditionState,
  organizationId: number,
  now?: Date,
): Evaluation {
  if (!actor.isAdmin && !actor.managedOrgIds.has(organizationId))
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  if (edition.status === "ACTIVE")
    return { allowed: false, reason: "UNREGISTER_IN_ACTIVE" };
  return evaluateRegister(actor, edition, organizationId, now);
}

/**
 * Single source for "may this roster role edit this league's roster?".
 * Check order is identity (403) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ status (409) ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ window (409).
 */
export function evaluateRosterEdit(
  access: LeagueTeamAccess,
  edition: LeagueEditionState,
  now?: Date,
): Evaluation {
  if (access.rosterRole === null || access.rosterRole === "MEMBER")
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  const isAdmin = access.rosterRole === "ADMIN";
  if (!canEditByStatus(edition.status, isAdmin))
    return { allowed: false, reason: "STATUS_CLOSED" };
  if (!isAdmin && !isRosterWindowOpen(edition.rosterDeadline, now))
    return { allowed: false, reason: "WINDOW_CLOSED" };
  return { allowed: true };
}

export function leagueEditionPolicy(
  actor: Actor,
  edition: LeagueEditionState,
  now?: Date,
): LeagueEditionCan {
  const view = edition.status !== "INACTIVE" || actor.isAdmin;
  // Generic list flag (no org context): any managed org gives the same
  // status/window answer, so evaluating with the first one is equivalent.
  let registerTeam = false;
  if (actor.isAdmin) {
    registerTeam = evaluateRegister(actor, edition, 0, now).allowed;
  } else if (actor.userId !== null && actor.managedOrgIds.size > 0) {
    const [firstOrg] = actor.managedOrgIds;
    registerTeam = evaluateRegister(actor, edition, firstOrg, now).allowed;
  }
  return { view, registerTeam };
}

export function leagueTeamPolicy(
  edition: LeagueEditionState,
  access: LeagueTeamAccess,
  now?: Date,
): LeagueTeamCan {
  const allowed = evaluateRosterEdit(access, edition, now).allowed;
  switch (access.rosterRole) {
    case "ADMIN":
      return {
        manageRoster: allowed,
        // Mirrors evaluateUnregister: admins may unregister unless ACTIVE.
        unregister: allowed && edition.status !== "ACTIVE",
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
  edition: LeagueEditionState,
  target: { teamSeasonMemberId: number; isHeadCoach: boolean },
  now?: Date,
): RosterRowDecision {
  if (!leagueTeamPolicy(edition, access, now).manageRoster)
    return { canToggle: false, lockReason: null };

  if (access.rosterRole === "HEAD_COACH") {
    if (
      access.ownTeamSeasonMemberId !== null &&
      access.ownTeamSeasonMemberId === target.teamSeasonMemberId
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


