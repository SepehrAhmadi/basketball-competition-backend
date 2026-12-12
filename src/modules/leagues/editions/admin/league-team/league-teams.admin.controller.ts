import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import { adminActor } from "../../../../../authz/actor.ts";
import leagueTeamsAdminService from "./league-teams.admin.service.ts";
import leagueTeamsService, {
  type EligibleTeamsQuery,
  type LeagueTeamsQuery,
} from "../../services/league-teams.service.ts";
import leagueRosterService, {
  type MembersQuery,
} from "../../services/league-roster.service.ts";
import type { CandidatesQuery } from "../../lib/league-edition.candidates.ts";
import { notifyAdminEvent } from "../../../../notifications/lib/notification.dispatcher.ts";

function asAdmin(req: Request) {
  return adminActor(req.userId!);
}

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as LeagueTeamsQuery;
    const result = await leagueTeamsAdminService.listLeagueTeams(
      Number(req.params.editionId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listEligible(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as EligibleTeamsQuery;
    const result = await leagueTeamsService.listEligibleTeams(
      Number(req.params.editionId),
      query,
      asAdmin(req),
      { allowInactive: true },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.eligibleList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as { teamId: number };
    const editionId = Number(req.params.editionId);
    const result = await leagueTeamsAdminService.registerTeam(
      editionId,
      input.teamId,
      asAdmin(req),
    );
    await notifyAdminEvent("league_team.registered", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, teamId: input.teamId, leagueTeamId: result.id },
      params: { teamId: input.teamId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueTeam.registered,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function unregister(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    await leagueTeamsService.unregisterTeam(
      editionId,
      leagueTeamId,
      asAdmin(req),
      { allowInactive: true },
    );
    await notifyAdminEvent("league_team.unregistered", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, leagueTeamId },
      params: { leagueTeamId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.removed,
    );
  } catch (error) {
    next(error);
  }
}

async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MembersQuery;
    const result = await leagueTeamsAdminService.listMembers(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listCandidates(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as CandidatesQuery;
    const result = await leagueTeamsAdminService.listCandidates(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.candidates,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function addMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      teamSeasonMemberIds: number[];
    };
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const result = await leagueTeamsAdminService.addMembers(
      editionId,
      leagueTeamId,
      input.teamSeasonMemberIds,
      asAdmin(req),
    );
    await notifyAdminEvent("league_roster.members_added", {
      actorUserId: req.userId,
      entityId: leagueTeamId,
      metadata: { editionId, leagueTeamId, count: input.teamSeasonMemberIds.length },
      params: { count: input.teamSeasonMemberIds.length, leagueTeamId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueRoster.added,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const memberId = Number(req.params.memberId);
    await leagueRosterService.removeMember(
      editionId,
      leagueTeamId,
      memberId,
      asAdmin(req),
      { allowInactive: true },
    );
    await notifyAdminEvent("league_roster.member_removed", {
      actorUserId: req.userId,
      entityId: leagueTeamId,
      metadata: { editionId, leagueTeamId, memberId },
      params: { memberId, leagueTeamId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.removed,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  list,
  listEligible,
  register,
  unregister,
  listMembers,
  listCandidates,
  addMembers,
  removeMember,
};
