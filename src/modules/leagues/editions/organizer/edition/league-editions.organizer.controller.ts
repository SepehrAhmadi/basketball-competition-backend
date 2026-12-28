import type { Request, Response, NextFunction } from "express";
import prisma from "../../../../../config/db.config.ts";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import leagueEditionsOrganizerService from "./league-editions.organizer.service.ts";
import {
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../../../notifications/lib/notification.dispatcher.ts";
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
    const organizerId = req.organizerContext!.organizerId;
    const leagueEdition =
      await leagueEditionsOrganizerService.createLeagueEdition(
        organizerId,
        input,
      );
    await notifyOrganizerEvent(organizerId, "league_edition.created", {
      actorUserId: req.userId,
      entityId: leagueEdition.id,
      metadata: { editionId: leagueEdition.id, seriesId: input.seriesId },
      params: { editionId: leagueEdition.id },
    });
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const before = await leagueEditionsOrganizerService.getLeagueEditionById(
      organizerId,
      editionId,
    ).catch(() => null);
    const leagueEdition =
      await leagueEditionsOrganizerService.updateLeagueEdition(
        organizerId,
        editionId,
        input,
      );
    const hasChanged =
      !before ||
      before.startDate !== leagueEdition.startDate ||
      before.endDate !== leagueEdition.endDate ||
      before.rosterDeadline !== leagueEdition.rosterDeadline ||
      before.description !== leagueEdition.description ||
      before.maxTeams !== leagueEdition.maxTeams ||
      before.registrationMode !== leagueEdition.registrationMode ||
      before.minPlayersPerTeam !== leagueEdition.minPlayersPerTeam ||
      before.maxPlayersPerTeam !== leagueEdition.maxPlayersPerTeam ||
      before.status !== leagueEdition.status;
    if (hasChanged) {
      await notifyOrganizerEvent(organizerId, "league_edition.updated", {
        actorUserId: req.userId,
        entityId: leagueEdition.id,
        metadata: { editionId: leagueEdition.id },
        params: { editionId: leagueEdition.id },
      });
    }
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const prev = await prisma.leagueEdition.findFirst({
      where: { id: editionId, organizerId },
      select: { status: true },
    });
    const leagueEdition =
      await leagueEditionsOrganizerService.updateLeagueEditionStatus(
        organizerId,
        editionId,
        input.status,
      );
    if (!prev || prev.status !== leagueEdition.status) {
      await notifyOrganizerEvent(organizerId, "league_edition.status_updated", {
        actorUserId: req.userId,
        entityId: leagueEdition.id,
        metadata: { editionId: leagueEdition.id, status: input.status },
        params: { editionId: leagueEdition.id, status: input.status },
      });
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
    }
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    await leagueEditionsOrganizerService.deleteLeagueEdition(
      organizerId,
      editionId,
    );
    await notifyOrganizerEvent(organizerId, "league_edition.deleted", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId },
      params: { editionId },
    });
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
