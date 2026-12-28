import type { Request, Response, NextFunction } from "express";
import organizerInviteRequestsService, {
  type CreateOrganizerInviteInput,
  type ListOrganizerInvitesQuery,
} from "./organizer-invite-requests.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import {
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const ctx = req.organizerContext!;
    const input = req.validatedBody as CreateOrganizerInviteInput;
    const result = await organizerInviteRequestsService.createInvite(
      ctx,
      req.userId as number,
      input,
    );
    const roleNames = result.roles.map((r) => r.name);
    await Promise.all([
      notifyOrganizerEvent(ctx.organizerId, "organizer_invite.sent", {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          inviteId: result.id,
          organizerId: ctx.organizerId,
          targetUserId: result.targetUser.id,
        },
        params: {
          userName: result.targetUser.fullName,
          roleNames,
        },
      }),
      notifyUserEvent("organizer_invite.received", {
        recipientUserIds: [result.targetUser.id],
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          inviteId: result.id,
          organizerId: ctx.organizerId,
          route: "/profile?tab=requests",
        },
        params: {
          organizerName: result.organizer.name,
          roleNames,
        },
      }),
    ]);
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.organizerInvite.created,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function listForOrganizer(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = req.validatedQuery as ListOrganizerInvitesQuery;
    const result = await organizerInviteRequestsService.listOrganizerInvites(
      req.organizerContext!,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerInvite.list,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const ctx = req.organizerContext!;
    const { id } = req.validatedParams as { id: number };
    const result = await organizerInviteRequestsService.cancelInvite(ctx, id);
    await Promise.all([
      notifyOrganizerEvent(ctx.organizerId, "organizer_invite.canceled", {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          inviteId: result.id,
          organizerId: ctx.organizerId,
          targetUserId: result.targetUser.id,
        },
        params: {
          userName: result.targetUser.fullName,
        },
      }),
      notifyUserEvent("organizer_invite.canceled", {
        recipientUserIds: [result.targetUser.id],
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          inviteId: result.id,
          organizerId: ctx.organizerId,
          route: "/profile?tab=requests",
        },
        params: {
          organizerName: result.organizer.name,
        },
      }),
    ]);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerInvite.canceled,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function accept(req: Request, res: Response, next: NextFunction) {
  try {
    const { requestId } = req.validatedParams as { requestId: number };
    const result = await organizerInviteRequestsService.acceptInvite(
      requestId,
      req.userId as number,
    );
    await notifyOrganizerEvent(
      result.request.organizer.id,
      "organizer_invite.accepted",
      {
        actorUserId: req.userId,
        entityId: result.request.id,
        metadata: {
          inviteId: result.request.id,
          organizerId: result.request.organizer.id,
          memberId: result.member.id,
        },
        params: {
          userName: result.request.targetUser.fullName,
        },
      },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerInvite.accepted,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    const { requestId } = req.validatedParams as { requestId: number };
    const body = (req.validatedBody ?? {}) as { responseNote?: string };
    const result = await organizerInviteRequestsService.rejectInvite(
      requestId,
      req.userId as number,
      body.responseNote,
    );
    await notifyOrganizerEvent(
      result.organizer.id,
      "organizer_invite.rejected",
      {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          inviteId: result.id,
          organizerId: result.organizer.id,
        },
        params: {
          userName: result.targetUser.fullName,
          responseNote: result.responseNote,
        },
      },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerInvite.rejected,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  create,
  listForOrganizer,
  cancel,
  accept,
  reject,
};
