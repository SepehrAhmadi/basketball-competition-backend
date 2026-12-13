import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import teamsPublicService from "./teams.public.service.ts";
import type {
  PublicTeamGamesQuery,
  PublicTeamRosterQuery,
  PublicTeamScopeQuery,
} from "./teams.public.validation.ts";

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await teamsPublicService.getPublicTeam(Number(req.params.id));
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.team.found,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getStats(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicTeamScopeQuery;
    const data = await teamsPublicService.getPublicTeamStats(
      Number(req.params.id),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.team.stats,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getGames(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicTeamGamesQuery;
    const data = await teamsPublicService.getPublicTeamGames(
      Number(req.params.id),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.team.games,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getRoster(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicTeamRosterQuery;
    const data = await teamsPublicService.getPublicTeamRoster(
      Number(req.params.id),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.team.rosterList,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { getById, getStats, getGames, getRoster };
