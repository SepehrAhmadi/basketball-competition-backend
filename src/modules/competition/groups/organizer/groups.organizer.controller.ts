import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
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
    const data = await groupsOrganizerService.createGroup(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "group.created", ...)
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
    const data = await groupsOrganizerService.updateGroup(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      Number(req.params.groupId),
      input,
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "group.updated", ...)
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
    const data = await groupsOrganizerService.deleteGroup(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      Number(req.params.groupId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "group.deleted", ...)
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
    const data = await groupsOrganizerService.assignTeam(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      Number(req.params.groupId),
      Number(req.params.leagueTeamId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "group.team_assigned", ...)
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
    const data = await groupsOrganizerService.removeTeam(
      req.organizerContext!.organizerId,
      Number(req.params.editionId),
      Number(req.params.groupId),
      Number(req.params.leagueTeamId),
    );
    // TODO(F2.4): notifyOrganizerEvent(organizerId, "group.team_removed", ...)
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
