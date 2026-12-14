import type { Request, Response, NextFunction } from "express";
import teamsService from "./teams.service.ts";
import { messages } from "../../language/message.ts";
import apiResponse from "../../utils/apiResponse.ts";
import AppError from "../../utils/appError.ts";
import prisma from "../../config/db.config.ts";
import { notifyUserEvent } from "../notifications/lib/notification.dispatcher.ts";
import { getOrganizationManagerUserIds } from "../notifications/lib/notification.recipients.ts";

async function listTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      organizationId?: number;
      ageCategoryId?: number;
    };

    const result = await teamsService.listTeams(query, req.actor!);
    return apiResponse.sendResponse(res, 200, messages.success.team.list, result);
  } catch (err) {
    next(err);
  }
}

async function getTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await teamsService.getTeamById(Number(req.params.teamId), req.actor!);
    return apiResponse.sendResponse(res, 200, messages.success.team.found, team);
  } catch (err) {
    next(err);
  }
}

async function createTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      organizationId: number;
      ageCategoryId?: number | null;
      name: string;
      foundedDate?: string;
    };
    const team = await teamsService.createTeam(input, req.actor!, req.file);
    return apiResponse.sendResponse(res, 201, messages.success.team.created, team);
  } catch (err) {
    next(err);
  }
}

async function updateTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      organizationId?: number;
      ageCategoryId?: number | null;
      name?: string;
      foundedDate?: string;
      removeLogo?: boolean;
    };
    const team = await teamsService.updateTeam(Number(req.params.teamId), input, req.actor!, req.file);
    return apiResponse.sendResponse(res, 200, messages.success.team.updated, team);
  } catch (err) {
    next(err);
  }
}

async function deleteTeam(req: Request, res: Response, next: NextFunction) {
  try {
    await teamsService.deleteTeam(Number(req.params.teamId), req.actor!);
    return apiResponse.sendResponse(res, 200, messages.success.team.deleted);
  } catch (err) {
    next(err);
  }
}

async function updateLogo(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      throw new AppError(400, "Logo file is required");
    }
    const team = await teamsService.updateLogo(Number(req.params.teamId), req.file, req.actor!);
    return apiResponse.sendResponse(res, 200, messages.success.team.logoUpdated, team);
  } catch (err) {
    next(err);
  }
}

async function getRoster(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      seasonId?: number;
      role?: "COACH" | "PLAYER";
      page: number;
      pageSize: number;
    };
    const result = await teamsService.getRoster(Number(req.params.teamId), query, req.actor!);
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
    const member = await teamsService.addRosterMember(teamId, input, req.actor!);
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
      req.actor!,
    );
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
    await teamsService.removeRosterMember(teamId, memberId, seasonId, req.actor!);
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

async function leaveRosterMember(req: Request, res: Response, next: NextFunction) {
  try {
    const { seasonId } = (req.validatedBody ?? req.body) as { seasonId: number };
    const teamId = Number(req.params.teamId);
    const memberId = Number(req.params.memberId);

    const result = await teamsService.leaveRosterMember(
      teamId,
      memberId,
      seasonId,
      req.actor!,
    );

    const managerIds = await getOrganizationManagerUserIds([result.organizationId]);
    let headCoachIds: number[] = [];
    if (result.member.role === "PLAYER") {
      const headCoach = await prisma.teamSeasonMember.findFirst({
        where: {
          teamId,
          seasonId,
          role: "COACH",
          isHeadCoach: true,
          status: "ACTIVE",
        },
        select: { userId: true },
      });
      if (headCoach) {
        headCoachIds = [headCoach.userId];
      }
    }

    const recipients = [...new Set([...managerIds, ...headCoachIds])].filter(
      (id) => id !== req.userId,
    );
    if (recipients.length > 0) {
      await notifyUserEvent("roster.member_left", {
        recipientUserIds: recipients,
        actorUserId: req.userId,
        entityId: teamId,
        metadata: { teamId, seasonId, role: result.member.role },
        params: {
          userName: result.userName,
          teamName: result.teamName,
          role: result.member.role,
          isHeadCoach: result.member.isHeadCoach,
        },
      });
    }

    return apiResponse.sendResponse(
      res,
      200,
      messages.success.team.rosterMemberLeft,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  listTeams,
  getTeam,
  createTeam,
  updateTeam,
  deleteTeam,
  updateLogo,
  getRoster,
  addRosterMember,
  updateRosterMember,
  removeRosterMember,
  leaveRosterMember,
};
