import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import bracketsService from "./brackets.service.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await bracketsService.getPublicBracket(
      Number(req.params.editionId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.publicFound,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { get };
