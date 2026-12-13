import prisma from "../../../config/db.config.ts";
import { messages } from "../../../language/message.ts";
import AppError from "../../../utils/appError.ts";
import { gregorianToJalali } from "../../../utils/date.util.ts";
import getPublicFileUrl from "../../../utils/getFileUrl.ts";

async function getPublicOrganization(organizationId: number) {
  const baseUrl = process.env.BASE_URL;
  const org = await prisma.organization.findFirst({
    where: { id: organizationId, status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      city: true,
      description: true,
      teams: {
        where: { status: "ACTIVE" },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: {
          id: true,
          name: true,
          logoUrl: true,
          foundedDate: true,
          ageCategory: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!org) {
    throw new AppError(404, messages.error.organization.notFound);
  }

  const [distinctMembers, leagueTeams] = await Promise.all([
    prisma.teamSeasonMember.findMany({
      where: {
        organizationId,
        status: "ACTIVE",
        team: { status: "ACTIVE" },
        user: { status: "ACTIVE" },
      },
      distinct: ["userId"],
      select: { userId: true },
    }),
    prisma.leagueTeam.findMany({
      where: {
        status: "ACTIVE",
        team: { organizationId, status: "ACTIVE" },
        leagueEdition: {
          status: { not: "INACTIVE" },
          series: { status: "ACTIVE" },
        },
      },
      orderBy: [
        { leagueEdition: { ageCategoryCutoff: { season: { startDate: "desc" } } } },
        { leagueEditionId: "desc" },
        { id: "asc" },
      ],
      select: {
        id: true,
        teamId: true,
        team: { select: { id: true, name: true, logoUrl: true } },
        leagueEdition: {
          select: {
            id: true,
            status: true,
            series: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                ageCategory: { select: { id: true, name: true } },
              },
            },
            ageCategoryCutoff: {
              select: {
                season: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const editionMap = new Map<
    number,
    {
      id: number;
      status: string;
      series: {
        id: number;
        name: string;
        logoUrl: string | null;
        ageCategory: { id: number; name: string };
      };
      season: { id: number; name: string };
      teams: { leagueTeamId: number; teamId: number; teamName: string }[];
    }
  >();

  for (const lt of leagueTeams) {
    const ed = lt.leagueEdition;
    let entry = editionMap.get(ed.id);
    if (!entry) {
      entry = {
        id: ed.id,
        status: ed.status,
        series: {
          id: ed.series.id,
          name: ed.series.name,
          logoUrl: getPublicFileUrl(ed.series.logoUrl, baseUrl),
          ageCategory: ed.series.ageCategory,
        },
        season: ed.ageCategoryCutoff.season,
        teams: [],
      };
      editionMap.set(ed.id, entry);
    }
    entry.teams.push({
      leagueTeamId: lt.id,
      teamId: lt.team.id,
      teamName: lt.team.name,
    });
  }

  const editions = [...editionMap.values()];

  return {
    id: org.id,
    name: org.name,
    logoUrl: getPublicFileUrl(org.logoUrl, baseUrl),
    city: org.city,
    description: org.description,
    stats: {
      activeTeamsCount: org.teams.length,
      activeMembersCount: distinctMembers.length,
      editionsCount: editions.length,
    },
    teams: org.teams.map((t) => ({
      id: t.id,
      name: t.name,
      logoUrl: getPublicFileUrl(t.logoUrl, baseUrl),
      foundedDate: gregorianToJalali(t.foundedDate),
      ageCategory: t.ageCategory,
    })),
    editions,
  };
}

export default { getPublicOrganization };
