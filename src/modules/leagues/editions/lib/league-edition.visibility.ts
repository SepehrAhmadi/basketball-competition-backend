import type { Actor } from "../../../../authz/actor.ts";
import type { Prisma } from "../../../../prisma/generated/prisma/client.ts";

export function publicEditionWhere(actor: Actor): Prisma.LeagueEditionWhereInput {
  return actor.isAdmin
    ? {}
    : { status: { not: "INACTIVE" }, series: { status: "ACTIVE" } };
}

export function isEditionPubliclyVisible(
  edition: { status: string; series: { status: string } },
  actor: Actor,
): boolean {
  return (
    actor.isAdmin ||
    (edition.status !== "INACTIVE" && edition.series.status === "ACTIVE")
  );
}
