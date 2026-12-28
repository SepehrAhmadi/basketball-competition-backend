import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import leagueEditionsOrganizerService from "./league-editions.organizer.service.ts";
import { notifyUserEvent } from "../../../../notifications/lib/notification.dispatcher.ts";
import { getLeagueEditionStakeholderUserIds } from "../../../../notifications/lib/notification.recipients.ts";
import type {
  LeagueRegistrationModeValue,
  LeagueStatusValue,
} from "../../lib/league-edition.rules.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      status?: LeagueStatusValue;
      seasonId?: number;
      seriesId?: number;
      ageCategoryId?: number;
      search?: string;
    };
    const result = await leagueEditionsOrganizerService.listLeagueEditions(
      req.organizerContext!.organizerId,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const leagueEdition =
      await leagueEditionsOrganizerService.getLeagueEditionById(
        req.organizerContext!.organizerId,
        Number(req.params.editionId),
      );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.found,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      seriesId: number;
      seasonId: number;
      startDate?: string | null;
      endDate?: string | null;
      rosterDeadline?: string | null;
      description?: string | null;
      maxTeams?: number | null;
      registrationMode?: LeagueRegistrationModeValue;
      minPlayersPerTeam?: number | null;
      maxPlayersPerTeam?: number | null;
    };
    const leagueEdition =
      await leagueEditionsOrganizerService.createLeagueEdition(
        req.organizerContext!.organizerId,
        input,
      );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_edition.created", ...)
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueEdition.created,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      startDate?: string | null;
      endDate?: string | null;
      rosterDeadline?: string | null;
      description?: string | null;
      maxTeams?: number | null;
      registrationMode?: LeagueRegistrationModeValue;
      minPlayersPerTeam?: number | null;
      maxPlayersPerTeam?: number | null;
    };
    const leagueEdition =
      await leagueEditionsOrganizerService.updateLeagueEdition(
        req.organizerContext!.organizerId,
        Number(req.params.editionId),
        input,
      );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_edition.updated", ...)
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.updated,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      status: LeagueStatusValue;
    };
    const leagueEdition =
      await leagueEditionsOrganizerService.updateLeagueEditionStatus(
        req.organizerContext!.organizerId,
        Number(req.params.editionId),
        input.status,
      );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_edition.status_updated", ...)
    const { userIds, leagueName } = await getLeagueEditionStakeholderUserIds(
      leagueEdition.id,
    );
    await notifyUserEvent("league_edition.status_updated", {
      recipientUserIds: userIds,
      actorUserId: req.userId,
      entityId: leagueEdition.id,
      metadata: { editionId: leagueEdition.id, status: input.status },
      params: { leagueName, status: input.status },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.statusUpdated,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await leagueEditionsOrganizerService.deleteLeagueEdition(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "league_edition.deleted", ...)
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.deleted,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  list,
  getById,
  create,
  update,
  updateStatus,
  remove,
};
