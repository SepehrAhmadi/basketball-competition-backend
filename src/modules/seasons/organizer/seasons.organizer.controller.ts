import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../notifications/lib/notification.dispatcher.ts";
import seasonsOrganizerService from "./seasons.organizer.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      includeInactive?: boolean;
      status?: "ACTIVE" | "INACTIVE";
    };
    const result = await seasonsOrganizerService.listSeasons(
      req.organizerContext!.organizerId,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const season = await seasonsOrganizerService.getSeasonById(
      req.organizerContext!.organizerId,
      Number(req.params.seasonId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.found,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      startDate: string;
      endDate: string;
      isActive: boolean;
    };
    const organizerId = req.organizerContext!.organizerId;
    const season = await seasonsOrganizerService.createSeason(
      organizerId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "season.created", {
      actorUserId: req.userId,
      entityId: season.id,
      metadata: { seasonId: season.id },
      params: { name: season.name },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.season.created,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name?: string;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    };
    const organizerId = req.organizerContext!.organizerId;
    const season = await seasonsOrganizerService.updateSeason(
      organizerId,
      Number(req.params.seasonId),
      input,
    );
    await notifyOrganizerEvent(organizerId, "season.updated", {
      actorUserId: req.userId,
      entityId: season.id,
      metadata: { seasonId: season.id },
      params: { name: season.name },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.season.updated,
      season,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const organizerId = req.organizerContext!.organizerId;
    const seasonId = Number(req.params.seasonId);
    await seasonsOrganizerService.deleteSeason(organizerId, seasonId);
    await notifyOrganizerEvent(organizerId, "season.deleted", {
      actorUserId: req.userId,
      entityId: seasonId,
      metadata: { seasonId },
      params: { seasonId },
    });
    return apiResponse.sendResponse(res, 200, messages.success.season.deleted);
  } catch (error) {
    next(error);
  }
}

export default { list, getById, create, update, remove };
