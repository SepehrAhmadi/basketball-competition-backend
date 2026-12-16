import type { Actor } from "../../../authz/actor.ts";
import { canManageRosterRole, rosterPolicy } from "../../teams/teams.policy.ts";
import { isSeasonEditable } from "../../seasons/lib/season.rules.ts";
import { isRequestExpired } from "./lib/membership-request.rules.ts";

export type InviteDenialReason =
  | "NOT_AUTHORIZED"
  | "COACH_ONLY_PLAYER"
  | "HEAD_COACH_FORBIDDEN";

export type InviteEvaluation =
  | { allowed: true }
  | { allowed: false; reason: InviteDenialReason };

export function evaluateCreateInvite(
  actor: Actor,
  params: {
    organizationId: number;
    teamId: number;
    seasonId: number;
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
    seasonEditable: boolean;
  },
): InviteEvaluation {
  const can = rosterPolicy(actor, {
    organizationId: params.organizationId,
    teamId: params.teamId,
    seasonId: params.seasonId,
    seasonEditable: params.seasonEditable,
  });

  if (!canManageRosterRole(can, params.role)) {
    if (params.role === "COACH" && can.managePlayers) {
      return { allowed: false, reason: "COACH_ONLY_PLAYER" };
    }
    return { allowed: false, reason: "NOT_AUTHORIZED" };
  }

  if (params.isHeadCoach && !can.assignHeadCoach) {
    return { allowed: false, reason: "HEAD_COACH_FORBIDDEN" };
  }

  return { allowed: true };
}

export function canCreateInvite(
  actor: Actor,
  params: {
    organizationId: number;
    teamId: number;
    seasonId: number;
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
    seasonEditable: boolean;
  },
): boolean {
  return evaluateCreateInvite(actor, params).allowed;
}

export function canCancelRequest(
  actor: Actor,
  req: {
    status: string;
    expiresAt: Date | null;
    organizationId: number;
    teamId: number;
    seasonId: number;
    requestedByUserId: number;
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
  },
  season: { isActive: boolean; endDate: Date },
  now: Date = new Date(),
): boolean {
  if (actor.userId === null && !actor.isAdmin) return false;
  if (req.status !== "PENDING") return false;
  if (isRequestExpired(req, season, now)) return false;

  if (actor.isAdmin || actor.managedOrgIds.has(req.organizationId)) {
    return true;
  }

  if (req.requestedByUserId === actor.userId) {
    return true;
  }

  const can = rosterPolicy(actor, {
    organizationId: req.organizationId,
    teamId: req.teamId,
    seasonId: req.seasonId,
  });

  if (req.role === "COACH") {
    return req.isHeadCoach ? can.assignHeadCoach : can.manageCoaches;
  }
  return can.managePlayers;
}

export function canRespondRequest(
  actor: Actor,
  req: {
    status: string;
    expiresAt: Date | null;
    targetUserId: number;
  },
  season: { isActive: boolean; endDate: Date },
  now: Date = new Date(),
): { accept: boolean; reject: boolean } {
  if (actor.userId === null || req.targetUserId !== actor.userId) {
    return { accept: false, reject: false };
  }
  if (req.status !== "PENDING" || isRequestExpired(req, season, now)) {
    return { accept: false, reject: false };
  }
  return {
    accept: isSeasonEditable(season, now),
    reject: true,
  };
}

export type TeamRequestsVisibility =
  | { allowed: true; forcedRole?: "PLAYER" }
  | { allowed: false };

export function resolveTeamRequestsVisibility(
  actor: Actor,
  params: {
    organizationId: number;
    teamId: number;
    seasonId: number;
    role?: "COACH" | "PLAYER";
  },
): TeamRequestsVisibility {
  if (actor.isAdmin || actor.managedOrgIds.has(params.organizationId)) {
    return { allowed: true };
  }

  // Omit seasonEditable so coaches can still view historical season requests.
  const can = rosterPolicy(actor, {
    organizationId: params.organizationId,
    teamId: params.teamId,
    seasonId: params.seasonId,
  });

  if (params.role === "COACH") {
    return can.manageCoaches ? { allowed: true } : { allowed: false };
  }
  if (params.role === "PLAYER") {
    return can.managePlayers ? { allowed: true } : { allowed: false };
  }

  if (can.manageCoaches) {
    return { allowed: true };
  }
  if (can.managePlayers) {
    return { allowed: true, forcedRole: "PLAYER" };
  }
  return { allowed: false };
}
