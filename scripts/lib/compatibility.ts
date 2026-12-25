import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ROOT } from './report';

export const BASELINE_SPEC = path.join(ROOT, 'contracts/openapi-baseline/openapi.yaml');
export const CURRENT_SPEC = path.join(ROOT, 'docs/openapi.yaml');

const SEVERITY = ['COMPATIBLE', 'POTENTIALLY_BREAKING', 'BREAKING'] as const;
export type CompatibilityStatus = (typeof SEVERITY)[number];

export interface Finding {
  rule: string;
  description: string;
  operations: string[];
  status: CompatibilityStatus;
  /** True when a release must stop, which can also apply to a potentially breaking change. */
  blocksRelease: boolean;
}

export interface Assessment {
  status: CompatibilityStatus;
  blocksRelease: boolean;
  findings: Finding[];
}

interface OasdiffChange {
  id: string;
  text: string;
  /** 1 = info, 2 = warning, 3 = error. */
  level: number;
  operation?: string;
  path?: string;
}

/**
 * Changes that hurt only some consumers. oasdiff decides whether the release is blocked; this
 * list changes the label only.
 */
const DEPENDS_ON_CONSUMER = new Set([
  'response-required-property-added',
  'response-required-property-removed',
  'response-success-status-removed',
  'response-property-enum-value-added',
]);

/** Compares two OpenAPI files with oasdiff and classifies every difference. */
export function compareSpecs(previous: string, updated: string): Assessment {
  // oasdiff reads "d:\spec.yaml" as "<git revision>:<path>", so it gets relative names instead.
  const directory = mkdtempSync(path.join(tmpdir(), 'oasdiff-'));
  try {
    copyFileSync(previous, path.join(directory, 'previous.yaml'));
    copyFileSync(updated, path.join(directory, 'updated.yaml'));
    const output = execFileSync(
      process.execPath,
      [
        require.resolve('@oasdiff/oasdiff/bin/oasdiff.js'),
        'changelog',
        'previous.yaml',
        'updated.yaml',
        '--format',
        'json',
      ],
      { cwd: directory, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 },
    );
    return assess(JSON.parse(output.trim() || '[]') as OasdiffChange[]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function assess(changes: OasdiffChange[]): Assessment {
  const findings = new Map<string, Finding>();
  for (const change of changes) {
    // A change to a shared schema is reported for each operation; list it once.
    const key = `${change.id}|${change.text}`;
    const operation = [change.operation, change.path].filter(Boolean).join(' ');
    const existing = findings.get(key);
    if (existing) {
      existing.operations.push(operation);
      continue;
    }
    findings.set(key, {
      rule: change.id,
      description: change.text,
      operations: [operation],
      status: classify(change, changes),
      blocksRelease: change.level === 3,
    });
  }
  const list = [...findings.values()];
  return {
    status: worst(list.map(({ status }) => status)),
    blocksRelease: list.some(({ blocksRelease }) => blocksRelease),
    findings: list,
  };
}

function classify(change: OasdiffChange, all: OasdiffChange[]): CompatibilityStatus {
  // OpenAPI cannot express a rename. A removal together with an addition is treated as one.
  const looksLikeRename =
    change.id === 'response-required-property-removed' &&
    all.some(
      (other) =>
        /^response-(required|optional)-property-added$/.test(other.id) &&
        other.path === change.path &&
        other.operation === change.operation,
    );
  if (looksLikeRename) return 'BREAKING';
  if (DEPENDS_ON_CONSUMER.has(change.id) || change.level === 2) return 'POTENTIALLY_BREAKING';
  return change.level === 3 ? 'BREAKING' : 'COMPATIBLE';
}

function worst(statuses: CompatibilityStatus[]): CompatibilityStatus {
  return SEVERITY[Math.max(0, ...statuses.map((status) => SEVERITY.indexOf(status)))]!;
}

export function describeFindings({ findings }: Assessment): string {
  return findings
    .map(
      ({ status, rule, description, operations }) =>
        `${status} ${description} [${rule}]\n    in ${[...new Set(operations)].join(', ')}`,
    )
    .join('\n');
}
