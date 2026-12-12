import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import leagueSeriesAdminService from "./league-series.admin.service.ts";
import { notifyAdminEvent } from "../../../notifications/lib/notification.dispatcher.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      search?: string;
      ageCategoryId?: number;
      status?: "ACTIVE" | "INACTIVE";
    };
    const result = await leagueSeriesAdminService.listSeries(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const leagueSeries = await leagueSeriesAdminService.getSeriesById(
      Number(req.params.seriesId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.found,
      leagueSeries,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      ageCategoryId: number;
    };
    const leagueSeries = await leagueSeriesAdminService.createSeries(
      input,
      req.file,
    );
    await notifyAdminEvent("league_series.created", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      params: { name: leagueSeries.name },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueSeries.created,
      leagueSeries,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      removeLogo?: boolean;
    };
    const leagueSeries = await leagueSeriesAdminService.updateSeries(
      Number(req.params.seriesId),
      input,
      req.file,
    );
    await notifyAdminEvent("league_series.updated", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      params: { name: leagueSeries.name },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.updated,
      leagueSeries,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const seriesId = Number(req.params.seriesId);
    await leagueSeriesAdminService.deleteSeries(seriesId);
    await notifyAdminEvent("league_series.deleted", {
      actorUserId: req.userId,
      entityId: seriesId,
      params: { seriesId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.deleted,
    );
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      status: "ACTIVE" | "INACTIVE";
    };
    const leagueSeries = await leagueSeriesAdminService.updateSeriesStatus(
      Number(req.params.seriesId),
      input.status,
    );
    await notifyAdminEvent("league_series.status_updated", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      metadata: { status: input.status },
      params: { name: leagueSeries.name, status: input.status },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.updated,
      leagueSeries,
    );
  } catch (error) {
    next(error);
  }
}

export default { list, getById, create, update, remove, updateStatus };
