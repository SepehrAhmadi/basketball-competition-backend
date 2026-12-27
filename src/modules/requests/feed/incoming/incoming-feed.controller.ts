import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import incomingFeedService, {
  type IncomingFeedQueryInput,
} from "./incoming-feed.service.ts";

async function listIncoming(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ??
      req.query) as unknown as IncomingFeedQueryInput;
    const result = await incomingFeedService.listIncomingFeed(
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.incomingList,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await incomingFeedService.getSummary(req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.summary,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  listIncoming,
  getSummary,
};
