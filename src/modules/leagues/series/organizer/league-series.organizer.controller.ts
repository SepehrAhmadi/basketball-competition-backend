import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import leagueSeriesOrganizerService from "./league-series.organizer.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      search?: string;
      ageCategoryId?: number;
      status?: "ACTIVE" | "INACTIVE";
    };
    const result = await leagueSeriesOrganizerService.listSeries(
      req.organizerContext!.organizerId,
      query,
    );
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
    const leagueSeries = await leagueSeriesOrganizerService.getSeriesById(
      req.organizerContext!.organizerId,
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
    const organizerId = req.organizerContext!.organizerId;
    const leagueSeries = await leagueSeriesOrganizerService.createSeries(
      organizerId,
      input,
      req.file,
    );
    await notifyOrganizerEvent(organizerId, "league_series.created", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      metadata: { seriesId: leagueSeries.id },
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
    const organizerId = req.organizerContext!.organizerId;
    const leagueSeries = await leagueSeriesOrganizerService.updateSeries(
      organizerId,
      Number(req.params.seriesId),
      input,
      req.file,
    );
    await notifyOrganizerEvent(organizerId, "league_series.updated", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      metadata: { seriesId: leagueSeries.id },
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
    const organizerId = req.organizerContext!.organizerId;
    const seriesId = Number(req.params.seriesId);
    await leagueSeriesOrganizerService.deleteSeries(organizerId, seriesId);
    await notifyOrganizerEvent(organizerId, "league_series.deleted", {
      actorUserId: req.userId,
      entityId: seriesId,
      metadata: { seriesId },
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
    const organizerId = req.organizerContext!.organizerId;
    const leagueSeries = await leagueSeriesOrganizerService.updateSeriesStatus(
      organizerId,
      Number(req.params.seriesId),
      input.status,
    );
    await notifyOrganizerEvent(organizerId, "league_series.status_updated", {
      actorUserId: req.userId,
      entityId: leagueSeries.id,
      metadata: { seriesId: leagueSeries.id, status: input.status },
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
