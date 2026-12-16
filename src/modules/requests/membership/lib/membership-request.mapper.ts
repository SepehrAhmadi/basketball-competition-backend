import prisma from "../../../../config/db.config.ts";
import type { Actor } from "../../../../authz/actor.ts";
import { messages } from "../../../../language/message.ts";
import { makeAdvisory, type Advisory } from "../../../../shared/advisory.ts";
import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import { isSeasonEditable } from "../../../seasons/lib/season.rules.ts";
import {
  canCancelRequest,
  canRespondRequest,
} from "../membership-requests.policy.ts";
import { remainingDays } from "./membership-request.rules.ts";

const baseUrl = process.env.BASE_URL;

export type RequesterRoleLabel = "MANAGER" | "HEAD_COACH" | "COACH" | null;
export type RequestAdvisoryCode = "IN_OTHER_SEASON_TEAM";

export interface OtherSeasonTeamInfo {
  id: number;
  name: string;
}

export const membershipRequestInclude = {
  organization: { select: { id: true, name: true, logoUrl: true } },
  team: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      ageCategory: { select: { id: true, name: true } },
    },
  },
  season: { select: { id: true, name: true, isActive: true, endDate: true } },
  targetUser: {
    select: { id: true, fullName: true, phone: true, avatarUrl: true },
  },
  requestedBy: {
    select: { id: true, fullName: true, avatarUrl: true },
  },
  respondedBy: {
    select: { id: true, fullName: true },
  },
} as const;

export interface MembershipRequestRow {
  id: number;
  kind: "TEAM_INVITE";
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELED" | "EXPIRED";
  organizationId: number;
  teamId: number;
  seasonId: number;
  targetUserId: number;
  requestedByUserId: number;
  role: "COACH" | "PLAYER";
  jerseyNumber: number | null;
  isHeadCoach: boolean;
  note: string | null;
  responseNote: string | null;
  respondedByUserId: number | null;
  respondedAt: Date | null;
  expiresAt: Date | null;
  resultingMemberId: number | null;
  createdAt: Date;
  updatedAt: Date;
  organization: { id: number; name: string; logoUrl: string | null };
  team: {
    id: number;
    name: string;
    logoUrl: string | null;
    ageCategory: { id: number; name: string } | null;
  };
  season: { id: number; name: string; isActive: boolean; endDate: Date };
  targetUser: {
    id: number;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
  };
  requestedBy: { id: number; fullName: string; avatarUrl: string | null };
  respondedBy: { id: number; fullName: string } | null;
}

export async function resolveRequesterRoles(
  rows: readonly MembershipRequestRow[],
): Promise<Map<number, RequesterRoleLabel>> {
  const result = new Map<number, RequesterRoleLabel>();
  if (rows.length === 0) return result;

  const orgIds = [...new Set(rows.map((r) => r.organizationId))];
  const requesterIds = [...new Set(rows.map((r) => r.requestedByUserId))];
  const teamIds = [...new Set(rows.map((r) => r.teamId))];
  const seasonIds = [...new Set(rows.map((r) => r.seasonId))];

  const [managers, coaches] = await Promise.all([
    prisma.organizationManager.findMany({
      where: {
        organizationId: { in: orgIds },
        userId: { in: requesterIds },
      },
      select: { organizationId: true, userId: true },
    }),
    prisma.teamSeasonMember.findMany({
      where: {
        teamId: { in: teamIds },
        seasonId: { in: seasonIds },
        userId: { in: requesterIds },
        role: "COACH",
        status: "ACTIVE",
      },
      select: {
        teamId: true,
        seasonId: true,
        userId: true,
        isHeadCoach: true,
      },
    }),
  ]);

  const managerKeys = new Set(
    managers.map((m) => `${m.organizationId}:${m.userId}`),
  );
  const coachMap = new Map<string, boolean>();
  for (const c of coaches) {
    coachMap.set(`${c.teamId}:${c.seasonId}:${c.userId}`, c.isHeadCoach);
  }

  for (const row of rows) {
    if (managerKeys.has(`${row.organizationId}:${row.requestedByUserId}`)) {
      result.set(row.id, "MANAGER");
      continue;
    }
    const coachKey = `${row.teamId}:${row.seasonId}:${row.requestedByUserId}`;
    if (coachMap.has(coachKey)) {
      result.set(row.id, coachMap.get(coachKey) ? "HEAD_COACH" : "COACH");
      continue;
    }
    result.set(row.id, null);
  }

  return result;
}

