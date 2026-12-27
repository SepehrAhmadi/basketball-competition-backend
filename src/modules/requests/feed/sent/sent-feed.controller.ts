import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import sentFeedService, { type SentFeedQueryInput } from "./sent-feed.service.ts";

async function listSent(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as SentFeedQueryInput;
    const result = await sentFeedService.listSentFeed(query, req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.sentList,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  listSent,
};
