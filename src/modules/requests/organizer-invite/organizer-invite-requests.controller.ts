import type { Request, Response, NextFunction } from "express";
import organizerInviteRequestsService, {
  type CreateOrganizerInviteInput,
  type ListOrganizerInvitesQuery,
} from "./organizer-invite-requests.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.validatedBody as CreateOrganizerInviteInput;
    const result = await organizerInviteRequestsService.createInvite(
      req.organizerContext!,
      req.userId as number,
      input,
    );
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
    const { id } = req.validatedParams as { id: number };
    const result = await organizerInviteRequestsService.cancelInvite(
      req.organizerContext!,
      id,
    );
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
