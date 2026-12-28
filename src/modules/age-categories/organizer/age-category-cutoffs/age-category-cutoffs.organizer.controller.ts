import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import cutoffsOrganizerService from "./age-category-cutoffs.organizer.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      ageCategoryId?: number;
      seasonId?: number;
    };
    const result = await cutoffsOrganizerService.listCutoffs(
      req.organizerContext!.organizerId,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.ageCategoryCutoff.list,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const cutoff = await cutoffsOrganizerService.getCutoffById(
      req.organizerContext!.organizerId,
      Number(req.params.cutoffId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.ageCategoryCutoff.found,
      cutoff,
    );
  } catch (err) {
    next(err);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      ageCategoryId: number;
      seasonId: number;
      minBirthDate?: string | null;
    };
    const organizerId = req.organizerContext!.organizerId;
    const cutoff = await cutoffsOrganizerService.createCutoff(
      organizerId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "age_category_cutoff.created", {
      actorUserId: req.userId,
      entityId: cutoff.id,
      metadata: {
        cutoffId: cutoff.id,
        ageCategoryId: input.ageCategoryId,
        seasonId: input.seasonId,
      },
      params: { cutoffId: cutoff.id, ageCategoryId: input.ageCategoryId },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.ageCategoryCutoff.created,
      cutoff,
    );
  } catch (err) {
    next(err);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      seasonId?: number;
      minBirthDate?: string | null;
    };
    const organizerId = req.organizerContext!.organizerId;
    const cutoffId = Number(req.params.cutoffId);
    const cutoff = await cutoffsOrganizerService.updateCutoff(
      organizerId,
      cutoffId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "age_category_cutoff.updated", {
      actorUserId: req.userId,
      entityId: cutoff.id,
      metadata: { cutoffId: cutoff.id },
      params: { cutoffId: cutoff.id },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.ageCategoryCutoff.updated,
      cutoff,
    );
  } catch (err) {
    next(err);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const organizerId = req.organizerContext!.organizerId;
    const cutoffId = Number(req.params.cutoffId);
    await cutoffsOrganizerService.deleteCutoff(organizerId, cutoffId);
    await notifyOrganizerEvent(organizerId, "age_category_cutoff.deleted", {
      actorUserId: req.userId,
      entityId: cutoffId,
      metadata: { cutoffId },
      params: { cutoffId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.ageCategoryCutoff.deleted,
    );
  } catch (err) {
    next(err);
  }
}

export default { list, getById, create, update, remove };
