import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../language/message.ts";
import apiResponse from "../../../../utils/apiResponse.ts";
import {
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../../notifications/lib/notification.dispatcher.ts";
import {
  getOrganizationManagerUserIds,
  getTeamManagerAndHeadCoachUserIds,
} from "../../../notifications/lib/notification.recipients.ts";
import type { AdminRegistrationRequestsQuery } from "../admin/league-registration-requests.admin.service.ts";
import leagueRegistrationRequestsOrganizerService from "./league-registration-requests.organizer.service.ts";

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ??
      req.query) as AdminRegistrationRequestsQuery;
    const result =
      await leagueRegistrationRequestsOrganizerService.listRequests(
        req.organizerContext!.organizerId,
        query,
      );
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

async function summary(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueRegistrationRequestsOrganizerService.getSummary(
      req.organizerContext!.organizerId,
    );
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
      await leagueRegistrationRequestsOrganizerService.approveRequest(
        req.organizerContext!.organizerId,
        requestId,
        req.userId!,
      );

    const recipientUserIds = await getTeamManagerAndHeadCoachUserIds(
      notifyMeta.teamId,
      notifyMeta.organizationId,
    );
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
      notifyOrganizerEvent(
        req.organizerContext!.organizerId,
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
      await leagueRegistrationRequestsOrganizerService.rejectRequest(
        req.organizerContext!.organizerId,
        requestId,
        input,
        req.userId!,
      );

    const recipientUserIds = await getOrganizationManagerUserIds([
      notifyMeta.organizationId,
    ]);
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
      notifyOrganizerEvent(
        req.organizerContext!.organizerId,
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
    const organizerId = req.organizerContext!.organizerId;
    const requestId = Number(req.params.requestId);
    const { item, notifyMeta } =
      await leagueRegistrationRequestsOrganizerService.cancelInvite(
        organizerId,
        requestId,
        req.userId!,
      );

    await notifyOrganizerEvent(organizerId, "league_invite.canceled", {
      actorUserId: req.userId,
      entityId: notifyMeta.requestId,
      metadata: {
        requestId: notifyMeta.requestId,
        editionId: notifyMeta.editionId,
        teamId: notifyMeta.teamId,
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
