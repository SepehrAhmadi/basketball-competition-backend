import prisma from "../../config/db.config.ts";
import { Prisma } from "../../prisma/generated/prisma/client.ts";
import getPublicFileUrl from "../../utils/getFileUrl.ts";
import type { DirectoryQuery } from "./directory.validation.ts";

export interface DirectoryOrganizationCard {
  entityType: "ORGANIZATION";
  id: number;
  name: string;
  logoUrl: string | null;
  city: string | null;
  activeTeamsCount: number;
}

export interface DirectoryTeamCard {
  entityType: "TEAM";
  id: number;
  name: string;
  logoUrl: string | null;
  organization: { id: number; name: string };
  ageCategory: { id: number; name: string } | null;
}

export type DirectoryCard = DirectoryOrganizationCard | DirectoryTeamCard;

function resolveEffectiveMode(
  query: DirectoryQuery,
): "organization" | "team" | "all" {
  if (!query.q && !query.type && query.ageCategoryId === undefined) {
    return "organization";
  }
  if (query.type === "organization") {
    return "organization";
  }
  if (query.type === "team" || query.ageCategoryId !== undefined) {
    return "team";
  }
  return "all";
}

function escapeLike(term: string): string {
  return `%${term.replace(/[|%_]/g, "|$&")}%`;
}

interface RawUnifiedRow {
  entityType: "ORGANIZATION" | "TEAM";
  id: number;
  name: string;
  logoUrl: string | null;
  city: string | null;
  activeTeamsCount: bigint | number | null;
  orgId: number | null;
  orgName: string | null;
  ageCategoryId: number | null;
  ageCategoryName: string | null;
}

async function listOrganizations(
  query: DirectoryQuery,
): Promise<{
  mode: "organization";
  items: DirectoryOrganizationCard[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const where: Prisma.OrganizationWhereInput = {
    status: "ACTIVE",
    ...(query.q ? { name: { contains: query.q } } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.organization.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        name: true,
        logoUrl: true,
        city: true,
        _count: {
          select: {
            teams: { where: { status: "ACTIVE" } },
          },
        },
      },
    }),
    prisma.organization.count({ where }),
  ]);

  return {
    mode: "organization",
    items: rows.map((row) => ({
      entityType: "ORGANIZATION",
      id: row.id,
      name: row.name,
      logoUrl: getPublicFileUrl(row.logoUrl, baseUrl),
      city: row.city,
      activeTeamsCount: row._count.teams,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function listTeams(
  query: DirectoryQuery,
): Promise<{
  mode: "team";
  items: DirectoryTeamCard[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const where: Prisma.TeamWhereInput = {
    status: "ACTIVE",
    organization: { status: "ACTIVE" },
    ...(query.ageCategoryId !== undefined
      ? { ageCategoryId: query.ageCategoryId }
      : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q } },
            { organization: { name: { contains: query.q } } },
          ],
        }
      : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.team.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        name: true,
        logoUrl: true,
        organization: { select: { id: true, name: true } },
        ageCategory: { select: { id: true, name: true } },
      },
    }),
    prisma.team.count({ where }),
  ]);

  return {
    mode: "team",
    items: rows.map((row) => ({
      entityType: "TEAM",
      id: row.id,
      name: row.name,
      logoUrl: getPublicFileUrl(row.logoUrl, baseUrl),
      organization: row.organization,
      ageCategory: row.ageCategory,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function listUnified(
  query: DirectoryQuery,
): Promise<{
  mode: "all";
  items: DirectoryCard[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const baseUrl = process.env.BASE_URL;
  const offset = (query.page - 1) * query.pageSize;
  const like = query.q ? escapeLike(query.q) : null;

  const orgSearchSql = like
    ? Prisma.sql`AND o.name LIKE ${like} ESCAPE '|'`
    : Prisma.empty;
  const teamSearchSql = like
    ? Prisma.sql`AND (t.name LIKE ${like} ESCAPE '|' OR o.name LIKE ${like} ESCAPE '|')`
    : Prisma.empty;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawUnifiedRow[]>`
      SELECT *
      FROM (
        SELECT
          'ORGANIZATION' AS entityType,
          o.id AS id,
          o.name AS name,
          o.logo_url AS logoUrl,
          o.city AS city,
          (
            SELECT COUNT(*)
            FROM teams t_cnt
            WHERE t_cnt.organization_id = o.id AND t_cnt.status = 'ACTIVE'
          ) AS activeTeamsCount,
          NULL AS orgId,
          NULL AS orgName,
          NULL AS ageCategoryId,
          NULL AS ageCategoryName
        FROM organizations o
        WHERE o.status = 'ACTIVE'
          ${orgSearchSql}
        UNION ALL
        SELECT
          'TEAM' AS entityType,
          t.id AS id,
          t.name AS name,
          t.logo_url AS logoUrl,
          NULL AS city,
          NULL AS activeTeamsCount,
          o.id AS orgId,
          o.name AS orgName,
          ac.id AS ageCategoryId,
          ac.name AS ageCategoryName
        FROM teams t
        INNER JOIN organizations o ON o.id = t.organization_id
        LEFT JOIN age_categories ac ON ac.id = t.age_category_id
        WHERE t.status = 'ACTIVE'
          AND o.status = 'ACTIVE'
          ${teamSearchSql}
      ) combined
      ORDER BY combined.name ASC, combined.entityType ASC, combined.id ASC
      LIMIT ${query.pageSize} OFFSET ${offset}
    `,
    prisma.$queryRaw<{ total: bigint | number }[]>`
      SELECT (
        (
          SELECT COUNT(*)
          FROM organizations o
          WHERE o.status = 'ACTIVE'
            ${orgSearchSql}
        ) + (
          SELECT COUNT(*)
          FROM teams t
          INNER JOIN organizations o ON o.id = t.organization_id
          WHERE t.status = 'ACTIVE'
            AND o.status = 'ACTIVE'
            ${teamSearchSql}
        )
      ) AS total
    `,
  ]);

  const items: DirectoryCard[] = rows.map((r) => {
    if (r.entityType === "ORGANIZATION") {
      return {
        entityType: "ORGANIZATION",
        id: Number(r.id),
        name: r.name,
        logoUrl: getPublicFileUrl(r.logoUrl, baseUrl),
        city: r.city,
        activeTeamsCount: Number(r.activeTeamsCount ?? 0),
      };
    }
    return {
      entityType: "TEAM",
      id: Number(r.id),
      name: r.name,
      logoUrl: getPublicFileUrl(r.logoUrl, baseUrl),
      organization: {
        id: Number(r.orgId),
        name: r.orgName ?? "",
      },
      ageCategory:
        r.ageCategoryId !== null
          ? {
              id: Number(r.ageCategoryId),
              name: r.ageCategoryName ?? "",
            }
          : null,
    };
  });

  return {
    mode: "all",
    items,
    total: Number(countRows[0]?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
  };
}

async function searchDirectory(query: DirectoryQuery) {
  const mode = resolveEffectiveMode(query);
  if (mode === "organization") {
    return listOrganizations(query);
  }
  if (mode === "team") {
    return listTeams(query);
  }
  return listUnified(query);
}

export default { searchDirectory };
