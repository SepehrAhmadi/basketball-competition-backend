export type TeamDeleteDenial = "IN_OPEN_LEAGUE";

export function getTeamLockReason(locked: boolean): TeamDeleteDenial | null {
  return locked ? "IN_OPEN_LEAGUE" : null;
}
