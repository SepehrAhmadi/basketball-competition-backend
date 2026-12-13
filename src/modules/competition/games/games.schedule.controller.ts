import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import gamesScheduleService from "./games.schedule.service.ts";
import type { ScheduleQuery } from "./games.schedule.validation.ts";

async function getSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as ScheduleQuery;
    const data = await gamesScheduleService.getPublicSchedule(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.schedule,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { getSchedule };
