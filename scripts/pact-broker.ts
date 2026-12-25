import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { loadEnvironment, runScript } from './lib/environment';
import { ROOT } from './lib/report';

const PACTICIPANTS = {
  consumer: { name: 'customer-consumer', versionVariable: 'CONSUMER_VERSION' },
  provider: { name: 'customer-provider', versionVariable: 'PROVIDER_VERSION' },
} as const;
type Application = keyof typeof PACTICIPANTS;

const USAGE = `Usage: pact-broker.ts <command>
  publish                                  publish the consumer contract
  can-i-deploy <consumer|provider>         check a version against PACT_ENVIRONMENT
  record-deployment <consumer|provider>    record a version as deployed to PACT_ENVIRONMENT`;

function required(variable: string): string {
  const value = process.env[variable];
  if (!value) throw new Error(`${variable} is not set. See "Pact Broker" in README.md.`);
  return value;
}

/** The CLI reads the broker URL and token from the environment, so neither appears in `ps`. */
function broker(...args: string[]): void {
  required('PACT_BROKER_BASE_URL');
  // An empty value, as in .env.example, would otherwise be sent as an empty credential.
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name, value]) => !(name.startsWith('PACT_BROKER_') && value === ''),
    ),
  );
  const cli = path.join(ROOT, 'node_modules/@pact-foundation/pact-cli/bin/pact.js');
  const { status, error } = spawnSync(process.execPath, [cli, 'broker', ...args], {
    stdio: 'inherit',
    env: environment,
    cwd: ROOT,
  });
  if (error) throw error;
  if (status !== 0) process.exitCode = status ?? 1;
}

function selectApplication(value: string | undefined): (typeof PACTICIPANTS)[Application] {
  if (value !== 'consumer' && value !== 'provider') throw new Error(USAGE);
  return PACTICIPANTS[value];
}

runScript(() => {
  loadEnvironment();
  const [command, application] = process.argv.slice(2);
  const environment = process.env['PACT_ENVIRONMENT'] || 'test';

  switch (command) {
    case 'publish': {
      const branch = process.env['GIT_BRANCH'];
      broker(
        'publish',
        'contracts/pacts',
        '--consumer-app-version',
        required('CONSUMER_VERSION'),
        ...(branch ? ['--branch', branch] : []),
      );
      break;
    }
    case 'can-i-deploy':
    case 'record-deployment': {
      const { name, versionVariable } = selectApplication(application ?? 'consumer');
      broker(
        command,
        '--pacticipant',
        name,
        '--version',
        required(versionVariable),
        command === 'can-i-deploy' ? '--to-environment' : '--environment',
        environment,
      );
      break;
    }
    default:
      throw new Error(USAGE);
  }
});
