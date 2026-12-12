import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import type { FormatInput } from "../lib/format.rules.ts";
import formatAdminService from "./format.admin.service.ts";
import { notifyAdminEvent } from "../../../notifications/lib/notification.dispatcher.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const format = await formatAdminService.getFormat(
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueFormat.found,
      format,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as FormatInput;
    const editionId = Number(req.params.editionId);
    const format = await formatAdminService.updateFormat(editionId, input);
    await notifyAdminEvent("league_format.updated", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, format: input.format },
      params: { editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueFormat.updated,
      format,
    );
  } catch (error) {
    next(error);
  }
}

export default { get, update };
