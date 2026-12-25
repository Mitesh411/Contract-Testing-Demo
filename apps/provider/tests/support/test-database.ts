import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { createPrismaClient } from '../../src/config/database';

const PROVIDER_ROOT = path.resolve(__dirname, '../..');
const DIRECTORY_VARIABLE = 'TEST_DATABASE_DIRECTORY';
const TEMPLATE = 'template.db';

export interface TestDatabase {
  prisma: PrismaClient;
  close(): Promise<void>;
}

/**
 * Applies the real migrations once to a template database in a temporary directory. The path is
 * passed on in an environment variable, which Jest workers inherit.
 */
export function prepareDatabaseTemplate(): void {
  if (process.env[DIRECTORY_VARIABLE]) return;
  const directory = mkdtempSync(path.join(tmpdir(), 'contract-demo-'));
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: PROVIDER_ROOT,
    env: {
      ...process.env,
      DB_PROVIDER: 'sqlite',
      DATABASE_URL: databaseUrl(directory, TEMPLATE),
    },
    stdio: 'pipe',
  });
  process.env[DIRECTORY_VARIABLE] = directory;
}

export function removeDatabaseTemplate(): void {
  const directory = process.env[DIRECTORY_VARIABLE];
  if (!directory) return;
  rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  delete process.env[DIRECTORY_VARIABLE];
}

/** Gives the caller a private, migrated and empty database. */
export function createTestDatabase(): TestDatabase {
  const directory = process.env[DIRECTORY_VARIABLE];
  if (!directory) throw new Error('Call prepareDatabaseTemplate() before createTestDatabase()');
  const file = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`;
  copyFileSync(path.join(directory, TEMPLATE), path.join(directory, file));
  const prisma = createPrismaClient(databaseUrl(directory, file));
  return { prisma, close: () => prisma.$disconnect() };
}

function databaseUrl(directory: string, file: string): string {
  return `file:${path.join(directory, file).replaceAll('\\', '/')}`;
}
