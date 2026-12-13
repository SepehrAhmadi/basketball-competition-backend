import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import reportsAdminService from "./reports.admin.service.ts";
import type {
  AdminAuditReportQuery,
  AdminCompetitionsReportQuery,
  AdminOrganizationsReportQuery,
  AdminPlayerGameLogQuery,
  AdminPlayersReportQuery,
  AdminTeamDetailQuery,
  AdminTeamsReportQuery,
} from "./reports.admin.validation.ts";

async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await reportsAdminService.getDashboard();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.dashboard,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getPlayers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as AdminPlayersReportQuery;
    const data = await reportsAdminService.getPlayersReport(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminPlayers,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getPlayerGameLog(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.validatedQuery as AdminPlayerGameLogQuery;
    const data = await reportsAdminService.getPlayerGameLog(
      Number(req.params.userId),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.gameLog,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as AdminTeamsReportQuery;
    const data = await reportsAdminService.getTeamsReport(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminTeams,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getTeamDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as AdminTeamDetailQuery;
    const data = await reportsAdminService.getTeamDetail(
      Number(req.params.teamId),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminTeamDetail,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getCompetitions(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.validatedQuery as AdminCompetitionsReportQuery;
    const data = await reportsAdminService.getCompetitionsReport(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminCompetitions,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getOrganizations(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.validatedQuery as AdminOrganizationsReportQuery;
    const data = await reportsAdminService.getOrganizationsReport(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminOrganizations,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function getAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as AdminAuditReportQuery;
    const data = await reportsAdminService.getAuditReport(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.reports.adminAudit,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  getDashboard,
  getPlayers,
  getPlayerGameLog,
  getTeams,
  getTeamDetail,
  getCompetitions,
  getOrganizations,
  getAudit,
};
