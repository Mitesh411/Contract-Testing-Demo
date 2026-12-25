import type { OpenAPIV3 } from 'openapi-types';
import type { Response } from 'supertest';
import {
  loadOpenApiDocument,
  OpenApiContract,
  toErrorDetails,
} from '../../src/validators/openapi-contract';

/**
 * Responses are checked against a stricter copy of the spec that forbids unknown properties.
 * The published spec stays open, because consumers must tolerate new fields, but the provider
 * itself may not return a field that nobody documented.
 */
function forbidUndocumentedProperties(document: OpenAPIV3.Document): OpenAPIV3.Document {
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const schema = node as Record<string, unknown>;
    if (schema['type'] === 'object' && schema['properties']) {
      schema['additionalProperties'] ??= false;
    }
    Object.values(schema).forEach(visit);
  };
  const strict = structuredClone(document);
  visit(strict.components?.schemas);
  return strict;
}

const contract = new OpenApiContract(forbidUndocumentedProperties(loadOpenApiDocument()));

/** Returns every way in which a response departs from its documentation. */
export function findResponseViolations(operationId: string, response: Response): string[] {
  const { definition } = contract.getOperation(operationId);
  const documented = definition.responses[String(response.status)];
  if (!documented) return [`status ${response.status} is not documented for ${operationId}`];

  const { content, headers = {} } = contract.resolve(documented);
  const violations: string[] = [];

  for (const [name, header] of Object.entries(headers)) {
    if (contract.resolve(header).required && !response.headers[name.toLowerCase()]) {
      violations.push(`header ${name} is missing`);
    }
  }

  const schema = content?.['application/json']?.schema;
  if (!schema) {
    if (response.text) violations.push('a body was returned but none is documented');
    return violations;
  }
  if (response.type !== 'application/json') {
    violations.push(`content type is "${response.type}" instead of application/json`);
  }
  // Every documented body refers to a named schema.
  const name = (schema as OpenAPIV3.ReferenceObject).$ref.split('/').at(-1) ?? '';
  const validate = contract.compilePointer(['components', 'schemas', name]);
  if (!validate(response.body)) {
    violations.push(...toErrorDetails(validate.errors).map((e) => `${e.field} ${e.message}`));
  }
  return violations;
}

export function expectDocumentedResponse(operationId: string, response: Response): void {
  expect(findResponseViolations(operationId, response)).toEqual([]);
}
