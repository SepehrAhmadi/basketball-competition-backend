import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import leagueEditionsAdminService from "./league-editions.admin.service.ts";

const isSuperAdmin = (req: Request) => req.adminLevel === "SUPER_ADMIN";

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
    const result = await leagueEditionsAdminService.listLeagueEditions(
      query,
      isSuperAdmin(req),
    );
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
    const leagueEdition = await leagueEditionsAdminService.getLeagueEditionById(
      Number(req.params.editionId),
      isSuperAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.found,
      leagueEdition,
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
    const leagueEdition = await leagueEditionsAdminService.createLeagueEdition(
      input,
      isSuperAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueEdition.created,
      leagueEdition,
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
    const leagueEdition = await leagueEditionsAdminService.updateLeagueEdition(
      Number(req.params.editionId),
      input,
      isSuperAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.updated,
      leagueEdition,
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
    const leagueEdition = await leagueEditionsAdminService.updateLeagueEditionStatus(
      Number(req.params.editionId),
      input.status,
      req.adminLevel === "SUPER_ADMIN",
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.statusUpdated,
      leagueEdition,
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
