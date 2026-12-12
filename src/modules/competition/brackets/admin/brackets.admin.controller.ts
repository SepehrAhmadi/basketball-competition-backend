import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import type {
  BracketSlot,
  BracketStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { BestOfValue } from "../lib/brackets.rules.ts";
import bracketsAdminService from "./brackets.admin.service.ts";
import { notifyAdminEvent } from "../../../notifications/lib/notification.dispatcher.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await bracketsAdminService.getBracket(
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
    const data = await bracketsAdminService.previewBracket(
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
    const editionId = Number(req.params.editionId);
    const data = await bracketsAdminService.createBracket(editionId, input);
    await notifyAdminEvent("bracket.created", {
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
    const editionId = Number(req.params.editionId);
    const roundNumber = Number(req.params.roundNumber);
    const data = await bracketsAdminService.updateRoundBestOf(
      editionId,
      roundNumber,
      input.bestOf,
    );
    await notifyAdminEvent("bracket.round_updated", {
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
    const editionId = Number(req.params.editionId);
    const data = await bracketsAdminService.swapSlots(editionId, input);
    await notifyAdminEvent("bracket.slots_swapped", {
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
    const editionId = Number(req.params.editionId);
    const data = await bracketsAdminService.updateBracketStatus(
      editionId,
      input.status,
    );
    await notifyAdminEvent("bracket.status_updated", {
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
    const editionId = Number(req.params.editionId);
    const data = await bracketsAdminService.deleteBracket(editionId);
    await notifyAdminEvent("bracket.deleted", {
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
