import getPublicFileUrl from "../../../../utils/getFileUrl.ts";
import type { Advisory } from "../../../../shared/advisory.ts";
import {
  buildGroupIssues,
  buildGroupLock,
  buildGroupQualifiersLock,
  type GroupIssueAdvisory,
  type GroupLockCode,
  type GroupQualifiersLockCode,
} from "./groups.advisories.ts";
import type { StandingsIssueAdvisory } from "../../standings/lib/standings.advisories.ts";
import type { StandingRow } from "../../standings/lib/standings.build.ts";
import type { GroupWithTeams, LeagueTeamWithTeam } from "./groups.queries.ts";
import { effectiveQualifiers } from "./groups.rules.ts";

export interface GroupTeamItem {
  leagueTeamId: number;
  team: { id: number; name: string; logoUrl: string | null };
  organization: { id: number; name: string } | null;
  teamStatus?: string;
}

export interface GroupItem {
  id: number;
  name: string;
  qualifiersOverride: number | null;
  qualifiers: number | null;
  teamsCount: number;
  gamesCount: number;
  finishedGamesCount: number;
  issues: (GroupIssueAdvisory | StandingsIssueAdvisory)[];
  lock: Advisory<GroupLockCode> | null;
  qualifiersLock: Advisory<GroupQualifiersLockCode> | null;
  teams: GroupTeamItem[];
  standings: StandingRow<GroupTeamItem>[];
}

export function toGroupTeamItem(
  row: LeagueTeamWithTeam,
  options?: { includeStatus?: boolean },
): GroupTeamItem {
  return {
    leagueTeamId: row.id,
    team: {
      id: row.team.id,
      name: row.team.name,
      logoUrl: getPublicFileUrl(row.team.logoUrl, process.env.BASE_URL),
    },
    organization: row.team.organization,
    ...(options?.includeStatus ? { teamStatus: row.team.status } : {}),
  };
}

export function toGroupItem(
  group: GroupWithTeams,
  leagueDefault: number | null,
  options?: {
    includeDeleted?: boolean;
    hasBracket?: boolean;
    gameCounts?: { gamesCount: number; finishedGamesCount: number };
    standings?: StandingRow<GroupTeamItem>[];
    tieIssues?: StandingsIssueAdvisory[];
  },
): GroupItem {
  const includeDeleted = options?.includeDeleted ?? false;
  const leagueTeams = group.teams
    .map((t) => t.leagueTeam)
    .filter((lt) => includeDeleted || lt.team.status !== "DELETED");
  const qualifiers = effectiveQualifiers(
    group.qualifiersOverride,
    leagueDefault,
  );
  const teams = leagueTeams.map((lt) =>
    toGroupTeamItem(lt, { includeStatus: includeDeleted }),
  );
  return {
    id: group.id,
    name: group.name,
    qualifiersOverride: group.qualifiersOverride,
    qualifiers,
    teamsCount: leagueTeams.length,
    gamesCount: options?.gameCounts?.gamesCount ?? 0,
    finishedGamesCount: options?.gameCounts?.finishedGamesCount ?? 0,
    issues: [
      ...buildGroupIssues({
        id: group.id,
        name: group.name,
        teamsCount: leagueTeams.length,
        qualifiers,
      }),
      ...(options?.tieIssues ?? []),
    ],
    lock: buildGroupLock(group._count.games > 0),
    qualifiersLock: buildGroupQualifiersLock(options?.hasBracket ?? false),
    teams,
    standings: options?.standings ?? [],
  };
}
