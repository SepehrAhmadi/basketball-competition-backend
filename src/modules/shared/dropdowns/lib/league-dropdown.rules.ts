import type { LeagueStatus } from "../../../../prisma/generated/prisma/enums.ts";
import { LEAGUE_STATUS_VALUES } from "../../../leagues/editions/lib/league-edition.rules.ts";

/**
 * Statuses the admin league edition dropdown may return.
 * Admins see every status, so the requested status only narrows the result.
 */
export function resolveLeagueStatuses(
  requested?: LeagueStatus,
): readonly LeagueStatus[] {
  if (!requested) return LEAGUE_STATUS_VALUES;
  return LEAGUE_STATUS_VALUES.includes(requested) ? [requested] : [];
}

/** Label format: "<series name> — <season name> — <age category name>". */
export function buildLeagueEditionLabel(input: {
  seriesName: string;
  seasonName: string;
  ageCategoryName: string;
}): string {
  return `${input.seriesName} — ${input.seasonName} — ${input.ageCategoryName}`;
}

/** Label format: "<series name> — <age category name>". */
export function buildLeagueSeriesLabel(input: {
  name: string;
  ageCategoryName: string;
}): string {
  return `${input.name} — ${input.ageCategoryName}`;
}
