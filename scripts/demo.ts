import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { OpenAPIV3 } from 'openapi-types';
import { stringify } from 'yaml';
import { renameResponseField } from '../apps/provider/tests/support/pact-verification';
import { loadOpenApiDocument } from '../apps/provider/src/validators/openapi-contract';
import { compareSpecs, CURRENT_SPEC, describeFindings } from './lib/compatibility';
import { runScript } from './lib/environment';
import { verifyAndReport } from './lib/provider-verification';
import { ROOT } from './lib/report';

const heading = (text: string) => console.log(`\n=== ${text} ===\n`);

function expectOutcome(asExpected: boolean, message: string): void {
  if (!asExpected) throw new Error(`Demo did not behave as expected: ${message}`);
  console.log(`\nDemo result: ${message}`);
}

/** Scenario 1: the consumer writes the contract and the provider honours it. */
async function success(): Promise<void> {
  heading('1. Consumer tests generate the contract');
  execFileSync(
    process.execPath,
    ['node_modules/jest/bin/jest.js', '--selectProjects', 'consumer-contract'],
    { cwd: ROOT, stdio: 'inherit' },
  );
  heading('2. The provider is verified against the contract');
  const passed = await verifyAndReport('demo-success', 'Demo: successful verification');
  expectOutcome(passed, 'consumer and provider agree.');
}

/** Scenario 2: the provider renames a field that the consumer uses. */
async function mismatch(): Promise<void> {
  heading('The provider now returns "emailAddress" instead of "email"');
  const passed = await verifyAndReport('demo-mismatch', 'Demo: contract mismatch', {
    intercept: renameResponseField('email', 'emailAddress'),
  });
  expectOutcome(!passed, 'the mismatch was detected before release.');
}

/** Scenario 3: a change that no known consumer notices, but that breaks the published API. */
async function breakingChange(): Promise<void> {
  heading('1. Pact: the provider renames "address", which customer-consumer does not use');
  const pactPassed = await verifyAndReport('demo-breaking-change', 'Demo: unused field renamed', {
    intercept: renameResponseField('address', 'streetAddress'),
  });

  heading('2. OpenAPI: the same change compared with the current specification');
  const document = loadOpenApiDocument(CURRENT_SPEC);
  const customer = document.components?.schemas?.['Customer'] as OpenAPIV3.SchemaObject;
  const properties = customer.properties ?? {};
  properties['streetAddress'] = properties['address']!;
  delete properties['address'];
  customer.required = customer.required?.map((n) => (n === 'address' ? 'streetAddress' : n)) ?? [];

  const directory = mkdtempSync(path.join(tmpdir(), 'openapi-demo-'));
  try {
    const updated = path.join(directory, 'openapi.yaml');
    writeFileSync(updated, stringify(document));
    const assessment = compareSpecs(CURRENT_SPEC, updated);
    console.log(describeFindings(assessment));
    expectOutcome(
      pactPassed && assessment.blocksRelease,
      'Pact passed, but the OpenAPI comparison blocked the release. You need both.',
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const demos: Record<string, () => Promise<void>> = {
  success,
  mismatch,
  'breaking-change': breakingChange,
};

runScript(async () => {
  const demo = demos[process.argv[2] ?? ''];
  if (!demo) throw new Error(`Usage: demo.ts <${Object.keys(demos).join('|')}>`);
  await demo();
});
