import type { Request, Response, NextFunction } from "express";
import dropdownsService from "./dropdowns.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";

function sendDropdown(res: Response, data: unknown) {
  return apiResponse.sendResponse(res, 200, messages.success.dropdown.fetched, data);
}

function getOrganizationStatuses(req: Request, res: Response, next: NextFunction) {
  try {
    const includeAll = req.query.includeAll === "true";
    return sendDropdown(res, { items: dropdownsService.getOrganizationStatuses(includeAll) });
  } catch (err) {
    next(err);
  }
}

function getTeamStatuses(req: Request, res: Response, next: NextFunction) {
  try {
    const includeAll = req.query.includeAll === "true";
    return sendDropdown(res, { items: dropdownsService.getTeamStatuses(includeAll) });
  } catch (err) {
    next(err);
  }
}

function getTeamMemberRoles(_req: Request, res: Response, next: NextFunction) {
  try {
    return sendDropdown(res, { items: dropdownsService.getTeamMemberRoles() });
  } catch (err) {
    next(err);
  }
}

function getUserStatuses(_req: Request, res: Response, next: NextFunction) {
  try {
    return sendDropdown(res, { items: dropdownsService.getUserStatuses() });
  } catch (err) {
    next(err);
  }
}

function getSeasonStatuses(_req: Request, res: Response, next: NextFunction) {
  try {
    return sendDropdown(res, { items: dropdownsService.getSeasonStatuses() });
  } catch (err) {
    next(err);
  }
}

function getLeagueSeriesStatuses(_req: Request, res: Response, next: NextFunction) {
  try {
    return sendDropdown(res, { items: dropdownsService.getLeagueSeriesStatuses() });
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
    const result = await dropdownsService.getOrganizationsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      organizationId?: number;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsService.getTeamsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getSeasons(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsService.getSeasonsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getPublicSeasons(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsService.getPublicSeasonsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      search?: string;
      role?: "COACH" | "PLAYER" | "REFEREE";
      ageCategoryId?: number;
      seasonId?: number;
      teamId?: number;
      onlyEligible?: boolean;
      page: number;
      pageSize: number;
    };
    const result = await dropdownsService.getUsersDropdown(query);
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
    const result = await dropdownsService.getAgeCategoriesDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

async function getLeagueEditions(req: Request, res: Response, next: NextFunction) {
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
    const result = await dropdownsService.getLeagueEditionsDropdown(query);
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
    const result = await dropdownsService.getLeagueSeriesDropdown(query);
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
    const result = await dropdownsService.getLeagueGroupsDropdown(query);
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
    const result = await dropdownsService.getLeagueTeamsDropdown(query);
    return sendDropdown(res, result);
  } catch (err) {
    next(err);
  }
}

export default {
  getOrganizationStatuses,
  getTeamStatuses,
  getTeamMemberRoles,
  getUserStatuses,
  getSeasonStatuses,
  getLeagueSeriesStatuses,
  getOrganizations,
  getTeams,
  getSeasons,
  getPublicSeasons,
  getUsers,
  getAgeCategories,
  getLeagueEditions,
  getLeagueSeries,
  getLeagueGroups,
  getLeagueTeams,
};
