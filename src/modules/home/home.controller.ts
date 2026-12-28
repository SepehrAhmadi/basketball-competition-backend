import type { Request, Response, NextFunction } from "express";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import homeService from "./home.service.ts";
import type { HomeQuery } from "./home.validation.ts";

async function getHome(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? {}) as HomeQuery;
    const data = await homeService.getHomeFeed(req.actor!, query);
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
