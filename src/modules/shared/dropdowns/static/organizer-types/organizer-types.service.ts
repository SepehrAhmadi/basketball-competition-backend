import { OrganizerType } from "../../../../../prisma/generated/prisma/enums.ts";

const ORGANIZER_TYPE_LABELS_FA: Record<OrganizerType, string> = {
  FEDERATION: "فدراسیون",
  REGIONAL_BOARD: "هیئت استان / شهرستان",
  CLUB_ACADEMY: "باشگاه / آکادمی",
  INDEPENDENT: "برگزارکننده مستقل",
};

function getAllOrganizerTypes() {
  return (Object.values(OrganizerType) as OrganizerType[]).map((type) => ({
    value: type,
    label: ORGANIZER_TYPE_LABELS_FA[type],
  }));
}

export default { getAllOrganizerTypes };
