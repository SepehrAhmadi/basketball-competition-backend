import prisma from "../../../config/db.config.ts";

/**
 * Resolves organization managers for one or more organizations.
 */
export async function getOrganizationManagerUserIds(
  organizationIds: readonly number[],
): Promise<number[]> {
  if (organizationIds.length === 0) return [];
  const rows = await prisma.organizationManager.findMany({
    where: { organizationId: { in: [...organizationIds] } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

/**
 * Resolves active players/coaches of a team (optionally scoped to a season)
 * plus the team's organization managers.
 */
export async function getTeamStakeholderUserIds(
  teamId: number,
  seasonId?: number,
): Promise<{ userIds: number[]; teamName: string | null }> {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { name: true, organizationId: true },
  });
  if (!team) return { userIds: [], teamName: null };

  const [members, managerIds] = await Promise.all([
    prisma.teamSeasonMember.findMany({
      where: {
        teamId,
        status: "ACTIVE",
        ...(seasonId !== undefined ? { seasonId } : {}),
      },
      select: { userId: true },
    }),
    getOrganizationManagerUserIds([team.organizationId]),
  ]);

  return {
    teamName: team.name,
    userIds: [...new Set([...members.map((m) => m.userId), ...managerIds])],
  };
}

/**
 * Resolves active league-roster members + org managers for one or more LeagueTeams.
 */
export async function getLeagueTeamsStakeholderUserIds(
  leagueTeamIds: readonly number[],
): Promise<number[]> {
  if (leagueTeamIds.length === 0) return [];

  const leagueTeams = await prisma.leagueTeam.findMany({
    where: { id: { in: [...leagueTeamIds] } },
    select: {
      team: { select: { organizationId: true } },
      members: {
        where: { status: "ACTIVE" },
        select: {
          teamSeasonMember: { select: { userId: true } },
        },
      },
    },
  });

  const orgIds = leagueTeams.map((lt) => lt.team.organizationId);
  const memberUserIds = leagueTeams.flatMap((lt) =>
    lt.members.map((m) => m.teamSeasonMember.userId),
  );
  const managerIds = await getOrganizationManagerUserIds(orgIds);

  return [...new Set([...memberUserIds, ...managerIds])];
}

/**
 * Resolves stakeholders of a game separated into:
 * - `participantUserIds`: players, coaches & org managers of the two playing teams
 * - `groupMateUserIds`: players, coaches & org managers of OTHER teams in the same group
 *   (excluding anyone already in `participantUserIds`)
 */
export async function getGameAudienceUserIds(input: {
  homeLeagueTeamId: number;
  awayLeagueTeamId: number;
  groupId?: number | null;
}): Promise<{ participantUserIds: number[]; groupMateUserIds: number[] }> {
  const participantUserIds = await getLeagueTeamsStakeholderUserIds([
    input.homeLeagueTeamId,
    input.awayLeagueTeamId,
  ]);

  if (!input.groupId) {
    return { participantUserIds, groupMateUserIds: [] };
  }

  const otherGroupTeams = await prisma.groupTeam.findMany({
    where: {
      groupId: input.groupId,
      leagueTeamId: {
        notIn: [input.homeLeagueTeamId, input.awayLeagueTeamId],
      },
    },
    select: { leagueTeamId: true },
  });

  if (otherGroupTeams.length === 0) {
    return { participantUserIds, groupMateUserIds: [] };
  }

  const participantSet = new Set(participantUserIds);
  const rawGroupMates = await getLeagueTeamsStakeholderUserIds(
    otherGroupTeams.map((gt) => gt.leagueTeamId),
  );

  return {
    participantUserIds,
    groupMateUserIds: rawGroupMates.filter((id) => !participantSet.has(id)),
  };
}

/**
 * Resolves all stakeholders (active league-roster members + org managers)
 * across all active teams in a league edition.
 */
export async function getLeagueEditionStakeholderUserIds(
  leagueEditionId: number,
): Promise<{ userIds: number[]; leagueName: string }> {
  const edition = await prisma.leagueEdition.findUnique({
    where: { id: leagueEditionId },
    select: {
      series: { select: { name: true } },
      teams: {
        where: { status: "ACTIVE" },
        select: { id: true },
      },
    },
  });

  if (!edition) {
    return { userIds: [], leagueName: `#${leagueEditionId}` };
  }

  const userIds = await getLeagueTeamsStakeholderUserIds(
    edition.teams.map((t) => t.id),
  );
  return { userIds, leagueName: edition.series.name };
}

/**
 * Resolves userIds from a list of TeamSeasonMember IDs.
 */
export async function getUserIdsFromTeamSeasonMembers(
  teamSeasonMemberIds: readonly number[],
): Promise<number[]> {
  if (teamSeasonMemberIds.length === 0) return [];
  const rows = await prisma.teamSeasonMember.findMany({
    where: { id: { in: [...teamSeasonMemberIds] } },
    select: { userId: true },
  });
  return [...new Set(rows.map((r) => r.userId))];
}

export async function getLeagueTeamLabel(
  leagueTeamId: number,
): Promise<{ teamName: string; leagueName: string } | null> {
  const lt = await prisma.leagueTeam.findUnique({
    where: { id: leagueTeamId },
    select: {
      team: { select: { name: true } },
      leagueEdition: { select: { series: { select: { name: true } } } },
    },
  });
  if (!lt) return null;
  return {
    teamName: lt.team.name,
    leagueName: lt.leagueEdition.series.name,
  };
}

/**
 * Resolves organization managers + active head coach of a team in a season
 * (used for roster deadline reminders and incomplete-roster alerts).
 */
export async function getTeamManagerAndHeadCoachUserIds(
  teamId: number,
  organizationId: number,
  seasonId: number,
): Promise<number[]> {
  const [managerIds, headCoaches] = await Promise.all([
    getOrganizationManagerUserIds([organizationId]),
    prisma.teamSeasonMember.findMany({
      where: {
        teamId,
        seasonId,
        role: "COACH",
        isHeadCoach: true,
        status: "ACTIVE",
        user: { status: "ACTIVE" },
      },
      select: { userId: true },
    }),
  ]);
  return [...new Set([...managerIds, ...headCoaches.map((h) => h.userId)])];
}
