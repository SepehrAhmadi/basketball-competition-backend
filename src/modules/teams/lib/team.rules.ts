export type TeamDeleteDenial = "IN_OPEN_LEAGUE" | "HAS_GAMES";

export function getTeamDeleteDenial(input: {
  inOpenLeague: boolean;
  hasGames: boolean;
}): TeamDeleteDenial | null {
  if (input.hasGames) return "HAS_GAMES";
  if (input.inOpenLeague) return "IN_OPEN_LEAGUE";
  return null;
}
