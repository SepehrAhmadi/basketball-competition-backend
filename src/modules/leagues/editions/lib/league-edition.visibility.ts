import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";

export function publicEditionWhere(_actor?: Actor): Prisma.LeagueEditionWhereInput {
  return {
    status: { not: "INACTIVE" },
    series: { status: "ACTIVE" },
    organizer: { status: "ACTIVE" },
  };
}

export function isEditionPubliclyVisible(
  edition: {
    status: string;
    series: { status: string };
    organizer?: { status: string };
  },
  _actor?: Actor,
): boolean {
  return (
    edition.status !== "INACTIVE" &&
    edition.series.status === "ACTIVE" &&
    (edition.organizer === undefined || edition.organizer.status === "ACTIVE")
  );
}
