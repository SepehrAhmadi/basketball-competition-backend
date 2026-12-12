import type { Request, Response, NextFunction } from "express";
import organizationsAdminService from "./organizations.admin.service.ts";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";
import { getOrganizationManagerUserIds } from "../../notifications/lib/notification.recipients.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as {
      page: number;
      pageSize: number;
      search?: string;
      status?: "ACTIVE" | "INACTIVE" | "DELETED" | "ALL";
    };
    const result = await organizationsAdminService.adminListOrganizations(query);
    return apiResponse.sendResponse(res, 200, messages.success.organization.list, result);
  } catch (err) {
    next(err);
  }
}

async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const organization = await organizationsAdminService.adminGetOrganizationById(
      Number(req.params.id),
    );
    return apiResponse.sendResponse(res, 200, messages.success.organization.found, organization);
  } catch (err) {
    next(err);
  }
}

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name: string;
      description?: string;
      city?: string;
      phone?: string;
      email?: string;
      managerId: number;
      status?: "ACTIVE" | "INACTIVE";
    };
    const organization = await organizationsAdminService.adminCreateOrganization(input);
    await notifyAdminEvent("organization.created", {
      actorUserId: req.userId,
      entityId: organization.id,
      params: { name: organization.name },
    });
    await notifyUserEvent("organization.manager_assigned", {
      recipientUserIds: [input.managerId],
      actorUserId: req.userId,
      entityId: organization.id,
      params: { orgName: organization.name },
    });
    return apiResponse.sendResponse(res, 201, messages.success.organization.created, organization);
  } catch (err) {
    next(err);
  }
}

async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      name?: string;
      description?: string;
      city?: string;
      phone?: string;
      email?: string;
      managerId?: number;
      status?: "ACTIVE" | "INACTIVE";
    };
    const organization = await organizationsAdminService.adminUpdateOrganization(
      Number(req.params.id),
      input,
    );
    await notifyAdminEvent("organization.updated", {
      actorUserId: req.userId,
      entityId: organization.id,
      params: { name: organization.name },
    });
    const managerIds = await getOrganizationManagerUserIds([organization.id]);
    await notifyUserEvent("organization.updated", {
      recipientUserIds: managerIds,
      actorUserId: req.userId,
      entityId: organization.id,
      params: { orgName: organization.name },
    });
    return apiResponse.sendResponse(res, 200, messages.success.organization.updated, organization);
  } catch (err) {
    next(err);
  }
}

async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = Number(req.params.id);
    await organizationsAdminService.adminDeleteOrganization(orgId);
    await notifyAdminEvent("organization.deleted", {
      actorUserId: req.userId,
      entityId: orgId,
      params: { orgId },
    });
    return apiResponse.sendResponse(res, 200, messages.success.organization.deleted);
  } catch (err) {
    next(err);
  }
}

async function restore(req: Request, res: Response, next: NextFunction) {
  try {
    const organization = await organizationsAdminService.adminRestoreOrganization(
      Number(req.params.id),
    );
    await notifyAdminEvent("organization.restored", {
      actorUserId: req.userId,
      entityId: organization.id,
      params: { name: organization.name },
    });
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.organization.restored,
      organization,
    );
  } catch (err) {
    next(err);
  }
}

export default { list, getById, create, update, remove, restore };
