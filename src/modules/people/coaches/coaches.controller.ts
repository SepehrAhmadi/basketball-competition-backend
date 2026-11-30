import type { Request, Response, NextFunction } from "express";
import coachesService from "./coaches.service.ts";
import type { UpsertCoachInput } from "./coaches.validation.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";

async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const coach = await coachesService.getOwnProfile(req.userId as number);
    if (!coach)
      return apiResponse.sendResponse(
        res,
        200,
        messages.success.coach.profileEmpty,
        null,
      );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.coach.found,
      coach,
    );
  } catch (err) {
    next(err);
  }
}

async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as UpsertCoachInput;
    const coach = await coachesService.upsertOwnProfile(
      req.userId as number,
      input,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.coach.updated,
      coach,
    );
  } catch (err) {
    next(err);
  }
}

export default { getMe, updateMe };
