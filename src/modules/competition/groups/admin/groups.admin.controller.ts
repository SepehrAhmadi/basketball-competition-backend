import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import groupsAdminService from "./groups.admin.service.ts";
import { notifyAdminEvent } from "../../../notifications/lib/notification.dispatcher.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await groupsAdminService.listGroups(
      Number(req.params.editionId),
    );
    return apiResponse.sendResponse(res, 200, messages.success.group.list, data);
  } catch (error) {
    next(error);
  }
}

async function listUnassigned(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as {
      page: number;
      pageSize: number;
      search?: string;
    };
    const data = await groupsAdminService.listUnassignedTeams(
      Number(req.params.editionId),
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.group.unassignedList,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      qualifiersOverride?: number | null;
    };
    const editionId = Number(req.params.editionId);
    const data = await groupsAdminService.createGroup(editionId, input);
    await notifyAdminEvent("group.created", {
      actorUserId: req.userId,
      entityId: data.id,
      metadata: { editionId, groupId: data.id },
      params: { name: data.name, editionId },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.group.created,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name?: string;
      qualifiersOverride?: number | null;
    };
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const data = await groupsAdminService.updateGroup(editionId, groupId, input);
    await notifyAdminEvent("group.updated", {
      actorUserId: req.userId,
      entityId: groupId,
      metadata: { editionId, groupId },
      params: { name: data.name, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.group.updated,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const data = await groupsAdminService.deleteGroup(editionId, groupId);
    await notifyAdminEvent("group.deleted", {
      actorUserId: req.userId,
      entityId: groupId,
      metadata: { editionId, groupId },
      params: { groupId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.group.deleted,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function assign(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const data = await groupsAdminService.assignTeam(
      editionId,
      groupId,
      leagueTeamId,
    );
    await notifyAdminEvent("group.team_assigned", {
      actorUserId: req.userId,
      entityId: groupId,
      metadata: { editionId, groupId, leagueTeamId },
      params: { leagueTeamId, groupId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.group.teamAssigned,
      data,
    );
  } catch (error) {
    next(error);
  }
}

async function unassign(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const data = await groupsAdminService.removeTeam(
      editionId,
      groupId,
      leagueTeamId,
    );
    await notifyAdminEvent("group.team_removed", {
      actorUserId: req.userId,
      entityId: groupId,
      metadata: { editionId, groupId, leagueTeamId },
      params: { leagueTeamId, groupId, editionId },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.group.teamRemoved,
      data,
    );
  } catch (error) {
    next(error);
  }
}

export default { list, listUnassigned, create, update, remove, assign, unassign };
