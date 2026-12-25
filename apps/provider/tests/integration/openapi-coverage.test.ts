import type { Router } from 'express';
import type { Response } from 'supertest';
import type { CustomerController } from '../../src/controllers/customer.controller';
import { createCustomerRouter } from '../../src/routes/customer.routes';
import { loadOpenApiDocument, OpenApiContract } from '../../src/validators/openapi-contract';
import { customer } from '../support/customer.fixture';
import { findResponseViolations } from '../support/openapi-response';

const PREFIX = '/api/v1/customers';

interface RouteLayer {
  route?: { path: string; methods: Record<string, boolean> };
}

function implementedRoutes(router: Router): string[] {
  return (router.stack as unknown as RouteLayer[]).flatMap(({ route }) =>
    route
      ? Object.keys(route.methods).map((method) => {
          const path = route.path === '/' ? '' : route.path.replace(/:(\w+)/g, '{$1}');
          return `${method} ${PREFIX}${path}`;
        })
      : [],
  );
}

describe('OpenAPI and implementation', () => {
  const contract = new OpenApiContract(loadOpenApiDocument());

  it('implements exactly the documented customer routes', () => {
    const noop = () => undefined;
    const controller = new Proxy({}, { get: () => noop }) as CustomerController;
    const documented = [...contract.operations.values()]
      .filter(({ path }) => path.startsWith(PREFIX))
      .map(({ method, path }) => `${method} ${path}`);
    expect(implementedRoutes(createCustomerRouter(controller, contract)).sort()).toEqual(
      documented.sort(),
    );
  });
});

/** Proves that the response check used by the API tests can fail. */
describe('response check', () => {
  const respond = (data: object, status = 200) =>
    ({
      status,
      type: 'application/json',
      headers: {},
      text: 'x',
      body: { success: true, data },
    }) as unknown as Response;
  const { email, ...withoutEmail } = customer();

  it.each([
    ['nothing for a valid response', respond(customer()), []],
    ['a missing field', respond(withoutEmail), ['data.email is required']],
    [
      'an undocumented field',
      respond({ ...customer(), emailAddress: email }),
      ['data.emailAddress is not allowed'],
    ],
    [
      'an invalid date',
      respond({ ...customer(), createdAt: 'yesterday' }),
      ['data.createdAt must match format "date-time"'],
    ],
    [
      'an undocumented status',
      respond(customer(), 202),
      ['status 202 is not documented for getCustomer'],
    ],
  ])('finds %s', (_case, response, violations) => {
    expect(findResponseViolations('getCustomer', response)).toEqual(violations);
  });
});
