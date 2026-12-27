import { OrganizerEntityKind } from "../../../../../prisma/generated/prisma/enums.ts";

const ORGANIZER_ENTITY_KIND_LABELS_FA: Record<OrganizerEntityKind, string> = {
  LEGAL_ENTITY: "شخص حقوقی",
  INDIVIDUAL: "شخص حقیقی",
};

function getAllOrganizerEntityKinds() {
  return (Object.values(OrganizerEntityKind) as OrganizerEntityKind[]).map(
    (kind) => ({
      value: kind,
      label: ORGANIZER_ENTITY_KIND_LABELS_FA[kind],
    }),
  );
}

export default { getAllOrganizerEntityKinds };
