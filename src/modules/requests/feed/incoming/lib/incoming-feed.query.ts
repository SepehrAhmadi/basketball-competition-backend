import prisma from "../../../../../config/db.config.ts";
import type { Actor } from "../../../../../authz/actor.ts";
import { Prisma } from "../../../../../prisma/generated/prisma/client.ts";
import {
  mapStatusForLeagueRegistration,
  mapStatusForMembership,
} from "../../sent/lib/sent-feed.query.ts";

export interface ResolvedIncomingFilters {
  organizationId?: number;
  status?:
    | "PENDING"
    | "ACCEPTED"
    | "APPROVED"
    | "REJECTED"
    | "CANCELED"
    | "EXPIRED";
}

export async function queryCombinedIncomingPage(
  filters: ResolvedIncomingFilters,
  actor: Actor,
  page: number,
  pageSize: number,
): Promise<{
  refs: { itemType: "TEAM_INVITE" | "LEAGUE_REGISTRATION"; id: number }[];
  total: number;
}> {
  const userId = actor.userId!;
  const managedOrgIds = [...actor.managedOrgIds];

  const mrParts: Prisma.Sql[] = [Prisma.sql`mr.target_user_id = ${userId}`];
  if (filters.organizationId !== undefined) {
    mrParts.push(Prisma.sql`mr.organization_id = ${filters.organizationId}`);
  }
  const mrStatus = mapStatusForMembership(filters.status);
  if (mrStatus) mrParts.push(Prisma.sql`mr.status = ${mrStatus}`);

  const lrrParts: Prisma.Sql[] = [
    Prisma.sql`lrr.direction = 'ORGANIZER_INVITE'`,
    Prisma.sql`t.status <> 'DELETED'`,
  ];
  if (managedOrgIds.length === 0) {
    lrrParts.push(Prisma.sql`1 = 0`);
  } else if (filters.organizationId !== undefined) {
    lrrParts.push(
      actor.managedOrgIds.has(filters.organizationId)
        ? Prisma.sql`lrr.organization_id = ${filters.organizationId}`
        : Prisma.sql`1 = 0`,
    );
  } else {
    lrrParts.push(
      Prisma.sql`lrr.organization_id IN (${Prisma.join(managedOrgIds)})`,
    );
  }
  const lrrStatus = mapStatusForLeagueRegistration(filters.status);
  if (lrrStatus) lrrParts.push(Prisma.sql`lrr.status = ${lrrStatus}`);

  const mrWhere = Prisma.join(mrParts, " AND ");
  const lrrWhere = Prisma.join(lrrParts, " AND ");
  const offset = (page - 1) * pageSize;

  const orderClause = filters.status
    ? Prisma.sql`ORDER BY created_at DESC, id DESC`
    : Prisma.sql`ORDER BY is_pending DESC, created_at DESC, id DESC`;

  const [countRows, unionRows] = await Promise.all([
    prisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`
      SELECT (
        (SELECT COUNT(*) FROM membership_requests mr WHERE ${mrWhere}) +
        (SELECT COUNT(*) FROM league_registration_requests lrr
          INNER JOIN teams t ON t.id = lrr.team_id
          WHERE ${lrrWhere})
      ) AS total
    `),
    prisma.$queryRaw<
      { itemType: "TEAM_INVITE" | "LEAGUE_REGISTRATION"; id: number }[]
    >(Prisma.sql`
      SELECT itemType, id FROM (
        (SELECT
           'TEAM_INVITE' AS itemType,
           mr.id AS id,
           CASE WHEN mr.status = 'PENDING' THEN 1 ELSE 0 END AS is_pending,
           mr.created_at AS created_at
         FROM membership_requests mr
         WHERE ${mrWhere})
        UNION ALL
        (SELECT
           'LEAGUE_REGISTRATION' AS itemType,
           lrr.id AS id,
           CASE WHEN lrr.status = 'PENDING' THEN 1 ELSE 0 END AS is_pending,
           lrr.created_at AS created_at
         FROM league_registration_requests lrr
         INNER JOIN teams t ON t.id = lrr.team_id
         WHERE ${lrrWhere})
      ) AS combined
      ${orderClause}
      LIMIT ${pageSize} OFFSET ${offset}
    `),
  ]);

  return {
    refs: unionRows.map((r) => ({
      itemType: r.itemType,
      id: Number(r.id),
    })),
    total: Number(countRows[0]?.total ?? 0),
  };
}
