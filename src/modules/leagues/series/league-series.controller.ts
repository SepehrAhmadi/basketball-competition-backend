import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import leagueSeriesService from "./league-series.service.ts";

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

export default { getPublic };
