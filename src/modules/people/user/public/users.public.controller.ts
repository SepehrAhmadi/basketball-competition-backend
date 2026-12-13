import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import usersPublicService from "./users.public.service.ts";
import type {
  PublicUserGameLogQuery,
  PublicUserScopeQuery,
} from "./users.public.validation.ts";

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await usersPublicService.getPublicUser(Number(req.params.id));
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.publicProfile,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getStats(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicUserScopeQuery;
    const data = await usersPublicService.getPublicUserStats(
      Number(req.params.id),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.stats,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getGameLog(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicUserGameLogQuery;
    const data = await usersPublicService.getPublicUserGameLog(
      Number(req.params.id),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.gameLog,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { getById, getStats, getGameLog };
