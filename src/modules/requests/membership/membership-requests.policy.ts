import type { Actor } from "../../../authz/actor.ts";
import { canManageRosterRole, rosterPolicy } from "../../teams/teams.policy.ts";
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
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
  },
): InviteEvaluation {
  const can = rosterPolicy(actor, {
    organizationId: params.organizationId,
    teamId: params.teamId,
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
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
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
    requestedByUserId: number;
    role: "COACH" | "PLAYER";
    isHeadCoach: boolean;
  },
  now: Date = new Date(),
): boolean {
  if (actor.userId === null && !actor.isAdmin) return false;
  if (req.status !== "PENDING") return false;
  if (isRequestExpired(req, now)) return false;

  if (actor.isAdmin || actor.managedOrgIds.has(req.organizationId)) {
    return true;
  }

  if (req.requestedByUserId === actor.userId) {
    return true;
  }

  const can = rosterPolicy(actor, {
    organizationId: req.organizationId,
    teamId: req.teamId,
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
  now: Date = new Date(),
): { accept: boolean; reject: boolean } {
  if (actor.userId === null || req.targetUserId !== actor.userId) {
    return { accept: false, reject: false };
  }
  if (req.status !== "PENDING" || isRequestExpired(req, now)) {
    return { accept: false, reject: false };
  }
  return {
    accept: true,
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
    role?: "COACH" | "PLAYER";
  },
): TeamRequestsVisibility {
  if (actor.isAdmin || actor.managedOrgIds.has(params.organizationId)) {
    return { allowed: true };
  }

  const can = rosterPolicy(actor, {
    organizationId: params.organizationId,
    teamId: params.teamId,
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
