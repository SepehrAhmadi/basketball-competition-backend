import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import type {
  BracketSlot,
  BracketStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { BestOfValue } from "../lib/brackets.rules.ts";
import bracketsOrganizerService from "./brackets.organizer.service.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await bracketsOrganizerService.getBracket(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.found,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function preview(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await bracketsOrganizerService.previewBracket(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.preview,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      defaultBestOf?: BestOfValue;
      roundBestOf?: Record<string, BestOfValue>;
      seeds?: number[];
    };
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const data = await bracketsOrganizerService.createBracket(
      organizerId,
      editionId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "bracket.created", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId },
      params: { editionId },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.bracket.created,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updateRound(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as { bestOf: BestOfValue };
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const roundNumber = Number(req.params.roundNumber);
    const data = await bracketsOrganizerService.updateRoundBestOf(
      organizerId,
      editionId,
      roundNumber,
      input.bestOf,
    );
    await notifyOrganizerEvent(organizerId, "bracket.round_updated", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, roundNumber, bestOf: input.bestOf },
      params: { editionId, roundNumber, bestOf: input.bestOf },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.roundUpdated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function swap(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      first: { seriesId: number; slot: BracketSlot };
      second: { seriesId: number; slot: BracketSlot };
    };
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const data = await bracketsOrganizerService.swapSlots(
      organizerId,
      editionId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "bracket.slots_swapped", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId },
      params: { editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.swapped,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as { status: BracketStatus };
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const data = await bracketsOrganizerService.updateBracketStatus(
      organizerId,
      editionId,
      input.status,
    );
    await notifyOrganizerEvent(organizerId, "bracket.status_updated", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, status: input.status },
      params: { editionId, status: input.status },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.statusUpdated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const data = await bracketsOrganizerService.deleteBracket(
      organizerId,
      editionId,
    );
    await notifyOrganizerEvent(organizerId, "bracket.deleted", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId },
      params: { editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.bracket.deleted,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  get,
  preview,
  create,
  updateRound,
  swap,
  updateStatus,
  remove,
};
