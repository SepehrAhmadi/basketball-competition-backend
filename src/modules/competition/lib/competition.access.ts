import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import type {
  GroupRoundType,
  LeagueFormat,
  LeagueStatus,
} from "../../../prisma/generated/prisma/enums.ts";
import { activeLeagueTeamWhere } from "../../leagues/editions/lib/league-edition.mapper.ts";

export interface CompetitionEdition {
  id: number;
  status: LeagueStatus;
  format: LeagueFormat | null;
  groupRoundType: GroupRoundType | null;
  defaultQualifiersPerGroup: number | null;
  winPoints: number;
  lossPoints: number;
  startDate: Date | null;
  endDate: Date | null;
}

export async function loadCompetitionEdition(
  leagueEditionId: number,
  options?: { hideInactiveFrom?: Actor },
): Promise<CompetitionEdition> {
  const leagueEdition = await prisma.leagueEdition.findUnique({
    where: { id: leagueEditionId },
    select: {
      id: true,
      status: true,
      format: true,
      groupRoundType: true,
      defaultQualifiersPerGroup: true,
      winPoints: true,
      lossPoints: true,
      startDate: true,
      endDate: true,
    },
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (
    options?.hideInactiveFrom &&
    leagueEdition.status === "INACTIVE" &&
    !options.hideInactiveFrom.isAdmin
  )
    throw new AppError(404, messages.error.leagueEdition.notFound);
  return leagueEdition;
}

export async function loadActiveLeagueTeam(
  leagueEditionId: number,
  leagueTeamId: number,
) {
  const leagueTeam = await prisma.leagueTeam.findFirst({
    where: { id: leagueTeamId, ...activeLeagueTeamWhere(leagueEditionId) },
  });
  if (!leagueTeam)
    throw new AppError(404, messages.error.leagueTeam.notFound);
  return leagueTeam;
}

export function unwrap<T>(result: PromiseSettledResult<T>): T {
  if (result.status === "rejected") throw result.reason;
  return result.value;
}
