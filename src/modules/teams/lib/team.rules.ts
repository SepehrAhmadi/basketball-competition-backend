export type TeamDeleteDenial = "IN_OPEN_LEAGUE" | "HAS_GAMES";

export function getTeamDeleteDenial(input: {
  inOpenLeague: boolean;
  hasGames: boolean;
}): TeamDeleteDenial | null {
  if (input.hasGames) return "HAS_GAMES";
  if (input.inOpenLeague) return "IN_OPEN_LEAGUE";
  return null;
}

export type MemberLeaveDenial =
  | "IN_ACTIVE_LEAGUE"
  | "IN_REGISTRATION_LEAGUE"
  | "LAST_HEAD_COACH";

export function getMemberLeaveDenial(input: {
  inActiveLeague: boolean;
  inRegistrationLeague: boolean;
  isHeadCoach: boolean;
  activeCoachCount: number;
}): MemberLeaveDenial | null {
  if (input.inActiveLeague) return "IN_ACTIVE_LEAGUE";
  if (input.inRegistrationLeague) return "IN_REGISTRATION_LEAGUE";
  if (input.isHeadCoach && input.activeCoachCount <= 1) return "LAST_HEAD_COACH";
  return null;
}
