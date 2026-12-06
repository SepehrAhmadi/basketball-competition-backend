import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";

export function publicSeriesWhere(actor: Actor): Prisma.LeagueSeriesWhereInput {
  return actor.isAdmin ? {} : { status: "ACTIVE" };
}
