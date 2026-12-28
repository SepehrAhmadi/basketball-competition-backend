import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import type { FormatInput } from "../lib/format.rules.ts";
import formatOrganizerService from "./format.organizer.service.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const format = await formatOrganizerService.getFormat(
      req.organizerContext!.organizerId,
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const format = await formatOrganizerService.updateFormat(
      organizerId,
      editionId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "league_format.updated", {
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
