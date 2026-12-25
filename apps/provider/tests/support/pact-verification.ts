import { existsSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Verifier, type VerifierOptions } from '@pact-foundation/pact';
import express, { type RequestHandler } from 'express';
import pino from 'pino';
import { createApp } from '../../src/app';
import { createProviderStates } from './provider-states';
import { createTestDatabase } from './test-database';

export const PACT_FILE = path.resolve(
  __dirname,
  '../../../../contracts/pacts/customer-consumer-customer-provider.json',
);

export interface VerificationOptions {
  /** Runs before the provider; lets a demo or test simulate a provider that broke its contract. */
  intercept?: RequestHandler;
  /** Read contracts from the Pact Broker and, in CI, publish the results to it. */
  useBroker?: boolean;
}

function localContract(): Partial<VerifierOptions> {
  if (!existsSync(PACT_FILE)) {
    throw new Error(`No contract at ${PACT_FILE}. Run "npm run test:consumer" first.`);
  }
  return { pactUrls: [PACT_FILE] };
}

/** Results are published only from CI, so a laptop cannot mark a version as verified. */
function brokerContracts(): Partial<VerifierOptions> {
  const { env } = process;
  if (!env['PACT_BROKER_BASE_URL']) throw new Error('PACT_BROKER_BASE_URL is not set');
  const publish = env['CI'] === 'true';
  if (publish && !env['PROVIDER_VERSION']) {
    throw new Error('PROVIDER_VERSION is required to publish verification results');
  }
  return {
    pactBrokerUrl: env['PACT_BROKER_BASE_URL'],
    ...(env['PACT_BROKER_TOKEN'] && { pactBrokerToken: env['PACT_BROKER_TOKEN'] }),
    consumerVersionSelectors: [
      { mainBranch: true },
      { matchingBranch: true },
      { deployedOrReleased: true },
    ],
    publishVerificationResult: publish,
    ...(env['PROVIDER_VERSION'] && { providerVersion: env['PROVIDER_VERSION'] }),
    ...(env['GIT_BRANCH'] && { providerVersionBranch: env['GIT_BRANCH'] }),
  };
}

/** Starts the provider on a free port with its own database and replays the contract against it. */
export async function verifyProvider({
  intercept,
  useBroker = false,
}: VerificationOptions = {}): Promise<void> {
  if (useBroker && intercept) {
    throw new Error('Results of a modified provider must never reach the Pact Broker');
  }
  const source = useBroker ? brokerContracts() : localContract();
  const database = createTestDatabase();
  const app = express();
  if (intercept) app.use(intercept);
  app.use(createApp({ prisma: database.prisma, logger: pino({ level: 'silent' }) }));

  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve).once('error', reject);
    });
    const { port } = server.address() as AddressInfo;
    await new Verifier({
      provider: 'customer-provider',
      providerBaseUrl: `http://127.0.0.1:${port}`,
      stateHandlers: createProviderStates(database.prisma),
      logLevel: 'error',
      ...source,
    }).verifyProvider();
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await database.close();
  }
}

/**
 * The verifier rejects with a JSON message. This reduces it to a list of mismatches for each
 * interaction description. Any other error, such as a missing contract, is thrown again.
 */
export function readMismatches(error: unknown): Map<string, string[]> {
  const result = new Map<string, string[]>();
  let parsed: VerifierFailure;
  try {
    parsed = JSON.parse((error as Error).message) as VerifierFailure;
  } catch {
    throw error;
  }
  for (const { interaction, mismatch } of parsed.errors) {
    // "Verifying a pact between A and B Given <state> - <description>"
    const description = interaction.split(' - ').slice(1).join(' - ') || interaction;
    const details = mismatch.mismatches?.map((item) =>
      item.path ? `${item.path}: ${item.mismatch}` : item.mismatch,
    );
    result.set(description, details ?? [JSON.stringify(mismatch)]);
  }
  return result;
}

interface VerifierFailure {
  errors: {
    interaction: string;
    mismatch: { mismatches?: { path?: string; mismatch: string }[] };
  }[];
}

/** Simulates a provider release that renames one field in every response. */
export function renameResponseField(from: string, to: string): RequestHandler {
  const rename = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(rename);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key === from ? to : key, rename(child)]),
    );
  };
  return (_req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body: unknown) => json(rename(body));
    next();
  };
}
