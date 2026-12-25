import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stringify } from 'yaml';
import {
  BASELINE_SPEC,
  compareSpecs,
  CURRENT_SPEC,
  describeFindings,
} from '../../../../scripts/lib/compatibility';
import { scenarios } from '../../../../scripts/lib/compatibility-scenarios';
import { writeReport } from '../../../../scripts/lib/report';
import { loadOpenApiDocument } from '../../src/validators/openapi-contract';

describe('released API', () => {
  it('has no release-blocking change since the baseline', () => {
    const assessment = compareSpecs(BASELINE_SPEC, CURRENT_SPEC);
    expect(assessment.findings.filter(({ blocksRelease }) => blocksRelease)).toEqual([]);
  });
});

describe('change classification', () => {
  const rows: string[][] = [];
  let failures = 0;
  let directory: string;

  beforeAll(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'openapi-changes-'));
  });
  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
    writeReport({
      name: 'compatibility-scenarios',
      title: 'API change classification',
      passed: failures === 0,
      summary: 'How each kind of change to the API is classified, using oasdiff.',
      columns: ['Change', 'Previous contract', 'Updated contract', 'Status', 'Release', 'Details'],
      rows,
    });
  });

  it.each(scenarios)('$change: $expected', (scenario) => {
    const document = loadOpenApiDocument(CURRENT_SPEC);
    scenario.apply(document);
    const updated = path.join(directory, `${scenarios.indexOf(scenario)}.yaml`);
    writeFileSync(updated, stringify(document));

    const assessment = compareSpecs(CURRENT_SPEC, updated);
    rows.push([
      scenario.change,
      scenario.previous,
      scenario.updated,
      assessment.status,
      assessment.blocksRelease ? 'BLOCKED' : 'ALLOWED',
      describeFindings(assessment),
    ]);
    const { status, blocksRelease } = assessment;
    const asExpected = status === scenario.expected && blocksRelease === scenario.blocksRelease;
    if (!asExpected) failures += 1;
    expect({ status, blocksRelease }).toEqual({
      status: scenario.expected,
      blocksRelease: scenario.blocksRelease,
    });
  });
});
