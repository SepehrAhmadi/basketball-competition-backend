import type { Request, Response, NextFunction } from "express";
import adminUsersService from "./users.admin.service.ts";
import { applyProfileUpdate } from "../user.service.ts";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import type {
  ListUsersQuery,
  RestoreUserInput,
  UpdateUserByAdminInput,
} from "../user.types.ts";
import type { Permission } from "../../../../shared/permissions/legacy.permissions.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import { disconnectUserSockets } from "../../../../realtime/socket.server.ts";

async function createUser(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await adminUsersService.adminCreateUser(
      req.validatedBody ?? req.body,
    );
    await notifyAdminEvent("user.created", {
      actorUserId: req.userId,
      entityId: user.id,
      params: { fullName: user.fullName },
    });
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.auth.userCreated,
      { id: user.id },
    );
  } catch (err) {
    next(err);
  }
}

async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as ListUsersQuery;
    const result = await adminUsersService.listUsers(query, req.adminLevel ?? null);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.profileFetched,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getUserById(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    await adminUsersService.assertTargetAccessible(params.id, req.adminLevel ?? null);
    const profile = await adminUsersService.getAdminUserById(params.id);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.profileFetched,
      profile,
    );
  } catch (err) {
    next(err);
  }
}

async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    await adminUsersService.assertTargetAccessible(params.id, req.adminLevel ?? null);
    const input = (req.validatedBody ?? req.body) as UpdateUserByAdminInput;
    const profile = await applyProfileUpdate(params.id, input);
    await notifyAdminEvent("user.updated", {
      actorUserId: req.userId,
      entityId: params.id,
      params: { fullName: profile.fullName },
    });
    await notifyUserEvent("user.profile_updated", {
      recipientUserIds: [params.id],
      actorUserId: req.userId,
      entityId: params.id,
      params: {},
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.profileUpdated,
      profile,
    );
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    await adminUsersService.assertTargetAccessible(params.id, req.adminLevel ?? null);
    await adminUsersService.adminDeleteUser(params.id);
    await disconnectUserSockets(params.id);
    await notifyAdminEvent("user.deleted", {
      actorUserId: req.userId,
      entityId: params.id,
      params: { userId: params.id },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.userDeleted,
    );
  } catch (err) {
    next(err);
  }
}

async function restoreUser(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    await adminUsersService.assertTargetAccessible(params.id, req.adminLevel ?? null);
    const input = (req.validatedBody ?? req.body ?? {}) as RestoreUserInput;
    const profile = await adminUsersService.adminRestoreUser(params.id, input);
    await notifyAdminEvent("user.restored", {
      actorUserId: req.userId,
      entityId: params.id,
      params: { fullName: profile.fullName },
    });
    await notifyUserEvent("user.restored", {
      recipientUserIds: [params.id],
      actorUserId: req.userId,
      entityId: params.id,
      params: {},
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.userRestored,
      profile,
    );
  } catch (err) {
    next(err);
  }
}

async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    await adminUsersService.assertTargetAccessible(params.id, req.adminLevel ?? null);
    const input = (req.validatedBody ?? req.body) as { newPassword: string };
    await adminUsersService.resetUserPasswordByAdmin(
      params.id,
      input.newPassword,
    );
    await disconnectUserSockets(params.id);
    await notifyAdminEvent("user.password_reset", {
      actorUserId: req.userId,
      entityId: params.id,
      params: { userId: params.id },
    });
    await notifyUserEvent("user.password_reset", {
      recipientUserIds: [params.id],
      actorUserId: req.userId,
      entityId: params.id,
      params: {},
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.user.passwordChanged,
    );
  } catch (err) {
    next(err);
  }
}

async function setAdminStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    const input = (req.validatedBody ?? req.body) as { isAdmin: boolean };
    const user = await adminUsersService.setAdminStatus(params.id, input.isAdmin);
    await notifyAdminEvent("user.admin_status_updated", {
      actorUserId: req.userId,
      entityId: params.id,
      params: {
        label: user?.fullName ?? `#${params.id}`,
        isAdmin: input.isAdmin,
      },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.adminStatusUpdated,
      user,
    );
  } catch (err) {
    next(err);
  }
}

async function listPermissionCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    const catalog = adminUsersService.listPermissionCatalog();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.permissionCatalogFetched,
      catalog,
    );
  } catch (err) {
    next(err);
  }
}

async function getUserPermissions(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    const permissions = await adminUsersService.getUserPermissions(params.id);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.permissionsFetched,
      { permissions },
    );
  } catch (err) {
    next(err);
  }
}

async function replaceUserPermissions(req: Request, res: Response, next: NextFunction) {
  try {
    const params = (req.validatedParams ?? req.params) as { id: number };
    const input = (req.validatedBody ?? req.body) as { permissions: Permission[] };
    const permissions = await adminUsersService.replaceUserPermissions(
      params.id,
      input.permissions,
    );
    await notifyAdminEvent("user.permissions_updated", {
      actorUserId: req.userId,
      entityId: params.id,
      params: { userId: params.id },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.auth.permissionsUpdated,
      { permissions },
    );
  } catch (err) {
    next(err);
  }
}

export default {
  createUser,
  listUsers,
  getUserById,
  updateUser,
  deleteUser,
  restoreUser,
  resetPassword,
  setAdminStatus,
  listPermissionCatalog,
  getUserPermissions,
  replaceUserPermissions,
};

