import { readFileSync } from 'node:fs';
import path from 'node:path';
import SwaggerParser from '@apidevtools/swagger-parser';
import type { OpenAPIV3 } from 'openapi-types';
import {
  loadOpenApiDocument,
  OpenApiContract,
  toErrorDetails,
} from '../apps/provider/src/validators/openapi-contract';
import { CURRENT_SPEC } from './lib/compatibility';
import { runScript } from './lib/environment';
import { ROOT, writeReport } from './lib/report';

const GENERATED_TYPES = path.join(ROOT, 'apps/provider/src/models/openapi.generated.ts');

/** The document follows the OpenAPI 3.0 specification and every reference resolves. */
async function checkStructure(): Promise<string[]> {
  try {
    await SwaggerParser.validate(CURRENT_SPEC);
    return [];
  } catch (error) {
    return [(error as Error).message];
  }
}

/** Every operation is described and declares its success and error responses. */
function checkCompleteness(contract: OpenApiContract): string[] {
  return [...contract.operations.values()].flatMap(({ operationId, definition }) => {
    const codes = Object.keys(definition.responses);
    return [
      !definition.summary && `${operationId}: no summary`,
      !definition.tags?.length && `${operationId}: no tag`,
      !codes.some((code) => code.startsWith('2')) && `${operationId}: no success response`,
      !codes.includes('500') && `${operationId}: no 500 response`,
    ].filter((problem) => typeof problem === 'string');
  });
}

/** Every request and response body has at least one example, and all examples are valid. */
function checkExamples(contract: OpenApiContract): string[] {
  const problems: string[] = [];

  const checkMedia = (label: string, media: OpenAPIV3.MediaTypeObject | undefined): void => {
    if (!media) return;
    const examples = [
      ...(media.example === undefined ? [] : [media.example as unknown]),
      ...Object.values(media.examples ?? {}).map((e) => contract.resolve(e).value as unknown),
    ];
    if (examples.length === 0) problems.push(`${label}: no example`);

    const reference = (media.schema as OpenAPIV3.ReferenceObject | undefined)?.$ref;
    if (!reference) {
      problems.push(`${label}: the schema must be a named component`);
      return;
    }
    const validate = contract.compilePointer(reference.replace('#/', '').split('/'));
    for (const example of examples) {
      if (validate(example)) continue;
      const details = toErrorDetails(validate.errors).map((e) => `${e.field} ${e.message}`);
      problems.push(`${label}: invalid example (${details.join('; ')})`);
    }
  };

  for (const { operationId, definition } of contract.operations.values()) {
    if (definition.requestBody) {
      const body = contract.resolve(definition.requestBody);
      checkMedia(`${operationId} request`, body.content['application/json']);
    }
    for (const [status, response] of Object.entries(definition.responses)) {
      const { content } = contract.resolve(response);
      checkMedia(`${operationId} ${status}`, content?.['application/json']);
    }
  }
  return problems;
}

/** The committed TypeScript models match the document. */
async function checkGeneratedTypes(): Promise<string[]> {
  const { default: openapiTS, astToString, COMMENT_HEADER } = await import('openapi-typescript');
  const expected =
    COMMENT_HEADER + astToString(await openapiTS(readFileSync(CURRENT_SPEC, 'utf8')));
  const normalize = (text: string) => text.replaceAll('\r\n', '\n').trim();
  return normalize(expected) === normalize(readFileSync(GENERATED_TYPES, 'utf8'))
    ? []
    : ['openapi.generated.ts is out of date; run "npm run openapi:types"'];
}

runScript(async () => {
  const contract = new OpenApiContract(loadOpenApiDocument(CURRENT_SPEC));
  const checks: [string, string[]][] = [
    ['OpenAPI 3.0 structure and references', await checkStructure()],
    ['Operations are fully described', checkCompleteness(contract)],
    ['Examples exist and match their schemas', checkExamples(contract)],
    ['Generated TypeScript models are current', await checkGeneratedTypes()],
  ];
  const passed = checks.every(([, problems]) => problems.length === 0);
  for (const [name, problems] of checks) {
    console.log(`${problems.length === 0 ? 'PASS' : 'FAIL'}  ${name}`);
    problems.forEach((problem) => console.log(`      ${problem}`));
  }
  const file = writeReport({
    name: 'openapi-validation',
    title: 'OpenAPI validation',
    passed,
    summary: `${contract.operations.size} operations checked.`,
    columns: ['Check', 'Result', 'Problems'],
    rows: checks.map(([name, problems]) => [
      name,
      problems.length === 0 ? 'PASSED' : 'FAILED',
      problems.join('\n'),
    ]),
  });
  console.log(`Report: ${file}`);
  if (!passed) process.exitCode = 1;
});
