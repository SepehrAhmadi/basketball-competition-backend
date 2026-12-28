import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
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
    const cutoff = await cutoffsOrganizerService.createCutoff(
      req.organizerContext!.organizerId,
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "age_category_cutoff.created", ...)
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
    const cutoff = await cutoffsOrganizerService.updateCutoff(
      req.organizerContext!.organizerId,
      Number(req.params.cutoffId),
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "age_category_cutoff.updated", ...)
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
    await cutoffsOrganizerService.deleteCutoff(
      req.organizerContext!.organizerId,
      Number(req.params.cutoffId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "age_category_cutoff.deleted", ...)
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
