import type { Request, Response, NextFunction } from "express";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import reportsService from "./reports.service.ts";
import type {
  PublicPlayerLeadersQuery,
  PublicRecordsQuery,
  PublicTeamLeadersQuery,
} from "./reports.validation.ts";

async function getPlayerLeaders(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.validatedQuery as PublicPlayerLeadersQuery;
    const data = await reportsService.getPlayerLeaders(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.playerLeaders,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getTeamLeaders(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicTeamLeadersQuery;
    const data = await reportsService.getTeamLeaders(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.teamLeaders,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getRecords(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as PublicRecordsQuery;
    const data = await reportsService.getRecords(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.records,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  getPlayerLeaders,
  getTeamLeaders,
  getRecords,
};
