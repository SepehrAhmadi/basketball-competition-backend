import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import playerStatsAdminService from "./player-stats.admin.service.ts";
import type { StatCounters, StatEventType } from "../lib/stats.rules.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import { getGameAudienceUserIds } from "../../../notifications/lib/notification.recipients.ts";

async function get(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playerStatsAdminService.getAdminScoresheet(
      Number(req.params.editionId),
      Number(req.params.gameId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.found,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updateLineup(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as
      | { mode: "SET_STARTERS"; leagueTeamId: number; memberIds: number[] }
      | {
          mode: "SUBSTITUTE";
          leagueTeamId: number;
          outMemberId?: number | null;
          inMemberId: number;
        };
    const data = await playerStatsAdminService.updateLineup(
      Number(req.params.editionId),
      Number(req.params.gameId),
      input,
      req.userId,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.lineupUpdated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function updatePeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as { period: number };
    const data = await playerStatsAdminService.updatePeriod(
      Number(req.params.editionId),
      Number(req.params.gameId),
      input.period,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.periodUpdated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function recordEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      leagueTeamMemberId: number;
      eventType: StatEventType;
    };
    const data = await playerStatsAdminService.recordEvent(
      Number(req.params.editionId),
      Number(req.params.gameId),
      input,
      req.userId,
    );
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.scoresheet.eventRecorded,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function deleteEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await playerStatsAdminService.deleteEvent(
      Number(req.params.editionId),
      Number(req.params.gameId),
      Number(req.params.eventId),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.eventDeleted,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function finish(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      resultNote?: string | null;
    };
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await playerStatsAdminService.finishFromScoresheet(
      editionId,
      gameId,
      input,
    );
    await notifyAdminEvent("game.finished", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: {
        homeTeam: data.game.homeTeam.team.name,
        awayTeam: data.game.awayTeam.team.name,
        homeScore: data.game.homeScore ?? 0,
        awayScore: data.game.awayScore ?? 0,
      },
    });
    const { participantUserIds, groupMateUserIds } =
      await getGameAudienceUserIds({
        homeLeagueTeamId: data.game.homeTeam.leagueTeamId,
        awayLeagueTeamId: data.game.awayTeam.leagueTeamId,
        groupId: data.game.group?.id ?? null,
      });
    const baseFinishedParams = {
      homeTeam: data.game.homeTeam.team.name,
      awayTeam: data.game.awayTeam.team.name,
      homeScore: data.game.homeScore ?? 0,
      awayScore: data.game.awayScore ?? 0,
    };
    if (participantUserIds.length > 0) {
      await notifyUserEvent("game.finished", {
        recipientUserIds: participantUserIds,
        actorUserId: req.userId,
        entityId: gameId,
        metadata: { editionId, gameId },
        params: { ...baseFinishedParams, isGroupMate: false },
      });
    }
    if (groupMateUserIds.length > 0) {
      await notifyUserEvent("game.finished", {
        recipientUserIds: groupMateUserIds,
        actorUserId: req.userId,
        entityId: gameId,
        metadata: { editionId, gameId },
        params: { ...baseFinishedParams, isGroupMate: true },
      });
    }
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.finished,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function saveManualStats(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      stats: Array<
        StatCounters & { leagueTeamMemberId: number; isStarter?: boolean }
      >;
    };
    const editionId = Number(req.params.editionId);
    const gameId = Number(req.params.gameId);
    const data = await playerStatsAdminService.saveManualStats(
      editionId,
      gameId,
      input,
    );
    await notifyAdminEvent("game.manual_stats_saved", {
      actorUserId: req.userId,
      entityId: gameId,
      metadata: { editionId, gameId },
      params: {
        homeTeam: data.game.homeTeam.team.name,
        awayTeam: data.game.awayTeam.team.name,
      },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.scoresheet.statsSaved,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  get,
  updateLineup,
  updatePeriod,
  recordEvent,
  deleteEvent,
  finish,
  saveManualStats,
};
