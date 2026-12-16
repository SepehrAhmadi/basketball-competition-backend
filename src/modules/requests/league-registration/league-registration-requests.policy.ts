import type { Actor } from "../../../authz/actor.ts";
import {
  evaluateRegister,
  type Evaluation,
  type LeagueEditionState,
} from "../../leagues/editions/league-editions.policy.ts";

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
  req: { status: string; organizationId: number },
): boolean {
  if (actor.userId === null && !actor.isAdmin) return false;
  if (req.status !== "PENDING") return false;
  return actor.isAdmin || actor.managedOrgIds.has(req.organizationId);
}
