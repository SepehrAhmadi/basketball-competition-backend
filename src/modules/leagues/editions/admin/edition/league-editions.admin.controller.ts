import type { Request, Response, NextFunction } from "express";
import prisma from "../../../../../config/db.config.ts";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import leagueEditionsAdminService from "./league-editions.admin.service.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../../notifications/lib/notification.dispatcher.ts";
import { getLeagueEditionStakeholderUserIds } from "../../../../notifications/lib/notification.recipients.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      status?: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
      seasonId?: number;
      seriesId?: number;
      ageCategoryId?: number;
      search?: string;
    };
    const result = await leagueEditionsAdminService.listLeagueEditions(query);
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
    const leagueEdition = await leagueEditionsAdminService.getLeagueEditionById(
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
    };
    const leagueEdition = await leagueEditionsAdminService.createLeagueEdition(input);
    await notifyAdminEvent("league_edition.created", {
      actorUserId: req.userId,
      entityId: leagueEdition.id,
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
    };
    const leagueEdition = await leagueEditionsAdminService.updateLeagueEdition(
      Number(req.params.editionId),
      input,
    );
    await notifyAdminEvent("league_edition.updated", {
      actorUserId: req.userId,
      entityId: leagueEdition.id,
      params: { editionId: leagueEdition.id },
    });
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
      status: "INACTIVE" | "REGISTRATION" | "ACTIVE" | "FINISHED";
    };
    const editionId = Number(req.params.editionId);
    const prev = await prisma.leagueEdition.findUnique({
      where: { id: editionId },
      select: { status: true },
    });
    const leagueEdition = await leagueEditionsAdminService.updateLeagueEditionStatus(
      editionId,
      input.status,
    );
    if (!prev || prev.status !== leagueEdition.status) {
      await notifyAdminEvent("league_edition.status_updated", {
        actorUserId: req.userId,
        entityId: leagueEdition.id,
        metadata: { status: input.status },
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
    const editionId = Number(req.params.editionId);
    await leagueEditionsAdminService.deleteLeagueEdition(editionId);
    await notifyAdminEvent("league_edition.deleted", {
      actorUserId: req.userId,
      entityId: editionId,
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
