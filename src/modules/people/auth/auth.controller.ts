import type { Request, Response, NextFunction } from "express";
import authService from "./auth.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import { disconnectUserSockets } from "../../../realtime/socket.server.ts";
import { notifyUserEvent } from "../../notifications/lib/notification.dispatcher.ts";
import {
  getClearRefreshCookieOptions,
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from "./lib/auth.cookies.ts";

function getClientMeta(req: Request) {
  return {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  };
}

async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.register(req.validatedBody ?? req.body);
    return apiResponse.sendResponse(res, 201, messages.success.auth.accountCreated, { id: user.id });
  } catch (err) {
    next(err);
  }
}

async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { user, roles, adminLevel, permissions, accessToken, refreshToken } =
      await authService.login(req.body, getClientMeta(req));
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loginSuccessful, {
      accessToken,
      user: { id: user.id, fullName: user.fullName, roles, adminLevel, permissions },
    });
  } catch (err) {
    next(err);
  }
}

async function adminLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const { user, roles, adminLevel, permissions, accessToken, refreshToken } =
      await authService.adminLogin(req.body, getClientMeta(req));
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loginSuccessful, {
      accessToken,
      user: { id: user.id, fullName: user.fullName, roles, adminLevel, permissions },
    });
  } catch (err) {
    next(err);
  }
}

async function requestOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await authService.requestOtp(
      req.validatedBody ?? req.body,
      getClientMeta(req),
    );
    return apiResponse.sendResponse(res, 200, messages.success.auth.otpSent, data);
  } catch (err) {
    next(err);
  }
}

async function verifyOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await authService.verifyOtp(
      req.validatedBody ?? req.body,
      getClientMeta(req),
    );
    return apiResponse.sendResponse(res, 200, messages.success.auth.otpVerified, data);
  } catch (err) {
    next(err);
  }
}

async function loginWithOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const { user, roles, adminLevel, permissions, accessToken, refreshToken } =
      await authService.loginWithOtp(
        req.validatedBody ?? req.body,
        getClientMeta(req),
      );
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loginSuccessful, {
      accessToken,
      user: { id: user.id, fullName: user.fullName, roles, adminLevel, permissions },
    });
  } catch (err) {
    next(err);
  }
}

async function adminLoginWithOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const { user, roles, adminLevel, permissions, accessToken, refreshToken } =
      await authService.adminLoginWithOtp(
        req.validatedBody ?? req.body,
        getClientMeta(req),
      );
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loginSuccessful, {
      accessToken,
      user: { id: user.id, fullName: user.fullName, roles, adminLevel, permissions },
    });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = await authService.resetPassword(
      req.validatedBody ?? req.body,
    );
    await notifyUserEvent("user.password_reset", {
      recipientUserIds: [userId],
      actorUserId: userId,
      entityId: userId,
      params: {},
    });
    await disconnectUserSockets(userId);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.passwordReset);
  } catch (err) {
    next(err);
  }
}

async function refreshToken(req: Request, res: Response, next: NextFunction) {
  try {
    const { accessToken, refreshToken: newRefreshToken } =
      await authService.refreshAccessToken(
        req.cookies?.[REFRESH_COOKIE_NAME],
        getClientMeta(req),
      );
    if (newRefreshToken) {
      res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions());
    }
    return apiResponse.sendResponse(res, 200, messages.success.auth.tokenRefreshed, { accessToken });
  } catch (err) {
    next(err);
  }
}

async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.logout(req.cookies?.[REFRESH_COOKIE_NAME]);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loggedOut);
  } catch (err) {
    next(err);
  }
}

async function logoutAll(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.userId as number;
    const data = await authService.logoutAll(userId);
    await disconnectUserSockets(userId);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.loggedOutAll, data);
  } catch (err) {
    next(err);
  }
}

async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.userId as number;
    const currentSessionId = await authService.resolveCurrentSessionId(
      userId,
      req.sessionId,
      req.cookies?.[REFRESH_COOKIE_NAME],
    );
    const data = await authService.listSessions(userId, currentSessionId);
    return apiResponse.sendResponse(res, 200, messages.success.auth.sessionsFetched, data);
  } catch (err) {
    next(err);
  }
}

async function revokeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.userId as number;
    const { sessionId } = (req.validatedParams ?? req.params) as { sessionId: number };
    const currentSessionId = await authService.resolveCurrentSessionId(
      userId,
      req.sessionId,
      req.cookies?.[REFRESH_COOKIE_NAME],
    );
    const data = await authService.revokeSession(userId, sessionId, currentSessionId);
    if (data.revokedCurrent) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    }
    return apiResponse.sendResponse(res, 200, messages.success.auth.sessionRevoked, data);
  } catch (err) {
    next(err);
  }
}

async function deleteAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.userId as number;
    await authService.deleteOwnAccount(userId);
    await disconnectUserSockets(userId);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearRefreshCookieOptions());
    return apiResponse.sendResponse(res, 200, messages.success.auth.accountDeleted);
  } catch (err) {
    next(err);
  }
}

export default {
  register,
  login,
  adminLogin,
  requestOtp,
  verifyOtp,
  loginWithOtp,
  adminLoginWithOtp,
  resetPassword,
  refreshToken,
  logout,
  logoutAll,
  listSessions,
  revokeSession,
  deleteAccount,
};