export async function loadOtherSeasonTeamsForRequests(
  rows: readonly MembershipRequestRow[],
): Promise<Map<number, OtherSeasonTeamInfo[]>> {
  const result = new Map<number, OtherSeasonTeamInfo[]>();
  const pendingPlayerRows = rows.filter(
    (r) => r.status === "PENDING" && r.role === "PLAYER",
  );
  if (pendingPlayerRows.length === 0) return result;

  const userIds = [...new Set(pendingPlayerRows.map((r) => r.targetUserId))];
  const seasonIds = [...new Set(pendingPlayerRows.map((r) => r.seasonId))];

  const memberships = await prisma.teamSeasonMember.findMany({
    where: {
      userId: { in: userIds },
      seasonId: { in: seasonIds },
      status: "ACTIVE",
      team: { status: { not: "DELETED" } },
    },
    select: {
      userId: true,
      seasonId: true,
      team: { select: { id: true, name: true } },
    },
  });

  const byUserSeason = new Map<string, OtherSeasonTeamInfo[]>();
  for (const m of memberships) {
    const key = `${m.userId}:${m.seasonId}`;
    const list = byUserSeason.get(key) ?? [];
    if (!list.some((t) => t.id === m.team.id)) {
      list.push({ id: m.team.id, name: m.team.name });
    }
    byUserSeason.set(key, list);
  }

  for (const row of pendingPlayerRows) {
    const list = byUserSeason.get(`${row.targetUserId}:${row.seasonId}`) ?? [];
    const others = list.filter((t) => t.id !== row.teamId);
    if (others.length > 0) {
      result.set(row.id, others);
    }
  }

  return result;
}

export function toMembershipRequestItem(
  row: MembershipRequestRow,
  ctx: {
    actor: Actor;
    requesterRole?: RequesterRoleLabel;
    otherSeasonTeams?: OtherSeasonTeamInfo[];
    now?: Date;
  },
) {
  const now = ctx.now ?? new Date();
  const respondCan = canRespondRequest(ctx.actor, row, row.season, now);
  const cancelCan = canCancelRequest(ctx.actor, row, row.season, now);
  const otherTeams = ctx.otherSeasonTeams ?? [];

  const advisories: Advisory<RequestAdvisoryCode>[] =
    otherTeams.length > 0
      ? [
          makeAdvisory(
            "IN_OTHER_SEASON_TEAM",
            "INFO",
            messages.advisory.membershipRequest.inOtherSeasonTeam,
            { teams: otherTeams.map((t) => t.name).join("، ") },
          ),
        ]
      : [];

  return {
    itemType: "TEAM_INVITE" as const,
    id: row.id,
    kind: row.kind,
    status: row.status,
    role: row.role,
    jerseyNumber: row.jerseyNumber,
    isHeadCoach: row.isHeadCoach,
    note: row.note,
    responseNote: row.responseNote,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    remainingDays:
      row.status === "PENDING" ? remainingDays(row.expiresAt, now) : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    resultingMemberId: row.resultingMemberId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    organization: {
      id: row.organization.id,
      name: row.organization.name,
      logoUrl: getPublicFileUrl(row.organization.logoUrl, baseUrl),
    },
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, baseUrl),
      ageCategory: row.team.ageCategory,
    },
    season: {
      id: row.season.id,
      name: row.season.name,
      isEditable: isSeasonEditable(row.season, now),
    },
    targetUser: {
      id: row.targetUser.id,
      fullName: row.targetUser.fullName,
      phone: row.targetUser.phone,
      avatarUrl: getPublicFileUrl(row.targetUser.avatarUrl, baseUrl),
    },
    requestedBy: {
      id: row.requestedBy.id,
      fullName: row.requestedBy.fullName,
      avatarUrl: getPublicFileUrl(row.requestedBy.avatarUrl, baseUrl),
      role: ctx.requesterRole ?? null,
    },
    respondedBy: row.respondedBy
      ? { id: row.respondedBy.id, fullName: row.respondedBy.fullName }
      : null,
    otherSeasonTeams: otherTeams,
    advisories,
    can: {
      accept: respondCan.accept,
      reject: respondCan.reject,
      cancel: cancelCan,
    },
  };
}
