import type { Prisma } from "@/generated/prisma/client";

type Tx = Pick<Prisma.TransactionClient, "$executeRaw">;

export const lockCourt = (tx: Tx, courtId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${courtId}, 0))`;
