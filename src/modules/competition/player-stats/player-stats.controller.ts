import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import playerStatsService from "./player-stats.service.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playerStatsService.getPublicScoresheet(
      Number(req.params.editionId),
      Number(req.params.gameId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.found,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { get };
