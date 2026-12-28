import prisma from "../../../config/db.config.ts";
import AppError from "../../../utils/appError.ts";
import { messages } from "../../../language/message.ts";
import type { Actor } from "../../../authz/actor.ts";
import type { Prisma } from "../../../prisma/generated/prisma/client.ts";
import {
  activeLeagueTeamWhere,
  editionSummarySelect,
} from "../../leagues/editions/lib/league-edition.mapper.ts";
import { isEditionPubliclyVisible } from "../../leagues/editions/lib/league-edition.visibility.ts";

export const competitionEditionSelect = {
  ...editionSummarySelect,
  startDate: true,
  endDate: true,
  organizerId: true,
  organizer: { select: { status: true } },
  series: { select: { id: true, name: true, logoUrl: true, status: true } },
} satisfies Prisma.LeagueEditionSelect;

export type CompetitionEdition = Prisma.LeagueEditionGetPayload<{
  select: typeof competitionEditionSelect;
}>;

export async function loadCompetitionEdition(
  leagueEditionId: number,
  options?: { hideInactiveFrom?: Actor; organizerId?: number },
): Promise<CompetitionEdition> {
  const leagueEdition = await prisma.leagueEdition.findFirst({
    where: {
      id: leagueEditionId,
      ...(options?.organizerId !== undefined
        ? { organizerId: options.organizerId }
        : {}),
    },
    select: competitionEditionSelect,
  });
  if (!leagueEdition) throw new AppError(404, messages.error.leagueEdition.notFound);
  if (
    options?.hideInactiveFrom &&
    !isEditionPubliclyVisible(leagueEdition, options.hideInactiveFrom)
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
