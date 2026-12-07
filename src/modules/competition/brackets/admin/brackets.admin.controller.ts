import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import type {
  BracketSlot,
  BracketStatus,
} from "../../../../prisma/generated/prisma/enums.ts";
import type { BestOfValue } from "../lib/brackets.rules.ts";
import bracketsAdminService from "./brackets.admin.service.ts";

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
    const data = await bracketsAdminService.createBracket(
      Number(req.params.editionId),
      input,
    );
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
    const data = await bracketsAdminService.updateRoundBestOf(
      Number(req.params.editionId),
      Number(req.params.roundNumber),
      input.bestOf,
    );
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
    const data = await bracketsAdminService.swapSlots(
      Number(req.params.editionId),
      input,
    );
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
    const data = await bracketsAdminService.updateBracketStatus(
      Number(req.params.editionId),
      input.status,
    );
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
    const data = await bracketsAdminService.deleteBracket(
      Number(req.params.editionId),
    );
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
