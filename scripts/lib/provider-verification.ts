import { readFileSync } from 'node:fs';
import {
  PACT_FILE,
  readMismatches,
  verifyProvider,
  type VerificationOptions,
} from '../../apps/provider/tests/support/pact-verification';
import {
  prepareDatabaseTemplate,
  removeDatabaseTemplate,
} from '../../apps/provider/tests/support/test-database';
import { writeReport } from './report';

/** Verifies the provider, prints a summary and writes a report. Returns true on success. */
export async function verifyAndReport(
  name: string,
  title: string,
  options: VerificationOptions = {},
): Promise<boolean> {
  prepareDatabaseTemplate();
  let mismatches: Map<string, string[]>;
  try {
    await verifyProvider(options);
    mismatches = new Map();
  } catch (error) {
    mismatches = readMismatches(error);
  } finally {
    removeDatabaseTemplate();
  }

  const passed = mismatches.size === 0;
  // Contracts from a broker are not on disk, so only the failures can be listed.
  const rows = options.useBroker
    ? [...mismatches].map(([interaction, details]) => [interaction, 'FAILED', details.join('\n')])
    : localInteractions().map((interaction) => {
        const details = mismatches.get(interaction);
        return [interaction, details ? 'FAILED' : 'PASSED', details?.join('\n') ?? ''];
      });
  const summary = passed
    ? 'The provider honours every interaction in the contract.'
    : `The provider breaks ${mismatches.size} interaction(s) of the contract.`;

  const file = writeReport({
    name,
    title,
    passed,
    summary,
    columns: ['Interaction', 'Result', 'Mismatch'],
    rows,
  });
  console.log(`\n${summary}`);
  for (const [interaction, details] of mismatches) {
    console.log(`  - ${interaction}\n      ${details.join('\n      ')}`);
  }
  console.log(`Report: ${file}`);
  return passed;
}

function localInteractions(): string[] {
  const pact = JSON.parse(readFileSync(PACT_FILE, 'utf8')) as {
    interactions: { description: string }[];
  };
  return pact.interactions.map(({ description }) => description);
}
