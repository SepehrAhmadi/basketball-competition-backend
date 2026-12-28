import type { Request, Response, NextFunction } from "express";
import prisma from "../../../config/db.config.ts";
import type { OrganizerMemberStatus } from "../../../prisma/generated/prisma/enums.ts";
import organizerMembersService, {
  type ListOrganizerMembersQuery,
} from "./organizer-members.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import {
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";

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
    const ctx = req.organizerContext!;
    const { id } = req.validatedParams as { id: number };
    const { roleIds } = req.validatedBody as { roleIds: number[] };
    const result = await organizerMembersService.replaceMemberRoles(
      ctx,
      id,
      roleIds,
    );
    const roleNames = result.roles.map((r) => r.name);
    await Promise.all([
      notifyOrganizerEvent(ctx.organizerId, "organizer_member.roles_updated", {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: result.id,
          userId: result.user.id,
        },
        params: {
          userName: result.user.fullName,
          roleNames,
        },
      }),
      notifyUserEvent("organizer_member.roles_updated", {
        recipientUserIds: [result.user.id],
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: result.id,
        },
        params: {
          organizerName: ctx.organizer.name,
          roleNames,
        },
      }),
    ]);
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
    const ctx = req.organizerContext!;
    const { id } = req.validatedParams as { id: number };
    const { status } = req.validatedBody as { status: OrganizerMemberStatus };
    const result = await organizerMembersService.updateMemberStatus(
      ctx,
      id,
      status,
    );
    await Promise.all([
      notifyOrganizerEvent(ctx.organizerId, "organizer_member.status_updated", {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: result.id,
          userId: result.user.id,
          status,
        },
        params: {
          userName: result.user.fullName,
          status,
        },
      }),
      notifyUserEvent("organizer_member.status_updated", {
        recipientUserIds: [result.user.id],
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: result.id,
          status,
        },
        params: {
          organizerName: ctx.organizer.name,
          status,
        },
      }),
    ]);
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
    const ctx = req.organizerContext!;
    const { id } = req.validatedParams as { id: number };
    const removed = await organizerMembersService.removeMember(ctx, id);
    await Promise.all([
      notifyOrganizerEvent(ctx.organizerId, "organizer_member.removed", {
        actorUserId: req.userId,
        entityId: removed.removedMemberId,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: removed.removedMemberId,
          userId: removed.removedUserId,
        },
        params: {
          userName: removed.removedUserName,
        },
      }),
      notifyUserEvent("organizer_member.removed", {
        recipientUserIds: [removed.removedUserId],
        actorUserId: req.userId,
        entityId: removed.removedMemberId,
        metadata: {
          organizerId: ctx.organizerId,
          memberId: removed.removedMemberId,
        },
        params: {
          organizerName: ctx.organizer.name,
        },
      }),
    ]);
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
    const ctx = req.organizerContext!;
    const userId = req.userId!;
    const actorUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });
    await organizerMembersService.leaveOrganizer(ctx, userId);
    await notifyOrganizerEvent(ctx.organizerId, "organizer_member.left", {
      actorUserId: userId,
      entityId: ctx.memberId,
      metadata: {
        organizerId: ctx.organizerId,
        memberId: ctx.memberId,
        userId,
      },
      params: {
        userName: actorUser?.fullName ?? `#${userId}`,
      },
    });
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
    const ctx = req.organizerContext!;
    const { id } = req.validatedParams as { id: number };
    const body = (req.validatedBody ?? {}) as {
      previousOwnerRoleIds?: number[];
    };
    const result = await organizerMembersService.transferOwnership(
      ctx,
      id,
      body.previousOwnerRoleIds,
    );
    await Promise.all([
      notifyOrganizerEvent(
        ctx.organizerId,
        "organizer_member.ownership_transferred",
        {
          actorUserId: req.userId,
          entityId: ctx.organizerId,
          metadata: {
            organizerId: ctx.organizerId,
            newOwnerUserId: result.newOwner.user.id,
            previousOwnerUserId: result.previousOwner.user.id,
          },
          params: {
            newOwnerName: result.newOwner.user.fullName,
          },
        },
      ),
      notifyUserEvent("organizer_member.ownership_transferred", {
        recipientUserIds: [result.newOwner.user.id],
        actorUserId: req.userId,
        entityId: ctx.organizerId,
        metadata: {
          organizerId: ctx.organizerId,
        },
        params: {
          organizerName: ctx.organizer.name,
        },
      }),
    ]);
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
