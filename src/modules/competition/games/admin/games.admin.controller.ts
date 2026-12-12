import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import gamesAdminService from "./games.admin.service.ts";
import type { GamesListQuery } from "../lib/games.queries.ts";
import type { ResultInput } from "../lib/games.rules.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import { getGameAudienceUserIds } from "../../../notifications/lib/notification.recipients.ts";

async function notifyGameUsers(
  type:
    | "game.scheduled"
    | "game.schedule_updated"
    | "game.started"
    | "game.canceled"
    | "game.finished",
  args: {
    editionId: number;
    gameId: number;
    homeLeagueTeamId: number;
    awayLeagueTeamId: number;
    groupId: number | null;
    homeTeam: string;
    awayTeam: string;
    homeScore?: number;
    awayScore?: number;
    actorUserId?: number;
  },
) {
  const { participantUserIds, groupMateUserIds } = await getGameAudienceUserIds({
    homeLeagueTeamId: args.homeLeagueTeamId,
    awayLeagueTeamId: args.awayLeagueTeamId,
    groupId: args.groupId,
  });

  const metadata = { editionId: args.editionId, gameId: args.gameId };
  const baseParams =
    type === "game.finished"
      ? {
          homeTeam: args.homeTeam,
          awayTeam: args.awayTeam,
          homeScore: args.homeScore ?? 0,
          awayScore: args.awayScore ?? 0,
        }
      : { homeTeam: args.homeTeam, awayTeam: args.awayTeam };

  if (participantUserIds.length > 0) {
    await notifyUserEvent(type, {
      recipientUserIds: participantUserIds,
      actorUserId: args.actorUserId,
      entityId: args.gameId,
      metadata,
      params: { ...baseParams, isGroupMate: false } as never,
    });
  }
  if (groupMateUserIds.length > 0) {
    await notifyUserEvent(type, {
      recipientUserIds: groupMateUserIds,
      actorUserId: args.actorUserId,
      entityId: args.gameId,
      metadata,
      params: { ...baseParams, isGroupMate: true } as never,
    });
  }
}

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
    await notifyGameUsers("game.scheduled", {
      editionId,
      gameId: data.id,
      homeLeagueTeamId: data.homeTeam.leagueTeamId,
      awayLeagueTeamId: data.awayTeam.leagueTeamId,
      groupId: data.group?.id ?? null,
      homeTeam: data.homeTeam.team.name,
      awayTeam: data.awayTeam.team.name,
      actorUserId: req.userId,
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
    await notifyGameUsers("game.schedule_updated", {
      editionId,
      gameId,
      homeLeagueTeamId: data.homeTeam.leagueTeamId,
      awayLeagueTeamId: data.awayTeam.leagueTeamId,
      groupId: data.group?.id ?? null,
      homeTeam: data.homeTeam.team.name,
      awayTeam: data.awayTeam.team.name,
      actorUserId: req.userId,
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
    await notifyGameUsers(
      input.status === "LIVE" ? "game.started" : "game.canceled",
      {
        editionId,
        gameId,
        homeLeagueTeamId: data.homeTeam.leagueTeamId,
        awayLeagueTeamId: data.awayTeam.leagueTeamId,
        groupId: data.group?.id ?? null,
        homeTeam: data.homeTeam.team.name,
        awayTeam: data.awayTeam.team.name,
        actorUserId: req.userId,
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
    await notifyGameUsers("game.finished", {
      editionId,
      gameId,
      homeLeagueTeamId: data.homeTeam.leagueTeamId,
      awayLeagueTeamId: data.awayTeam.leagueTeamId,
      groupId: data.group?.id ?? null,
      homeTeam: data.homeTeam.team.name,
      awayTeam: data.awayTeam.team.name,
      homeScore: data.homeScore ?? 0,
      awayScore: data.awayScore ?? 0,
      actorUserId: req.userId,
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
