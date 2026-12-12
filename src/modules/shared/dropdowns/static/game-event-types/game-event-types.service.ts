import { GameEventType } from "../../../../../prisma/generated/prisma/enums.ts";

export type GameEventGroup =
  | "SCORING"
  | "REBOUND"
  | "PLAYMAKING"
  | "NEGATIVE"
  | "SUBSTITUTION";

interface GameEventMeta {
  label: string;
  group: GameEventGroup;
  isAction: boolean;
}

const EVENT_TYPE_META: Record<GameEventType, GameEventMeta> = {
  TWO_PT_MADE: { label: "+2 موفق", group: "SCORING", isAction: true },
  THREE_PT_MADE: { label: "+3 موفق", group: "SCORING", isAction: true },
  FT_MADE: { label: "+1 پنالتی", group: "SCORING", isAction: true },
  TWO_PT_MISS: { label: "2 ناموفق", group: "SCORING", isAction: true },
  THREE_PT_MISS: { label: "3 ناموفق", group: "SCORING", isAction: true },
  FT_MISS: { label: "پنالتی ناموفق", group: "SCORING", isAction: true },
  OFF_REBOUND: { label: "ریباند حمله", group: "REBOUND", isAction: true },
  DEF_REBOUND: { label: "ریباند دفاع", group: "REBOUND", isAction: true },
  ASSIST: { label: "اسیست", group: "PLAYMAKING", isAction: true },
  STEAL: { label: "استیل", group: "PLAYMAKING", isAction: true },
  BLOCK: { label: "بلاک", group: "PLAYMAKING", isAction: true },
  TURNOVER: { label: "ترن‌اور", group: "NEGATIVE", isAction: true },
  PERSONAL_FOUL: { label: "خطای شخصی", group: "NEGATIVE", isAction: true },
  SUB_IN: { label: "ورود به زمین", group: "SUBSTITUTION", isAction: false },
  SUB_OUT: { label: "خروج از زمین", group: "SUBSTITUTION", isAction: false },
};

const ORDERED_EVENT_TYPES: GameEventType[] = [
  "TWO_PT_MADE",
  "THREE_PT_MADE",
  "FT_MADE",
  "TWO_PT_MISS",
  "THREE_PT_MISS",
  "FT_MISS",
  "OFF_REBOUND",
  "DEF_REBOUND",
  "ASSIST",
  "STEAL",
  "BLOCK",
  "TURNOVER",
  "PERSONAL_FOUL",
  "SUB_IN",
  "SUB_OUT",
];

function getAllEventTypes() {
  return ORDERED_EVENT_TYPES.map((value) => ({
    value,
    ...EVENT_TYPE_META[value],
  }));
}

export default { getAllEventTypes };
