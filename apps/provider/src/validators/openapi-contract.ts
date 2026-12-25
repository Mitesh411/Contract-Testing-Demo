import { readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import type { OpenAPIV3 } from 'openapi-types';
import { parse } from 'yaml';
import type { ErrorDetail } from '../models/customer';

const DOCUMENT_ID = 'openapi';
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export const OPENAPI_PATH = path.resolve(__dirname, '../../../../docs/openapi.yaml');

export interface DocumentedOperation {
  operationId: string;
  method: (typeof HTTP_METHODS)[number];
  /** Path template as written in the spec, e.g. /api/v1/customers/{id}. */
  path: string;
  definition: OpenAPIV3.OperationObject;
}

export interface RequestValidators {
  path: ValidateFunction;
  query: ValidateFunction;
  body: ValidateFunction | undefined;
}

export function loadOpenApiDocument(file: string = OPENAPI_PATH): OpenAPIV3.Document {
  return parse(readFileSync(file, 'utf8')) as OpenAPIV3.Document;
}

/**
 * Compiles validators from the OpenAPI document, so request rules exist only in the spec.
 * Nothing in the provider repeats a field name, length or enum value for validation.
 */
export class OpenApiContract {
  readonly operations: ReadonlyMap<string, DocumentedOperation>;
  private readonly bodyAjv: Ajv;
  private readonly parameterAjv: Ajv;

  constructor(readonly document: OpenAPIV3.Document) {
    this.bodyAjv = this.createAjv({});
    // Path and query values arrive as strings, so they are coerced and defaulted.
    this.parameterAjv = this.createAjv({ coerceTypes: true, useDefaults: true });
    this.operations = this.indexOperations();
  }

  requestValidators(operationId: string): RequestValidators {
    const operation = this.getOperation(operationId);
    return {
      path: this.compileParameters(operation, 'path'),
      query: this.compileParameters(operation, 'query'),
      body: operation.definition.requestBody
        ? this.compilePointer([
            'paths',
            operation.path,
            operation.method,
            'requestBody',
            'content',
            'application/json',
            'schema',
          ])
        : undefined,
    };
  }

  /** Compiles any schema in the document, addressed by its path segments. */
  compilePointer(segments: string[]): ValidateFunction {
    const pointer = segments
      .map((segment) => encodeURIComponent(segment.replaceAll('~', '~0').replaceAll('/', '~1')))
      .join('/');
    return this.bodyAjv.compile({ $ref: `${DOCUMENT_ID}#/${pointer}` });
  }

  getOperation(operationId: string): DocumentedOperation {
    const operation = this.operations.get(operationId);
    if (!operation) throw new Error(`Operation "${operationId}" is not documented in OpenAPI`);
    return operation;
  }

  /** Follows a local `$ref`; returns the value itself when it is not a reference. */
  resolve<T extends object>(value: T | OpenAPIV3.ReferenceObject): T {
    if (!('$ref' in value)) return value;
    const target = value.$ref
      .replace(/^#\//, '')
      .split('/')
      .reduce<unknown>(
        (node, key) => (node as Record<string, unknown> | undefined)?.[key],
        this.document,
      );
    if (!target) throw new Error(`Cannot resolve ${value.$ref}`);
    return this.resolve(target as T | OpenAPIV3.ReferenceObject);
  }

  private createAjv(options: { coerceTypes?: boolean; useDefaults?: boolean }): Ajv {
    // `strict` is off because OpenAPI adds keywords such as `example` to JSON Schema.
    const ajv = new Ajv({ allErrors: true, strict: false, ...options });
    addFormats(ajv);
    ajv.addSchema(this.document, DOCUMENT_ID, undefined, false);
    return ajv;
  }

  private indexOperations(): Map<string, DocumentedOperation> {
    const operations = new Map<string, DocumentedOperation>();
    for (const [route, item] of Object.entries(this.document.paths)) {
      for (const method of HTTP_METHODS) {
        const definition = item?.[method];
        if (!definition) continue;
        const { operationId } = definition;
        if (!operationId) throw new Error(`${method.toUpperCase()} ${route} has no operationId`);
        if (operations.has(operationId)) throw new Error(`Duplicate operationId "${operationId}"`);
        operations.set(operationId, { operationId, method, path: route, definition });
      }
    }
    return operations;
  }

  private compileParameters(
    operation: DocumentedOperation,
    location: 'path' | 'query',
  ): ValidateFunction {
    const declared = [
      ...(this.document.paths[operation.path]?.parameters ?? []),
      ...(operation.definition.parameters ?? []),
    ]
      .map((parameter) => this.resolve(parameter))
      .filter((parameter) => parameter.in === location);

    const properties = Object.fromEntries(
      declared.map(({ name, schema }) => {
        if (!schema) throw new Error(`Parameter "${name}" has no schema`);
        return [name, '$ref' in schema ? { $ref: `${DOCUMENT_ID}${schema.$ref}` } : schema];
      }),
    );
    const required = declared.filter((parameter) => parameter.required).map(({ name }) => name);
    return this.parameterAjv.compile({ type: 'object', properties, required });
  }
}

/** Turns Ajv errors into the `details` array of the common error response. */
export function toErrorDetails(errors: ErrorObject[] | null | undefined): ErrorDetail[] {
  return (errors ?? []).map(({ instancePath, keyword, params, message }) => {
    const parent = instancePath.slice(1).replaceAll('/', '.');
    const child = (name: unknown) => [parent, String(name)].filter(Boolean).join('.');
    switch (keyword) {
      case 'required':
        return { field: child(params['missingProperty']), message: 'is required' };
      case 'additionalProperties':
        return { field: child(params['additionalProperty']), message: 'is not allowed' };
      case 'enum':
        return {
          field: parent,
          message: `must be one of: ${(params['allowedValues'] as unknown[]).join(', ')}`,
        };
      default:
        return { field: parent, message: message ?? 'is invalid' };
    }
  });
}
