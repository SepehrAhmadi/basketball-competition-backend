import type { Request, Response, NextFunction } from "express";
import playersService from "./players.service.ts";
import type { UpsertPlayerInput } from "./players.validation.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";

async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const player = await playersService.getOwnProfile(req.userId as number);
    if (!player)
      return apiResponse.sendResponse(
        res,
        200,
        messages.success.player.profileEmpty,
        null,
      );
    return apiResponse.sendResponse(res, 200, messages.success.player.found, player);
  } catch (err) {
    next(err);
  }
}

async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as UpsertPlayerInput;
    const player = await playersService.upsertOwnProfile(req.userId as number, input);
    return apiResponse.sendResponse(res, 200, messages.success.player.updated, player);
  } catch (err) {
    next(err);
  }
}

export default { getMe, updateMe };
