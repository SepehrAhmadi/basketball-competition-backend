import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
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
    const data = await bracketsOrganizerService.createBracket(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "bracket.created", ...)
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
    const data = await bracketsOrganizerService.updateRoundBestOf(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      Number(req.params.roundNumber),
      input.bestOf,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "bracket.round_updated", ...)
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
    const data = await bracketsOrganizerService.swapSlots(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "bracket.slots_swapped", ...)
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
    const data = await bracketsOrganizerService.updateBracketStatus(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      input.status,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "bracket.status_updated", ...)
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
    const data = await bracketsOrganizerService.deleteBracket(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "bracket.deleted", ...)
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
