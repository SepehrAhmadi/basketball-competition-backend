import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import prisma from "../../../config/db.config.ts";
import {
  notifyAdminEvent,
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";
import { getTeamStakeholderUserIds } from "../../notifications/lib/notification.recipients.ts";
import leagueRegistrationRequestsService, {
  type CreateLeagueRegistrationRequestInput,
} from "./league-registration-requests.service.ts";

async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const input = (req.validatedBody ??
      req.body) as CreateLeagueRegistrationRequestInput;
    const { item, notifyMeta } =
      await leagueRegistrationRequestsService.createRequest(
        editionId,
        input,
        req.actor!,
      );

    await Promise.all([
      notifyAdminEvent("league_registration.requested", {
        actorUserId: req.userId,
        entityId: notifyMeta.requestId,
        metadata: {
          requestId: notifyMeta.requestId,
          editionId: notifyMeta.editionId,
          seriesId: notifyMeta.seriesId,
          seasonId: notifyMeta.seasonId,
          teamId: notifyMeta.teamId,
          organizationId: notifyMeta.organizationId,
        },
        params: {
          teamName: notifyMeta.teamName,
          leagueName: notifyMeta.leagueName,
        },
      }),
      notifyOrganizerEvent(
        notifyMeta.organizerId,
        "league_registration.requested",
        {
          actorUserId: req.userId,
          entityId: notifyMeta.requestId,
          metadata: {
            requestId: notifyMeta.requestId,
            editionId: notifyMeta.editionId,
            seriesId: notifyMeta.seriesId,
            seasonId: notifyMeta.seasonId,
            teamId: notifyMeta.teamId,
            organizationId: notifyMeta.organizationId,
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
      201,
      messages.success.leagueRegistrationRequest.created,
      item,
    );
  } catch (err) {
    next(err);
  }
}

async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const result = await leagueRegistrationRequestsService.listMyEditionRequests(
      editionId,
      req.actor!,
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

async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const editionId = req.params.editionId
      ? Number(req.params.editionId)
      : undefined;
    const result = await leagueRegistrationRequestsService.cancelRequest(
      requestId,
      req.actor!,
      editionId,
    );
    const edRow = await prisma.leagueEdition.findUnique({
      where: { id: result.edition.id },
      select: { organizerId: true },
    });
    if (edRow) {
      await notifyOrganizerEvent(
        edRow.organizerId,
        "league_registration.canceled",
        {
          actorUserId: req.userId,
          entityId: result.id,
          metadata: {
            requestId: result.id,
            editionId: result.edition.id,
            teamId: result.team.id,
          },
          params: {
            teamName: result.team.name,
            leagueName: result.edition.series.name,
          },
        },
      );
    }
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.canceled,
      result,
    );
  } catch (err) {
    next(err);
  }
}

async function accept(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const editionId = req.params.editionId
      ? Number(req.params.editionId)
      : undefined;
    const { item, notifyMeta } =
      await leagueRegistrationRequestsService.acceptInvite(
        requestId,
        req.actor!,
        editionId,
      );

    await Promise.all([
      notifyAdminEvent("league_invite.accepted", {
        actorUserId: req.userId,
        entityId: notifyMeta.requestId,
        metadata: {
          requestId: notifyMeta.requestId,
          editionId: notifyMeta.editionId,
          teamId: notifyMeta.teamId,
          leagueTeamId: notifyMeta.leagueTeamId,
          organizationId: notifyMeta.organizationId,
          direction: "ORGANIZER_INVITE",
        },
        params: {
          teamName: notifyMeta.teamName,
          leagueName: notifyMeta.leagueName,
        },
      }),
      ...(notifyMeta.organizerId !== null
        ? [
            notifyOrganizerEvent(
              notifyMeta.organizerId,
              "league_invite.accepted",
              {
                actorUserId: req.userId,
                entityId: notifyMeta.requestId,
                metadata: {
                  requestId: notifyMeta.requestId,
                  editionId: notifyMeta.editionId,
                  teamId: notifyMeta.teamId,
                  leagueTeamId: notifyMeta.leagueTeamId,
                  organizationId: notifyMeta.organizationId,
                  direction: "ORGANIZER_INVITE",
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

    const teamStakeholders = await getTeamStakeholderUserIds(notifyMeta.teamId);
    await notifyUserEvent("league_team.registered", {
      recipientUserIds: teamStakeholders.userIds,
      actorUserId: req.userId,
      entityId: notifyMeta.editionId,
      metadata: {
        editionId: notifyMeta.editionId,
        teamId: notifyMeta.teamId,
        leagueTeamId: notifyMeta.leagueTeamId,
      },
      params: {
        teamName: notifyMeta.teamName,
        leagueName: notifyMeta.leagueName,
      },
    });

    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRegistrationRequest.inviteAccepted,
      item,
    );
  } catch (err) {
    next(err);
  }
}

async function reject(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = Number(req.params.requestId);
    const editionId = req.params.editionId
      ? Number(req.params.editionId)
      : undefined;
    const input = (req.validatedBody ?? req.body ?? {}) as {
      responseNote?: string;
    };
    const { item, notifyMeta } =
      await leagueRegistrationRequestsService.rejectInvite(
        requestId,
        input,
        req.actor!,
        editionId,
      );

    await Promise.all([
      notifyAdminEvent("league_invite.rejected", {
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
          responseNote: notifyMeta.responseNote,
        },
      }),
      ...(notifyMeta.organizerId !== null
        ? [
            notifyOrganizerEvent(
              notifyMeta.organizerId,
              "league_invite.rejected",
              {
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
      messages.success.leagueRegistrationRequest.inviteRejected,
      item,
    );
  } catch (err) {
    next(err);
  }
}

export default {
  create,
  listMine,
  cancel,
  accept,
  reject,
};
