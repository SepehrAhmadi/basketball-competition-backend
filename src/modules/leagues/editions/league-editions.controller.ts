import type { Request, Response, NextFunction } from "express";
import { messages } from "../../../language/message.ts";
import apiResponse from "../../../utils/apiResponse.ts";
import leagueEditionsService, {
  type MyLeagueEditionsQuery,
  type PublicLeagueEditionListQuery,
} from "./services/league-editions.service.ts";
import leagueTeamsService, {
  type EligibleTeamsQuery,
  type LeagueTeamsQuery,
} from "./services/league-teams.service.ts";
import leagueRosterService, {
  type MembersQuery,
} from "./services/league-roster.service.ts";
import type { CandidatesQuery } from "./lib/league-edition.candidates.ts";
import prisma from "../../../config/db.config.ts";
import {
  notifyAdminEvent,
  notifyOrganizerEvent,
  notifyUserEvent,
} from "../../notifications/lib/notification.dispatcher.ts";
import {
  getLeagueTeamLabel,
  getLeagueTeamsStakeholderUserIds,
  getTeamStakeholderUserIds,
  getUserIdsFromTeamMembers,
} from "../../notifications/lib/notification.recipients.ts";

async function listPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as PublicLeagueEditionListQuery;
    const result = await leagueEditionsService.listPublicLeagueEditions(query, req.actor!);
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.list,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const leagueEdition = await leagueEditionsService.getPublicLeagueEdition(
      Number(req.params.editionId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.found,
      leagueEdition,
    );
  } catch (error) {
    next(error);
  }
}

async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MyLeagueEditionsQuery;
    const result = await leagueEditionsService.listMyLeagueEditions(
      req.userId!,
      query,
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueEdition.myList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listMyTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueEditionsService.listMyTeams(
      Number(req.params.editionId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.myList,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function getTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await leagueEditionsService.getLeagueTeamDetail(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      req.actor!,
    );
    return apiResponse.sendResponse(
      res,
      200,
      messages.success.leagueTeam.found,
      result,
    );
  } catch (error) {
    next(error);
  }
}

async function listTeams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as LeagueTeamsQuery;
    const result = await leagueTeamsService.listLeagueTeams(
      Number(req.params.editionId),
      query,
      req.actor!,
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

async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as MembersQuery;
    const result = await leagueRosterService.listMembers(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      req.actor!,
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

async function listEligible(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as EligibleTeamsQuery;
    const result = await leagueTeamsService.listEligibleTeams(
      Number(req.params.editionId),
      query,
      req.actor!,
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
    const input = (req.validatedBody ?? req.body) as { teamId: number };
    const editionId = Number(req.params.editionId);
    const result = await leagueTeamsService.registerTeam(
      editionId,
      input.teamId,
      req.actor!,
    );
    const [teamStakeholders, label] = await Promise.all([
      getTeamStakeholderUserIds(input.teamId),
      getLeagueTeamLabel(result.id),
    ]);
    const teamName =
      label?.teamName ?? teamStakeholders.teamName ?? `#${input.teamId}`;
    const leagueName = label?.leagueName ?? `#${editionId}`;
    await Promise.all([
      notifyUserEvent("league_team.registered", {
        recipientUserIds: teamStakeholders.userIds,
        actorUserId: req.userId,
        entityId: editionId,
        metadata: { editionId, teamId: input.teamId, leagueTeamId: result.id },
        params: { teamName, leagueName },
      }),
      notifyAdminEvent("league_team.registered_by_manager", {
        actorUserId: req.userId,
        entityId: editionId,
        metadata: { editionId, teamId: input.teamId, leagueTeamId: result.id },
        params: { teamName, leagueName },
      }),
      ...(label?.organizerId
        ? [
            notifyOrganizerEvent(
              label.organizerId,
              "league_team.registered_by_manager",
              {
                actorUserId: req.userId,
                entityId: editionId,
                metadata: {
                  editionId,
                  teamId: input.teamId,
                  leagueTeamId: result.id,
                },
                params: { teamName, leagueName },
              },
            ),
          ]
        : []),
    ]);
    return apiResponse.sendResponse(
      res,
      201,
      messages.success.leagueTeam.registered,
      result,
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
      req.actor!,
    );
    if (prevLabel) {
      await Promise.all([
        notifyUserEvent("league_team.unregistered", {
          recipientUserIds: prevStakeholders,
          actorUserId: req.userId,
          entityId: editionId,
          metadata: { editionId, leagueTeamId },
          params: {
            teamName: prevLabel.teamName,
            leagueName: prevLabel.leagueName,
          },
        }),
        notifyOrganizerEvent(prevLabel.organizerId, "league_team.unregistered", {
          actorUserId: req.userId,
          entityId: editionId,
          metadata: { editionId, leagueTeamId },
          params: { leagueTeamId, editionId },
        }),
      ]);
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

async function listCandidates(req: Request, res: Response, next: NextFunction) {
  try {
    const query = (req.validatedQuery ?? req.query) as CandidatesQuery;
    const result = await leagueRosterService.listCandidates(
      Number(req.params.editionId),
      Number(req.params.leagueTeamId),
      query,
      req.actor!,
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
    const result = await leagueRosterService.addMembers(
      editionId,
      leagueTeamId,
      input.teamMemberIds,
      req.actor!,
    );
    const [addedUserIds, label] = await Promise.all([
      getUserIdsFromTeamMembers(input.teamMemberIds),
      getLeagueTeamLabel(leagueTeamId),
    ]);
    if (label) {
      await Promise.all([
        notifyUserEvent("league_roster.added", {
          recipientUserIds: addedUserIds,
          actorUserId: req.userId,
          entityId: editionId,
          metadata: { editionId, leagueTeamId },
          params: { teamName: label.teamName, leagueName: label.leagueName },
        }),
        notifyOrganizerEvent(label.organizerId, "league_roster.members_added", {
          actorUserId: req.userId,
          entityId: leagueTeamId,
          metadata: { editionId, leagueTeamId, count: result.length },
          params: { count: result.length, leagueTeamId, editionId },
        }),
      ]);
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
      req.actor!,
    );
    if (removedLeagueMember && label) {
      await Promise.all([
        notifyUserEvent("league_roster.removed", {
          recipientUserIds: [removedLeagueMember.userId],
          actorUserId: req.userId,
          entityId: editionId,
          metadata: { editionId, leagueTeamId },
          params: { teamName: label.teamName, leagueName: label.leagueName },
        }),
        notifyOrganizerEvent(label.organizerId, "league_roster.member_removed", {
          actorUserId: req.userId,
          entityId: leagueTeamId,
          metadata: { editionId, leagueTeamId, memberId },
          params: { memberId, leagueTeamId, editionId },
        }),
      ]);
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
  listPublic,
  getPublic,
  listMine,
  listMyTeams,
  getTeam,
  listTeams,
  listMembers,
  listEligible,
  register,
  unregister,
  listCandidates,
  addMembers,
  removeMember,
};
