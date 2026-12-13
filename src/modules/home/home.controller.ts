import type { Request, Response, NextFunction } from "express";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import homeService from "./home.service.ts";

async function getHome(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await homeService.getHomeFeed(req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.home.fetched,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { getHome };
