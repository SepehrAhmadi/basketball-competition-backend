import type { Request, Response, NextFunction } from "express";
import teamsAdminService from "./teams.admin.service.ts";
import teamsService from "../teams.service.ts";
import { adminActor } from "../../../authz/actor.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";
import prisma from "../../../config/db.config.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      organizationId?: number;
      ageCategoryId?: number;
      status?: "ACTIVE" | "INACTIVE" | "DELETED" | "ALL";
      search?: string;
    };
    const result = await teamsAdminService.adminListTeams(query);
    return apiResponse.sendResponse(res, 200, messages.success.team.list, result);
  } catch (err) {
    next(err);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await teamsAdminService.adminGetTeamById(Number(req.params.teamId));
    return apiResponse.sendResponse(res, 200, messages.success.team.found, team);
  } catch (err) {
    next(err);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      organizationId: number;
      ageCategoryId?: number | null;
      name: string;
      foundedDate?: string | null;
      status?: "ACTIVE" | "INACTIVE";
    };
    const team = await teamsAdminService.adminCreateTeam(input);
    await notifyAdminEvent("team.created", {
      actorUserId: req.userId,
      entityId: team.id,
      params: { name: team.name },
    });
    return apiResponse.sendResponse(res, 201, messages.success.team.created, team);
  } catch (err) {
    next(err);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      organizationId?: number;
      ageCategoryId?: number | null;
      name?: string;
      foundedDate?: string | null;
      status?: "ACTIVE" | "INACTIVE";
    };
    const team = await teamsAdminService.adminUpdateTeam(Number(req.params.teamId), input);
    await notifyAdminEvent("team.updated", {
      actorUserId: req.userId,
      entityId: team.id,
      params: { name: team.name },
    });
    return apiResponse.sendResponse(res, 200, messages.success.team.updated, team);
  } catch (err) {
    next(err);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const teamId = Number(req.params.teamId);
    await teamsAdminService.adminDeleteTeam(teamId);
    await notifyAdminEvent("team.deleted", {
      actorUserId: req.userId,
      entityId: teamId,
      params: { teamId },
    });
    return apiResponse.sendResponse(res, 200, messages.success.team.deleted);
  } catch (err) {
    next(err);
  }
}

async function restore(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await teamsAdminService.adminRestoreTeam(Number(req.params.teamId));
    await notifyAdminEvent("team.restored", {
      actorUserId: req.userId,
      entityId: team.id,
      params: { name: team.name },
    });
    return apiResponse.sendResponse(res, 200, messages.success.team.restored, team);
  } catch (err) {
    next(err);
  }
}

async function getRoster(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      seasonId: number;
      role?: "COACH" | "PLAYER";
      search?: string;
    };
    const result = await teamsAdminService.adminGetRoster(Number(req.params.teamId), query);
    return apiResponse.sendResponse(res, 200, messages.success.team.rosterList, result);
  } catch (err) {
    next(err);
  }
}

async function addRosterMember(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      userId: number;
      seasonId: number;
      role: "COACH" | "PLAYER";
      jerseyNumber?: number;
      isHeadCoach?: boolean;
    };
    const teamId = Number(req.params.teamId);
    const member = await teamsService.addRosterMember(
      teamId,
      input,
      adminActor(req.userId as number),
    );
    await notifyAdminEvent("roster.member_added", {
      actorUserId: req.userId,
      entityId: teamId,
      metadata: { teamId, seasonId: input.seasonId, memberId: member.id, role: input.role },
      params: { teamId },
    });
    const teamRow = await prisma.team.findUnique({
      where: { id: teamId },
      select: { name: true },
    });
    await notifyUserEvent("roster.added_to_team", {
      recipientUserIds: [input.userId],
      actorUserId: req.userId,
      entityId: teamId,
      metadata: { teamId, seasonId: input.seasonId },
      params: { teamName: teamRow?.name ?? `#${teamId}`, role: input.role },
    });
    return apiResponse.sendResponse(res, 201, messages.success.team.rosterMemberAdded, member);
  } catch (err) {
    next(err);
  }
}

async function updateRosterMember(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      seasonId: number;
      role?: "COACH" | "PLAYER";
      jerseyNumber?: number | null;
      isHeadCoach?: boolean;
    };
    const teamId = Number(req.params.teamId);
    const memberId = Number(req.params.memberId);
    const member = await teamsService.updateRosterMember(
      teamId,
      memberId,
      input,
      adminActor(req.userId as number),
    );
    await notifyAdminEvent("roster.member_updated", {
      actorUserId: req.userId,
      entityId: teamId,
      metadata: { teamId, seasonId: input.seasonId, memberId },
      params: { teamId, memberId },
    });
    if (member.userId) {
      const teamRow = await prisma.team.findUnique({
        where: { id: teamId },
        select: { name: true },
      });
      await notifyUserEvent("roster.updated_in_team", {
        recipientUserIds: [member.userId],
        actorUserId: req.userId,
        entityId: teamId,
        metadata: { teamId, seasonId: input.seasonId },
        params: { teamName: teamRow?.name ?? `#${teamId}` },
      });
    }
    return apiResponse.sendResponse(res, 200, messages.success.team.rosterMemberUpdated, member);
  } catch (err) {
    next(err);
  }
}

async function removeRosterMember(req: Request, res: Response, next: NextFunction) {
  try {
    const { seasonId } = (req.validatedBody ?? req.body) as { seasonId: number };
    const teamId = Number(req.params.teamId);
    const memberId = Number(req.params.memberId);
    const removedMember = await prisma.teamSeasonMember.findUnique({
      where: { id: memberId },
      select: { userId: true, team: { select: { name: true } } },
    });
    await teamsService.removeRosterMember(
      teamId,
      memberId,
      seasonId,
      adminActor(req.userId as number),
    );
    await notifyAdminEvent("roster.member_removed", {
      actorUserId: req.userId,
      entityId: teamId,
      metadata: { teamId, seasonId, memberId },
      params: { teamId, memberId },
    });
    if (removedMember) {
      await notifyUserEvent("roster.removed_from_team", {
        recipientUserIds: [removedMember.userId],
        actorUserId: req.userId,
        entityId: teamId,
        metadata: { teamId, seasonId },
        params: { teamName: removedMember.team.name },
      });
    }
    return apiResponse.sendResponse(res, 200, messages.success.team.rosterMemberRemoved);
  } catch (err) {
    next(err);
  }
}

export default {
  list,
  getById,
  create,
  update,
  remove,
  restore,
  getRoster,
  addRosterMember,
  updateRosterMember,
  removeRosterMember,
};
