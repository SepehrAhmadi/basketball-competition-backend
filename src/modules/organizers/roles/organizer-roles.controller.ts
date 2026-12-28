import type { Request, Response, NextFunction } from "express";
import organizerRolesService, {
  type CreateOrganizerRoleInput,
  type ListOrganizerRolesQuery,
  type UpdateOrganizerRoleInput,
} from "./organizer-roles.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import { notifyOrganizerEvent } from "../../notifications/lib/notification.dispatcher.ts";

function getPermissionCatalog(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const catalog = organizerRolesService.getPermissionCatalog();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerRole.catalogFetched,
      catalog,
    );
  } catch (err) {
    next(err);
  }
}

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? {}) as ListOrganizerRolesQuery;
    const result = await organizerRolesService.listRoles(
      req.organizerContext!,
      query,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerRole.list,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    const result = await organizerRolesService.getRoleById(
      req.organizerContext!,
      id,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerRole.found,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = req.validatedBody as CreateOrganizerRoleInput;
    const result = await organizerRolesService.createRole(
      req.organizerContext!,
      input,
    );
    await notifyOrganizerEvent(
      req.organizerContext!.organizerId,
      "organizer_role.created",
      {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: req.organizerContext!.organizerId,
          roleId: result.id,
        },
        params: { roleName: result.name },
      },
    );
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.organizerRole.created,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    const input = req.validatedBody as UpdateOrganizerRoleInput;
    const result = await organizerRolesService.updateRole(
      req.organizerContext!,
      id,
      input,
    );
    await notifyOrganizerEvent(
      req.organizerContext!.organizerId,
      "organizer_role.updated",
      {
        actorUserId: req.userId,
        entityId: result.id,
        metadata: {
          organizerId: req.organizerContext!.organizerId,
          roleId: result.id,
        },
        params: { roleName: result.name },
      },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerRole.updated,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: number };
    await organizerRolesService.deleteRole(req.organizerContext!, id);
    await notifyOrganizerEvent(
      req.organizerContext!.organizerId,
      "organizer_role.deleted",
      {
        actorUserId: req.userId,
        entityId: id,
        metadata: {
          organizerId: req.organizerContext!.organizerId,
          roleId: id,
        },
        params: { roleId: id },
      },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organizerRole.deleted,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  getPermissionCatalog,
  list,
  getById,
  create,
  update,
  remove,
};
