import { RefereeLevel } from "../../../../../prisma/generated/prisma/enums.ts";

const LEVEL_LABELS_FA: Record<RefereeLevel, string> = {
  LEVEL_1: "درجه ۱",
  LEVEL_2: "درجه ۲",
  LEVEL_3: "درجه ۳",
  NATIONAL: "ملی",
};

function getAllLevels() {
  return (Object.values(RefereeLevel) as RefereeLevel[]).map((level) => ({
    value: level,
    label: LEVEL_LABELS_FA[level],
  }));
}

export default { getAllLevels };
