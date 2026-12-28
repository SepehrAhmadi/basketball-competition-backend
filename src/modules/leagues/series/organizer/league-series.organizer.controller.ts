import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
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
    const leagueSeries = await leagueSeriesOrganizerService.createSeries(
      req.organizerContext!.organizerId,
      input,
      req.file,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_series.created", ...)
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
    const leagueSeries = await leagueSeriesOrganizerService.updateSeries(
      req.organizerContext!.organizerId,
      Number(req.params.seriesId),
      input,
      req.file,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_series.updated", ...)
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
    await leagueSeriesOrganizerService.deleteSeries(
      req.organizerContext!.organizerId,
      Number(req.params.seriesId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_series.deleted", ...)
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
    const leagueSeries = await leagueSeriesOrganizerService.updateSeriesStatus(
      req.organizerContext!.organizerId,
      Number(req.params.seriesId),
      input.status,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_series.status_updated", ...)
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
