import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import gamesAdminService from "./games.admin.service.ts";
import type { GamesListQuery } from "../lib/games.queries.ts";
import type { ResultInput } from "../lib/games.rules.ts";
import { notifyAdminEvent } from "../../../notifications/lib/notification.dispatcher.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as GamesListQuery;
    const data = await gamesAdminService.listGames(
      Number(req.params.editionId),
      query,
    );
    return apiResponse.sendResponse(res, 200, messages.success.game.list, data);
  } catch (error) {
    next(error);
  }
}

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gamesAdminService.getGame(
      Number(req.params.editionId),
      Number(req.params.gameId),
    );
    return apiResponse.sendResponse(res, 200, messages.success.game.found, data);
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      bracketSeriesId?: number | null;
      homeLeagueTeamId: number;
      awayLeagueTeamId: number;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
      rescheduledFromGameId?: number | null;
    };
    const editionId = Number(req.params.editionId);
    const data = await gamesAdminService.createGame(editionId, input);
    await notifyAdminEvent("game.created", {
      actorUserId: req.userId,
      entityId: data.id,
      metadata: { editionId, gameId: data.id },
      params: {
        homeTeam: data.homeTeam.team.name,
        awayTeam: data.awayTeam.team.name,
        editionId,
      },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.game.created,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updateSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      scheduledDate?: string | null;
      scheduledTime?: string | null;
    };
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await gamesAdminService.updateSchedule(editionId, gameId, input);
    await notifyAdminEvent("game.schedule_updated", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: {
        homeTeam: data.homeTeam.team.name,
        awayTeam: data.awayTeam.team.name,
      },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.updated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      status: "LIVE" | "CANCELED";
      cancelReason?: string | null;
    };
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await gamesAdminService.updateStatus(editionId, gameId, input);
    await notifyAdminEvent(
      input.status === "LIVE" ? "game.started" : "game.canceled",
      {
        actorUserId: req.userId,
        entityId: gameId,
        metadata: { editionId, gameId, status: input.status },
        params: {
          homeTeam: data.homeTeam.team.name,
          awayTeam: data.awayTeam.team.name,
        },
      },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.statusUpdated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function enterResult(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as ResultInput;
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await gamesAdminService.enterResult(editionId, gameId, input);
    await notifyAdminEvent("game.result_entered", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: {
        homeTeam: data.homeTeam.team.name,
        awayTeam: data.awayTeam.team.name,
        homeScore: data.homeScore ?? 0,
        awayScore: data.awayScore ?? 0,
      },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.resultSaved,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function clearResult(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await gamesAdminService.clearResult(editionId, gameId);
    await notifyAdminEvent("game.result_cleared", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: {
        homeTeam: data.homeTeam.team.name,
        awayTeam: data.awayTeam.team.name,
      },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.resultCleared,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await gamesAdminService.deleteGame(editionId, gameId);
    await notifyAdminEvent("game.deleted", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: { gameId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.deleted,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  list,
  get,
  create,
  updateSchedule,
  updateStatus,
  enterResult,
  clearResult,
  remove,
};
