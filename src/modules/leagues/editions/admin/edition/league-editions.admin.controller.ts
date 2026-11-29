import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import leagueEditionsAdminService from "./league-editions.admin.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      status?: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
      seasonId?: number;
      seriesId?: number;
      ageCategoryId?: number;
      search?: string;
    };
    const result = await leagueEditionsAdminService.listLeagueEditions(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const edition = await leagueEditionsAdminService.getLeagueEditionById(
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.found,
      edition,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      seriesId: number;
      seasonId: number;
      startDate?: string | null;
      endDate?: string | null;
      rosterDeadline?: string | null;
      description?: string | null;
    };
    const edition = await leagueEditionsAdminService.createLeagueEdition(input);
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueEdition.created,
      edition,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      startDate?: string | null;
      endDate?: string | null;
      rosterDeadline?: string | null;
      description?: string | null;
    };
    const edition = await leagueEditionsAdminService.updateLeagueEdition(
      Number(req.params.editionId),
      input,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.updated,
      edition,
    );
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      status: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
    };
    const edition = await leagueEditionsAdminService.updateLeagueEditionStatus(
      Number(req.params.editionId),
      input.status,
      req.adminLevel === "SUPER_ADMIN",
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.statusUpdated,
      edition,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await leagueEditionsAdminService.deleteLeagueEdition(
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.deleted,
      null,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
};
