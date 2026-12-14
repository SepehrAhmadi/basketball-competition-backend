import type { Request, Response, NextFunction } from "express";
import playerPositionsService from "./player-positions.service.ts";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";

function getAllPositions(req: Request, res: Response, next: NextFunction) {
  try {
    const positions = playerPositionsService.getAllPositions();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.playerPositions.fetched,
      { positions },
    );
  } catch (err) {
    next(err);
  }
}

export default { getAllPositions };
