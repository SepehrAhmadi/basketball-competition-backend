import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../../../language/message.ts";
import apiResponse from "../../../../../utils/apiResponse.ts";
import { adminActor } from "../../../../../authz/actor.ts";
import leagueTeamsAdminService from "./league-teams.admin.service.ts";
import leagueTeamsService, {
  type EligibleTeamsQuery,
  type LeagueTeamsQuery,
} from "../../services/league-teams.service.ts";
import leagueRosterService, {
  type MembersQuery,
} from "../../services/league-roster.service.ts";
import type { CandidatesQuery } from "../../lib/league-edition.candidates.ts";
import {
  notifyAdminEvent,
  notifyUserEvent,
} from "../../../../notifications/lib/notification.dispatcher.ts";
import {
  getLeagueTeamLabel,
  getLeagueTeamsStakeholderUserIds,
  getOrganizationManagerUserIds,
  getTeamStakeholderUserIds,
  getUserIdsFromTeamMembers,
} from "../../../../notifications/lib/notification.recipients.ts";
import prisma from "../../../../../config/db.config.ts";

function asAdmin(req: Request) {
  return adminActor(req.userId!);
}

async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as LeagueTeamsQuery;
    const result = await leagueTeamsAdminService.listLeagueTeams(
      Number(req.params.editionId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listEligible(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as EligibleTeamsQuery;
    const result = await leagueTeamsService.listEligibleTeams(
      Number(req.params.editionId),
      query,
      asAdmin(req),
      { allowInactive: true },
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.eligibleList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      teamId: number;
      note?: string;
    };
    const editionId = Number(req.params.editionId);
    const result = await leagueTeamsAdminService.registerOrInviteTeam(
      editionId,
      input,
      asAdmin(req),
    );
    if (result.mode === "DIRECT") {
      await notifyAdminEvent("league_team.registered", {
        actorUserId: req.userId,
        entityId: editionId,
        metadata: {
          editionId,
          teamId: input.teamId,
          leagueTeamId: result.leagueTeam.id,
        },
        params: { teamId: input.teamId, editionId },
      });
      const [teamStakeholders, label] = await Promise.all([
        getTeamStakeholderUserIds(input.teamId),
        getLeagueTeamLabel(result.leagueTeam.id),
      ]);
      await notifyUserEvent("league_team.registered", {
        recipientUserIds: teamStakeholders.userIds,
        actorUserId: req.userId,
        entityId: editionId,
        metadata: {
          editionId,
          teamId: input.teamId,
          leagueTeamId: result.leagueTeam.id,
        },
        params: {
          teamName:
            label?.teamName ?? teamStakeholders.teamName ?? `#${input.teamId}`,
          leagueName: label?.leagueName ?? `#${editionId}`,
        },
      });
      return apiResponse.sendResponse(
        res,
        201,
        messages.success.leagueTeam.registered,
        result,
      );
    }

    const { notifyMeta } = result;
    await notifyAdminEvent("league_invite.sent", {
      actorUserId: req.userId,
      entityId: notifyMeta.requestId,
      metadata: {
        requestId: notifyMeta.requestId,
        editionId: notifyMeta.editionId,
        seriesId: notifyMeta.seriesId,
        teamId: notifyMeta.teamId,
        organizationId: notifyMeta.organizationId,
        direction: "ORGANIZER_INVITE",
      },
      params: {
        teamName: notifyMeta.teamName,
        leagueName: notifyMeta.leagueName,
      },
    });
    const managerIds = await getOrganizationManagerUserIds([
      notifyMeta.organizationId,
    ]);
    await notifyUserEvent("league_invite.received", {
      recipientUserIds: managerIds,
      actorUserId: req.userId,
      entityId: notifyMeta.requestId,
      metadata: {
        requestId: notifyMeta.requestId,
        editionId: notifyMeta.editionId,
        seriesId: notifyMeta.seriesId,
        teamId: notifyMeta.teamId,
        organizationId: notifyMeta.organizationId,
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
      201,
      messages.success.leagueRegistrationRequest.invited,
      { mode: result.mode, request: result.request },
    );
  } catch (error) {
    next(error);
  }
}

async function unregister(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const [prevStakeholders, prevLabel] = await Promise.all([
      getLeagueTeamsStakeholderUserIds([leagueTeamId]),
      getLeagueTeamLabel(leagueTeamId),
    ]);
    await leagueTeamsService.unregisterTeam(
      editionId,
      leagueTeamId,
      asAdmin(req),
      { allowInactive: true },
    );
    await notifyAdminEvent("league_team.unregistered", {
      actorUserId: req.userId,
      entityId: editionId,
      metadata: { editionId, leagueTeamId },
      params: { leagueTeamId, editionId },
    });
    if (prevLabel) {
      await notifyUserEvent("league_team.unregistered", {
        recipientUserIds: prevStakeholders,
        actorUserId: req.userId,
        entityId: editionId,
        metadata: { editionId, leagueTeamId },
        params: {
          teamName: prevLabel.teamName,
          leagueName: prevLabel.leagueName,
        },
      });
    }
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.removed,
    );
  } catch (error) {
    next(error);
  }
}

async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MembersQuery;
    const result = await leagueTeamsAdminService.listMembers(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listCandidates(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as CandidatesQuery;
    const result = await leagueTeamsAdminService.listCandidates(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      asAdmin(req),
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.candidates,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function addMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const input = (req.validatedBody ?? req.body) as {
      teamMemberIds: number[];
    };
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const result = await leagueTeamsAdminService.addMembers(
      editionId,
      leagueTeamId,
      input.teamMemberIds,
      asAdmin(req),
    );
    await notifyAdminEvent("league_roster.members_added", {
      actorUserId: req.userId,
      entityId: leagueTeamId,
      metadata: { editionId, leagueTeamId, count: input.teamMemberIds.length },
      params: { count: input.teamMemberIds.length, leagueTeamId, editionId },
    });
    const [addedUserIds, label] = await Promise.all([
      getUserIdsFromTeamMembers(input.teamMemberIds),
      getLeagueTeamLabel(leagueTeamId),
    ]);
    if (label) {
      await notifyUserEvent("league_roster.added", {
        recipientUserIds: addedUserIds,
        actorUserId: req.userId,
        entityId: editionId,
        metadata: { editionId, leagueTeamId },
        params: { teamName: label.teamName, leagueName: label.leagueName },
      });
    }
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueRoster.added,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const editionId = Number(req.params.editionId);
    const leagueTeamId = Number(req.params.leagueTeamId);
    const memberId = Number(req.params.memberId);
    const [removedLeagueMember, label] = await Promise.all([
      prisma.leagueTeamMember.findUnique({
        where: { id: memberId },
        select: { userId: true },
      }),
      getLeagueTeamLabel(leagueTeamId),
    ]);
    await leagueRosterService.removeMember(
      editionId,
      leagueTeamId,
      memberId,
      asAdmin(req),
      { allowInactive: true },
    );
    await notifyAdminEvent("league_roster.member_removed", {
      actorUserId: req.userId,
      entityId: leagueTeamId,
      metadata: { editionId, leagueTeamId, memberId },
      params: { memberId, leagueTeamId, editionId },
    });
    if (removedLeagueMember && label) {
      await notifyUserEvent("league_roster.removed", {
        recipientUserIds: [removedLeagueMember.userId],
        actorUserId: req.userId,
        entityId: editionId,
        metadata: { editionId, leagueTeamId },
        params: { teamName: label.teamName, leagueName: label.leagueName },
      });
    }
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueRoster.removed,
    );
  } catch (error) {
    next(error);
  }
}

export default {
  list,
  listEligible,
  register,
  unregister,
  listMembers,
  listCandidates,
  addMembers,
  removeMember,
};
