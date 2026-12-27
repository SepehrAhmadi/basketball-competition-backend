import type { Actor } from "../../../authz/actor.ts";
import {
  evaluateRegister,
  type Evaluation,
  type LeagueEditionState,
} from "../../leagues/editions/league-editions.policy.ts";
import type { LeagueRegistrationDirectionValue } from "./lib/league-registration-request.rules.ts";

export function evaluateCreateRegistrationRequest(
  actor: Actor,
  leagueEdition: LeagueEditionState,
  organizationId: number,
  now?: Date,
): Evaluation {
  return evaluateRegister(actor, leagueEdition, organizationId, now);
}

export function canCancelLeagueRegistrationRequest(
  actor: Actor,
  req: {
    status: string;
    direction: LeagueRegistrationDirectionValue;
    organizationId: number;
  },
): boolean {
  if (actor.userId === null && !actor.isAdmin) return false;
  if (req.status !== "PENDING") return false;
  if (req.direction === "ORGANIZER_INVITE") {
    return actor.isAdmin;
  }
  return actor.isAdmin || actor.managedOrgIds.has(req.organizationId);
}

export function canAcceptLeagueInvite(
  actor: Actor,
  req: {
    status: string;
    direction: LeagueRegistrationDirectionValue;
    organizationId: number;
  },
): boolean {
  if (actor.userId === null || actor.isAdmin) return false;
  if (req.status !== "PENDING" || req.direction !== "ORGANIZER_INVITE") {
    return false;
  }
  return actor.managedOrgIds.has(req.organizationId);
}

export function canRejectLeagueInvite(
  actor: Actor,
  req: {
    status: string;
    direction: LeagueRegistrationDirectionValue;
    organizationId: number;
  },
): boolean {
  return canAcceptLeagueInvite(actor, req);
}
