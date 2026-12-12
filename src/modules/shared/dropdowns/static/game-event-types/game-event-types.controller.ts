import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import gameEventTypesService from "./game-event-types.service.ts";

async function getAll(req: Request, res: Response, next: NextFunction) {
  try {
    const eventTypes = gameEventTypesService.getAllEventTypes();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.gameEventTypes.fetched,
      { eventTypes },
    );
  } catch (error) {
    next(error);
  }
}

export default { getAll };
