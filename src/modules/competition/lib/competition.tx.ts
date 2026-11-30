import prisma from "../../../config/db.config.ts";
import { Prisma } from "../../../prisma/generated/prisma/client.ts";

export type CompetitionTransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

export function competitionTransaction<T>(
  fn: (tx: CompetitionTransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(fn, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  });
}
