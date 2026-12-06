import prisma from "../config/db.config.ts";
import { Prisma } from "../prisma/generated/prisma/client.ts";

export type TransactionClient = Parameters<
  Parameters<typeof prisma.$transaction>[0]
>[0];

export function runReadCommittedTransaction<T>(
  fn: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(fn, {
    isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  });
}
