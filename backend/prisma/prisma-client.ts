import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Prisma 7 requires a driver adapter for SQL providers. Seed/master scripts
 * prefer the DIRECT connection; `DATABASE_URL` stays a compatible fallback for
 * local and CI environments that define only one URL.
 */
export function createPrismaClient(): PrismaClient {
  const connectionString =
    process.env.DATABASE_DIRECT_URL ??
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/vardiyasystem';

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}
