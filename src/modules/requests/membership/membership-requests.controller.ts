import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import membershipRequestsService, {
  type CreateMembershipRequestInput,
  type IncomingRequestsQuery,
  type SentRequestsQuery,
} from "./membership-requests.service.ts";

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as CreateMembershipRequestInput;
    const result = await membershipRequestsService.createRequest(input, req.actor!);
    const message =
      result.mode === "DIRECT"
        ? messages.success.membershipRequest.addedDirectly
        : messages.success.membershipRequest.created;
    return apiResponse.sendResponse(res, 201, message, result);
  } catch (err) {
    next(err);
  }
}

async function listIncoming(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as IncomingRequestsQuery;
    const result = await membershipRequestsService.listIncomingRequests(
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.incomingList,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function listSent(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as SentRequestsQuery;
    const result = await membershipRequestsService.listSentRequests(
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.sentList,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await membershipRequestsService.getSummary(req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.summary,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function accept(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const result = await membershipRequestsService.acceptRequest(
      requestId,
      req.actor!,
    );
    const message = result.jerseyCleared
      ? messages.success.membershipRequest.acceptedWithoutJersey
      : messages.success.membershipRequest.accepted;
    return apiResponse.sendResponse(res, 200, message, result);
  } catch (err) {
    next(err);
  }
}

async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const input = (req.validatedBody ?? req.body ?? {}) as {
      responseNote?: string;
    };
    const result = await membershipRequestsService.rejectRequest(
      requestId,
      input,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.rejected,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const result = await membershipRequestsService.cancelRequest(
      requestId,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.membershipRequest.canceled,
      result,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  create,
  listIncoming,
  listSent,
  getSummary,
  accept,
  reject,
  cancel,
};
