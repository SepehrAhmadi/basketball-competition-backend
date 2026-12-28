import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import {
  notifyAdminEvent,
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import prisma from "../../../../config/db.config.ts";
import {
  getOrganizationManagerUserIds,
  getTeamManagerAndHeadCoachUserIds,
} from "../../../notifications/lib/notification.recipients.ts";
import leagueRegistrationRequestsAdminService, {
  type AdminRegistrationRequestsQuery,
} from "./league-registration-requests.admin.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ??
      req.query) as AdminRegistrationRequestsQuery;
    const result =
      await leagueRegistrationRequestsAdminService.listRequests(query);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.list,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function summary(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueRegistrationRequestsAdminService.getSummary();
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.summary,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const { item, notifyMeta } =
      await leagueRegistrationRequestsAdminService.approveRequest(
        requestId,
        req.userId!,
      );

    const recipientUserIds = await getTeamManagerAndHeadCoachUserIds(
      notifyMeta.teamId,
      notifyMeta.organizationId,
    );
    const edApprove = await prisma.leagueEdition.findUnique({
      where: { id: notifyMeta.editionId },
      select: { organizerId: true },
    });
    await Promise.all([
      notifyUserEvent("league_registration.approved", {
        recipientUserIds,
        actorUserId: req.userId,
        entityId: notifyMeta.requestId,
        metadata: {
          requestId: notifyMeta.requestId,
          editionId: notifyMeta.editionId,
          teamId: notifyMeta.teamId,
          leagueTeamId: notifyMeta.leagueTeamId,
          seriesId: item.edition.series.id,
        },
        params: {
          teamName: notifyMeta.teamName,
          leagueName: notifyMeta.leagueName,
        },
      }),
      ...(edApprove
        ? [
            notifyOrganizerEvent(
              edApprove.organizerId,
              "league_registration.approved",
              {
                actorUserId: req.userId,
                entityId: notifyMeta.requestId,
                metadata: {
                  requestId: notifyMeta.requestId,
                  editionId: notifyMeta.editionId,
                  teamId: notifyMeta.teamId,
                  leagueTeamId: notifyMeta.leagueTeamId,
                  seriesId: item.edition.series.id,
                },
                params: {
                  teamName: notifyMeta.teamName,
                  leagueName: notifyMeta.leagueName,
                },
              },
            ),
          ]
        : []),
    ]);

    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.approved,
      item,
    );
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
    const { item, notifyMeta } =
      await leagueRegistrationRequestsAdminService.rejectRequest(
        requestId,
        input,
        req.userId!,
      );

    const recipientUserIds = await getOrganizationManagerUserIds([
      notifyMeta.organizationId,
    ]);
    const edReject = await prisma.leagueEdition.findUnique({
      where: { id: notifyMeta.editionId },
      select: { organizerId: true },
    });
    await Promise.all([
      notifyUserEvent("league_registration.rejected", {
        recipientUserIds,
        actorUserId: req.userId,
        entityId: notifyMeta.requestId,
        metadata: {
          requestId: notifyMeta.requestId,
          editionId: notifyMeta.editionId,
          teamId: notifyMeta.teamId,
          seriesId: item.edition.series.id,
        },
        params: {
          teamName: notifyMeta.teamName,
          leagueName: notifyMeta.leagueName,
          responseNote: notifyMeta.responseNote,
        },
      }),
      ...(edReject
        ? [
            notifyOrganizerEvent(
              edReject.organizerId,
              "league_registration.rejected",
              {
                actorUserId: req.userId,
                entityId: notifyMeta.requestId,
                metadata: {
                  requestId: notifyMeta.requestId,
                  editionId: notifyMeta.editionId,
                  teamId: notifyMeta.teamId,
                  seriesId: item.edition.series.id,
                },
                params: {
                  teamName: notifyMeta.teamName,
                  leagueName: notifyMeta.leagueName,
                  responseNote: notifyMeta.responseNote,
                },
              },
            ),
          ]
        : []),
    ]);

    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.rejected,
      item,
    );
  } catch (err) {
    next(err);
  }
}

async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const { item, notifyMeta } =
      await leagueRegistrationRequestsAdminService.cancelInvite(
        requestId,
        req.userId!,
      );

    await notifyAdminEvent("league_invite.canceled", {
      actorUserId: req.userId,
      entityId: notifyMeta.requestId,
      metadata: {
        requestId: notifyMeta.requestId,
        editionId: notifyMeta.editionId,
        teamId: notifyMeta.teamId,
        organizationId: notifyMeta.organizationId,
        direction: "ORGANIZER_INVITE",
      },
      params: {
        teamName: notifyMeta.teamName,
        leagueName: notifyMeta.leagueName,
      },
    });

    const recipientUserIds = await getOrganizationManagerUserIds([
      notifyMeta.organizationId,
    ]);
    await notifyUserEvent("league_invite.canceled", {
      recipientUserIds,
      actorUserId: req.userId,
      entityId: notifyMeta.requestId,
      metadata: {
        requestId: notifyMeta.requestId,
        editionId: notifyMeta.editionId,
        teamId: notifyMeta.teamId,
        seriesId: item.edition.series.id,
        direction: "ORGANIZER_INVITE",
        route: "/profile?tab=requests",
      },
      params: {
        teamName: notifyMeta.teamName,
        leagueName: notifyMeta.leagueName,
      },
    });

    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.inviteCanceled,
      item,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  list,
  summary,
  approve,
  reject,
  cancel,
};
