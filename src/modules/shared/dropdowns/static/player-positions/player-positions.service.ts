import { PLAYER_POSITION_ORDER } from "../../../../../shared/player-positions.ts";

function getAllPositions() {
  return PLAYER_POSITION_ORDER.map((position) => ({
    value: position,
    label: position,
  }));
}

export default { getAllPositions };
