import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";

export function publicSeriesWhere(_actor?: Actor): Prisma.LeagueSeriesWhereInput {
  return { status: "ACTIVE", organizer: { status: "ACTIVE" } };
}
