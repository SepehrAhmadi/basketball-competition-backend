import type { Request, Response, NextFunction } from "express";
import userService from "./user.service.ts";
import { messages } from "../../../language/message.ts";
import type { Role } from "../../../prisma/generated/prisma/enums.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import AppError from "../../../utils/appError.ts";
import type {
  ChangePasswordInput,
  UpdateProfileInput,
} from "./user.types.ts";
import { notifyUserEvent } from "../../notifications/lib/notification.dispatcher.ts";
import type { MyGamesQuery } from "./user.validation.ts";
import { disconnectUserSockets } from "../../../realtime/socket.server.ts";
import {
  getClearRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from "../auth/lib/auth.cookies.ts";

async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const profile = await userService.getOwnProfile(
      req.userId as number,
    );
    return apiResponse.sendResponse(res, 200, messages.success.user.profileFetched, profile);
  } catch (err) {
    next(err);
  }
}

async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as UpdateProfileInput;
    const profile = await userService.updateOwnProfile(
      req.userId as number,
      input,
    );
    await notifyUserEvent("user.profile_updated", {
      recipientUserIds: [req.userId as number],
      actorUserId: req.userId as number,
      entityId: req.userId as number,
      params: {},
    });
    return apiResponse.sendResponse(res, 200, messages.success.user.profileUpdated, profile);
  } catch (err) {
    next(err);
  }
}

async function uploadAvatar(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      throw new AppError(400, messages.error.user.avatarRequired);
    }
    const result = await userService.uploadOwnAvatar(
      req.userId as number,
      req.file,
    );
    return apiResponse.sendResponse(res, 200, messages.success.user.avatarUploaded, result);
  } catch (err) {
    next(err);
  }
}

async function removeAvatar(req: Request, res: Response, next: NextFunction) {
  try {
    await userService.removeOwnAvatar(req.userId as number);
    return apiResponse.sendResponse(res, 200, messages.success.user.avatarRemoved);
  } catch (err) {
    next(err);
  }
}

async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as ChangePasswordInput;
    await userService.changeOwnPassword(
      req.userId as number,
      input.currentPassword,
      input.newPassword,
    );
    await notifyUserEvent("user.password_changed", {
      recipientUserIds: [req.userId as number],
      actorUserId: req.userId as number,
      entityId: req.userId as number,
      params: {},
    });
    await disconnectUserSockets(req.userId as number);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.user.passwordChanged);
  } catch (err) {
    next(err);
  }
}

async function deleteMe(req: Request, res: Response, next: NextFunction) {
  try {
    await userService.deleteOwnAccount(req.userId as number);
    await disconnectUserSockets(req.userId as number);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.user.accountDeleted);
  } catch (err) {
    next(err);
  }
}

async function searchUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as {
      page: number;
      pageSize: number;
      role?: Role;
      query?: string;
      ageCategoryId?: number;
      seasonId?: number;
      onlyEligible?: boolean;
    };

    const result = await userService.searchUsers(query);
    return apiResponse.sendResponse(res, 200, "Users found", result);
  } catch (err) {
    next(err);
  }
}

async function getMyGames(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MyGamesQuery;
    const data = await userService.getMyGames(
      req.userId as number,
      req.actor!,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.game.myList,
      data,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  getMe,
  updateMe,
  uploadAvatar,
  removeAvatar,
  changePassword,
  deleteMe,
  searchUsers,
  getMyGames,
};
