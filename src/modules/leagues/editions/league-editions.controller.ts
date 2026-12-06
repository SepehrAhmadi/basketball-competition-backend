import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import leagueEditionsService, {
  type MyLeagueEditionsQuery,
  type PublicLeagueEditionListQuery,
} from "./services/league-editions.service.ts";
import leagueTeamsService, {
  type EligibleTeamsQuery,
  type LeagueTeamsQuery,
} from "./services/league-teams.service.ts";
import leagueRosterService, {
  type MembersQuery,
} from "./services/league-roster.service.ts";
import type { CandidatesQuery } from "./lib/league-edition.candidates.ts";

async function listPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as PublicLeagueEditionListQuery;
    const result = await leagueEditionsService.listPublicLeagueEditions(query, req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const leagueEdition = await leagueEditionsService.getPublicLeagueEdition(
      Number(req.params.editionId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.found,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MyLeagueEditionsQuery;
    const result = await leagueEditionsService.listMyLeagueEditions(
      req.userId!,
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.myList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listMyTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueEditionsService.listMyTeams(
      Number(req.params.editionId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.myList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueEditionsService.getLeagueTeamDetail(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.found,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as LeagueTeamsQuery;
    const result = await leagueTeamsService.listLeagueTeams(
      Number(req.params.editionId),
      query,
      req.actor!,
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

async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MembersQuery;
    const result = await leagueRosterService.listMembers(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      req.actor!,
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

async function listEligible(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as EligibleTeamsQuery;
    const result = await leagueTeamsService.listEligibleTeams(
      Number(req.params.editionId),
      query,
      req.actor!,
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
    const result = await leagueTeamsService.registerTeam(
      Number(req.params.editionId),
      input.teamId,
      req.actor!,
    );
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
    await leagueTeamsService.unregisterTeam(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.removed,
    );
  } catch (error) {
    next(error);
  }
}

async function listCandidates(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as CandidatesQuery;
    const result = await leagueRosterService.listCandidates(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      req.actor!,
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
    const result = await leagueRosterService.addMembers(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      input.teamSeasonMemberIds,
      req.actor!,
    );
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
    await leagueRosterService.removeMember(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      Number(req.params.memberId),
      req.actor!,
    );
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
  listPublic,
  getPublic,
  listMine,
  listMyTeams,
  getTeam,
  listTeams,
  listMembers,
  listEligible,
  register,
  unregister,
  listCandidates,
  addMembers,
  removeMember,
};
