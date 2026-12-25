import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runScript } from './lib/environment';
import { ROOT } from './lib/report';

const SOURCE = path.join(ROOT, 'apps/provider/prisma/schema.prisma');
const TARGET = path.join(ROOT, 'apps/provider/prisma/postgresql/schema.prisma');

/**
 * Trigram indexes let PostgreSQL answer "contains" searches without reading the whole table.
 * SQLite has no equivalent index type, so they exist only in the generated schema.
 */
const SEARCH_INDEXES = ['firstName', 'lastName', 'email', 'companyName']
  .map(
    (field) =>
      `  @@index([${field}(ops: raw("gin_trgm_ops"))], type: Gin, map: "Customer_${field}_trgm_idx")\n`,
  )
  .join('');

/**
 * Prisma cannot choose a database provider at run time, so PostgreSQL needs its own schema file.
 * Generating it keeps the models defined once. `--check` only reports whether it is current.
 */
runScript(() => {
  const models = readFileSync(SOURCE, 'utf8').replaceAll('\r\n', '\n').split('\ngenerator ')[1];
  if (!models?.includes('provider = "sqlite"')) throw new Error(`Unexpected content in ${SOURCE}`);
  const expected =
    '// Generated from ../schema.prisma by `npm run db:sync-postgres`. Do not edit.\n\ngenerator ' +
    models
      .replace('provider = "sqlite"', 'provider = "postgresql"')
      .replace(/\n}\n$/, `\n${SEARCH_INDEXES}}\n`);
  if (!expected.includes(SEARCH_INDEXES)) throw new Error('Customer must be the last model');

  if (process.argv.includes('--check')) {
    const current = existsSync(TARGET) ? readFileSync(TARGET, 'utf8') : '';
    if (current.replaceAll('\r\n', '\n') !== expected) {
      throw new Error('The PostgreSQL schema is out of date; run "npm run db:sync-postgres"');
    }
    console.log('The PostgreSQL schema is current.');
    return;
  }
  mkdirSync(path.dirname(TARGET), { recursive: true });
  writeFileSync(TARGET, expected);
  console.log(`Wrote ${path.relative(ROOT, TARGET)}`);
});
