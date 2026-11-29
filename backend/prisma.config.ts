import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7 no longer loads .env automatically and no longer reads datasource
// URLs from schema.prisma. CLI operations (migrate/diff/studio) must use the
// direct connection; the pooled DATABASE_URL stays runtime-only for the driver
// adapter. The fallback keeps `prisma generate` usable without environment
// variables in Docker builds where no database is contacted.
const cliDatabaseUrl =
  process.env.DATABASE_DIRECT_URL ??
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/vardiyasystem';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'npm run seed',
  },
  datasource: {
    url: cliDatabaseUrl,
    // `migrate diff --from-migrations` can replay history into an explicit
    // shadow database. It must stay unset for `migrate deploy`, which rejects
    // a shadow URL equal to the main URL (P3025).
    ...(process.env.SHADOW_DATABASE_URL
      ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL }
      : {}),
  },
});
