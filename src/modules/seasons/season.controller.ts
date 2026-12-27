import type { Request, Response, NextFunction } from "express";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import seasonsService from "./season.service.ts";
import { expandPermissions } from "../../shared/permissions/legacy.permissions.ts";
import { notifyAdminEvent } from "../notifications/lib/notification.dispatcher.ts";

export function canIncludeInactive(req: Request): boolean {
  return (
    req.adminLevel === "SUPER_ADMIN" ||
    (req.adminLevel === "ADMIN" &&
      expandPermissions(req.permissions ?? []).includes("seasons.view"))
  );
}

async function listSeasons(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      includeInactive?: boolean;
      status?: "ACTIVE" | "INACTIVE";
    };

    const adminCanView = canIncludeInactive(req);
    const result = await seasonsService.listSeasons({
      ...query,
      includeInactive: adminCanView ? query.includeInactive : false,
      status: adminCanView ? query.status : undefined,
      isAdmin: adminCanView,
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getSeason(req: Request, res: Response, next: NextFunction) {
  try {
    const season = await seasonsService.getSeasonById(
      Number(req.params.seasonId),
      canIncludeInactive(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.found,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function createSeason(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      startDate: string;
      endDate: string;
      isActive: boolean;
    };
    const season = await seasonsService.createSeason(input);
    await notifyAdminEvent("season.created", {
      actorUserId: req.userId,
      entityId: season.id,
      params: { name: season.name },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.season.created,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function updateSeason(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name?: string;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    };
    const season = await seasonsService.updateSeason(
      Number(req.params.seasonId),
      input,
    );
    await notifyAdminEvent("season.updated", {
      actorUserId: req.userId,
      entityId: season.id,
      params: { name: season.name },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.updated,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function deleteSeason(req: Request, res: Response, next: NextFunction) {
  try {
    const seasonId = Number(req.params.seasonId);
    await seasonsService.deleteSeason(seasonId);
    await notifyAdminEvent("season.deleted", {
      actorUserId: req.userId,
      entityId: seasonId,
      params: { seasonId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.deleted,
    );
  } catch (error) {
    next(error);
  }
}

export default { listSeasons, getSeason, createSeason, updateSeason, deleteSeason };
