import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../../notifications/lib/notification.dispatcher.ts";
import groupsOrganizerService from "./groups.organizer.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await groupsOrganizerService.listGroups(
      req.organizerContext!.organizerId,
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
    const data = await groupsOrganizerService.listUnassignedTeams(
      req.organizerContext!.organizerId,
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const data = await groupsOrganizerService.createGroup(
      organizerId,
      editionId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "group.created", {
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const data = await groupsOrganizerService.updateGroup(
      organizerId,
      editionId,
      groupId,
      input,
    );
    await notifyOrganizerEvent(organizerId, "group.updated", {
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const data = await groupsOrganizerService.deleteGroup(
      organizerId,
      editionId,
      groupId,
    );
    await notifyOrganizerEvent(organizerId, "group.deleted", {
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const data = await groupsOrganizerService.assignTeam(
      organizerId,
      editionId,
      groupId,
      leagueTeamId,
    );
    await notifyOrganizerEvent(organizerId, "group.team_assigned", {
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
    const organizerId = req.organizerContext!.organizerId;
    const editionId = Number(req.params.editionId);
    const groupId = Number(req.params.groupId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const data = await groupsOrganizerService.removeTeam(
      organizerId,
      editionId,
      groupId,
      leagueTeamId,
    );
    await notifyOrganizerEvent(organizerId, "group.team_removed", {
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
