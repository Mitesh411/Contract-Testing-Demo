import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './report';

/** Loads .env when present. Variables that are already set win. */
export function loadEnvironment(): void {
  const file = path.join(ROOT, '.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Reports an unexpected error and makes the process fail. */
export function runScript(main: () => Promise<void> | void): void {
  Promise.resolve()
    .then(main)
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });
}
