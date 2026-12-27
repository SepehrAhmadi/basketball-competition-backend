import type { Request, Response, NextFunction } from "express";
import type { OrganizerMemberStatus } from "../../../prisma/generated/prisma/enums.ts";
import organizerMembersService, {
  type ListOrganizerMembersQuery,
} from "./organizer-members.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as ListOrganizerMembersQuery;
    const result = await organizerMembersService.listMembers(
      req.organizerContext!,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.list,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    const result = await organizerMembersService.getMemberById(
      req.organizerContext!,
      id,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.found,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function replaceRoles(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    const { roleIds } = req.validatedBody as { roleIds: number[] };
    const result = await organizerMembersService.replaceMemberRoles(
      req.organizerContext!,
      id,
      roleIds,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.rolesUpdated,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    const { status } = req.validatedBody as { status: OrganizerMemberStatus };
    const result = await organizerMembersService.updateMemberStatus(
      req.organizerContext!,
      id,
      status,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.statusUpdated,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    await organizerMembersService.removeMember(req.organizerContext!, id);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.removed,
    );
  } catch (err) {
    next(err);
  }
}

async function leave(req: Request, res: Response, next: NextFunction) {
  try {
    await organizerMembersService.leaveOrganizer(req.organizerContext!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.left,
    );
  } catch (err) {
    next(err);
  }
}

async function transferOwnership(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = req.validatedParams as { id: number };
    const body = (req.validatedBody ?? {}) as {
      previousOwnerRoleIds?: number[];
    };
    const result = await organizerMembersService.transferOwnership(
      req.organizerContext!,
      id,
      body.previousOwnerRoleIds,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerMember.ownershipTransferred,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  list,
  getById,
  replaceRoles,
  updateStatus,
  remove,
  leave,
  transferOwnership,
};
