import type { Request, Response, NextFunction } from "express";
import apiResponse from "../../../utils/apiResponse.ts";
import { messages } from "../../../language/message.ts";
import notificationsAdminService from "./notifications.admin.service.ts";
import type { ListNotificationsQuery } from "../notifications.validation.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as ListNotificationsQuery;
    const data = await notificationsAdminService.listAdminNotifications(
      req.userId!,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.notification.list,
      data,
    );
  } catch (err) {
    next(err);
  }
}

async function unreadCount(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsAdminService.getAdminUnreadCount(
      req.userId!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.notification.unreadCount,
      data,
    );
  } catch (err) {
    next(err);
  }
}

async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    const data = await notificationsAdminService.markAdminNotificationRead(
      req.userId!,
      id,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.notification.markedRead,
      data,
    );
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notificationsAdminService.markAllAdminNotificationsRead(
      req.userId!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.notification.markedAllRead,
      data,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  list,
  unreadCount,
  markRead,
  markAllRead,
};
