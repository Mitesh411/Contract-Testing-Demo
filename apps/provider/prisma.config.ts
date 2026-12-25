import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

// The Prisma CLI does not read .env when a config file is present, so load the
// repository-level one here and fall back to the local SQLite database.
const envFile = path.resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
process.env['DATABASE_URL'] ??= 'file:./dev.db';

const usePostgres = process.env['DB_PROVIDER'] === 'postgresql';

export default defineConfig({
  schema: usePostgres ? 'prisma/postgresql/schema.prisma' : 'prisma/schema.prisma',
});
