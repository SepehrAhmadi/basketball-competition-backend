import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import dropdownsOrganizerService from "./dropdowns.organizer.service.ts";

function sendDropdown(res: Response, data: unknown) {
  return apiResponse.sendResponse(
    res,
    200,
    messages.success.dropdown.fetched,
    data,
  );
}

async function getSeasons(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getSeasonsDropdown(
      req.organizerContext!.organizerId,
      query,
    );
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getAgeCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getAgeCategoriesDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getOrganizations(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getOrganizationsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getLeagueSeries(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      ageCategoryId?: number;
      status?: "ACTIVE" | "INACTIVE";
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getLeagueSeriesDropdown(
      req.organizerContext!.organizerId,
      query,
    );
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getLeagueEditions(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      seasonId?: number;
      ageCategoryId?: number;
      seriesId?: number;
      status?: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getLeagueEditionsDropdown(
      req.organizerContext!.organizerId,
      query,
    );
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getLeagueGroups(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      leagueEditionId: number;
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getLeagueGroupsDropdown(
      req.organizerContext!.organizerId,
      query,
    );
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getLeagueTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      leagueEditionId: number;
      groupId?: number;
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsOrganizerService.getLeagueTeamsDropdown(
      req.organizerContext!.organizerId,
      query,
    );
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

export default {
  getSeasons,
  getAgeCategories,
  getOrganizations,
  getLeagueSeries,
  getLeagueEditions,
  getLeagueGroups,
  getLeagueTeams,
};
