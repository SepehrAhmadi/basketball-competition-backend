import type { Request, Response, NextFunction } from "express";
import type { z } from "zod";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import leagueSeriesService from "./league-series.service.ts";
import type {
  mySeriesListQuerySchema,
  publicSeriesListQuerySchema,
} from "./league-series.validation.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as z.infer<
      typeof publicSeriesListQuerySchema
    >;
    const result = await leagueSeriesService.listPublicSeries(query, req.actor!);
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

async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as z.infer<
      typeof mySeriesListQuerySchema
    >;
    const result = await leagueSeriesService.listMySeries(
      req.userId!,
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueSeries.myList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const leagueSeries = await leagueSeriesService.getPublicSeries(
      Number(req.params.seriesId),
      req.actor!,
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

export default { getPublic, list, listMine };
