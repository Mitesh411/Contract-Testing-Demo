import path from 'node:path';
import { BASELINE_SPEC, compareSpecs, CURRENT_SPEC, describeFindings } from './lib/compatibility';
import { runScript } from './lib/environment';
import { ROOT, writeReport } from './lib/report';

/** Usage: check-compatibility.ts [previous.yaml] [updated.yaml] */
runScript(() => {
  const [previous = BASELINE_SPEC, updated = CURRENT_SPEC] = process.argv.slice(2);
  const assessment = compareSpecs(previous, updated);
  const { findings, blocksRelease } = assessment;
  const label = (file: string) => path.relative(ROOT, path.resolve(file));
  const summary = `${label(previous)} -> ${label(updated)}: ${findings.length} change(s), release ${
    blocksRelease ? 'BLOCKED' : 'allowed'
  }.`;
  const file = writeReport({
    name: 'compatibility',
    title: 'API compatibility',
    passed: !blocksRelease,
    summary,
    columns: ['Status', 'Release', 'Change', 'Rule', 'Operations'],
    rows: findings.map((finding) => [
      finding.status,
      finding.blocksRelease ? 'BLOCKED' : 'ALLOWED',
      finding.description,
      finding.rule,
      [...new Set(finding.operations)].join('\n'),
    ]),
  });
  console.log(summary);
  if (findings.length > 0) console.log(describeFindings(assessment));
  console.log(`Report: ${file}`);
  if (blocksRelease) process.exitCode = 1;
});
