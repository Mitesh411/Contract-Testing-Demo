import type { Express } from 'express';
import pino from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { CreateCustomerRequest, Customer, ErrorResponse } from '../../src/models/customer';
import { customerRequest, UNKNOWN_ID } from '../support/customer.fixture';
import { expectDocumentedResponse } from '../support/openapi-response';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

const URL = '/api/v1/customers';

let database: TestDatabase;
let app: Express;

beforeAll(() => {
  database = createTestDatabase();
  app = createApp({ prisma: database.prisma, logger: pino({ level: 'silent' }) });
});
beforeEach(() => database.prisma.customer.deleteMany());
afterAll(() => database.close());

async function createCustomer(overrides: Partial<CreateCustomerRequest> = {}): Promise<Customer> {
  const response = await request(app).post(URL).send(customerRequest(overrides)).expect(201);
  return response.body.data as Customer;
}

const names = (customers: Customer[]) => customers.map(({ firstName }) => firstName);

describe('POST /customers', () => {
  it('creates a customer that can be read back', async () => {
    const response = await request(app).post(URL).send(customerRequest());
    expect(response.status).toBe(201);
    expectDocumentedResponse('createCustomer', response);
    expect(response.body.data).toMatchObject(customerRequest());

    const saved = await request(app).get(response.headers['location'] as string);
    expect(saved.body.data).toEqual(response.body.data);
  });

  it('returns 422 with one detail per problem', async () => {
    const response = await request(app).post(URL).send({ firstName: 'Asha', email: 'nope' });
    expect(response.status).toBe(422);
    expectDocumentedResponse('createCustomer', response);
    const { details } = (response.body as ErrorResponse).error;
    expect(details.map(({ field }) => field).sort()).toEqual(['email', 'lastName', 'phoneNumber']);
  });

  it('returns 409 for a duplicate email regardless of case', async () => {
    await createCustomer();
    const duplicate = customerRequest({ email: 'ASHA.RAO@example.com' });
    const response = await request(app).post(URL).send(duplicate);
    expect(response.status).toBe(409);
    expectDocumentedResponse('createCustomer', response);
  });

  it.each([
    ['malformed JSON', 'application/json', '{"firstName":'],
    ['a body that is not JSON', 'text/plain', 'hello'],
  ])('returns 400 for %s', async (_case, contentType, body) => {
    const response = await request(app).post(URL).set('Content-Type', contentType).send(body);
    expect(response.status).toBe(400);
    expectDocumentedResponse('createCustomer', response);
  });
});

describe('text that a database cannot store', () => {
  it('still accepts emoji, accents and line breaks', async () => {
    const text = { firstName: 'Zoë 😀', address: '1 High Street\nFlat 2' };
    expect(await createCustomer(text)).toMatchObject(text);
  });

  it('names the field', async () => {
    const response = await request(app)
      .post(URL)
      .send(customerRequest({ city: 'a\u0000b' }));
    expect(response.body.error.details).toEqual([
      { field: 'city', message: 'contains characters that cannot be stored' },
    ]);
  });

  it.each(['a\u0000b', 'a\ud800b'])('returns 422 for %j in a body', async (firstName) => {
    const response = await request(app).post(URL).send(customerRequest({ firstName }));
    expect(response.status).toBe(422);
    expectDocumentedResponse('createCustomer', response);
  });

  it.each(['?city=%00', '?country=%00', '/search?q=a%00b'])('returns 400 for %s', async (query) => {
    const response = await request(app).get(`${URL}${query}`);
    expect(response.status).toBe(400);
  });
});

describe('GET /customers', () => {
  beforeEach(async () => {
    await createCustomer({ firstName: 'Bea', email: 'bea@example.com', city: 'Dublin' });
    await createCustomer({ firstName: 'Abe', email: 'abe@example.com', status: 'INACTIVE' });
    await createCustomer({ firstName: 'Cal', email: 'cal@example.com' });
  });

  it('sorts and paginates', async () => {
    const response = await request(app)
      .get(URL)
      .query({ sortBy: 'firstName', sortOrder: 'asc', page: 2, limit: 2 });
    expect(response.status).toBe(200);
    expectDocumentedResponse('listCustomers', response);
    expect(names(response.body.data)).toEqual(['Cal']);
    expect(response.body.pagination).toEqual({ page: 2, limit: 2, totalItems: 3, totalPages: 2 });
  });

  it('reports the total on every page, including one past the end', async () => {
    const totals: number[] = [];
    for (const query of [{ limit: 2 }, { limit: 2, page: 2 }, { limit: 3 }, { page: 9 }]) {
      const response = await request(app).get(URL).query(query);
      totals.push(response.body.pagination.totalItems);
    }
    expect(totals).toEqual([3, 3, 3, 3]);
  });

  it('filters by status and city', async () => {
    const inactive = await request(app).get(URL).query({ status: 'INACTIVE' });
    const inDublin = await request(app).get(URL).query({ city: 'Dublin' });
    expect(names(inactive.body.data)).toEqual(['Abe']);
    expect(names(inDublin.body.data)).toEqual(['Bea']);
  });

  it.each([{ page: 0 }, { limit: 101 }, { page: 'x' }, { sortBy: 'phone' }, { status: 'GONE' }])(
    'returns 400 for %j',
    async (query) => {
      const response = await request(app).get(URL).query(query);
      expect(response.status).toBe(400);
      expectDocumentedResponse('listCustomers', response);
    },
  );
});

describe('GET /customers/search', () => {
  it('searches several fields, ignoring case, together with filters', async () => {
    await createCustomer({ firstName: 'Bea', lastName: 'Orchard', email: 'bea@example.com' });
    await createCustomer({ firstName: 'Abe', companyName: 'Orchard Ltd', email: 'a@example.com' });
    await createCustomer({
      firstName: 'Cal',
      lastName: 'Orchard',
      email: 'c@example.com',
      status: 'INACTIVE',
    });
    const response = await request(app)
      .get(`${URL}/search`)
      .query({ q: 'ORCH', status: 'ACTIVE', sortBy: 'firstName', sortOrder: 'asc' });
    expect(response.status).toBe(200);
    expectDocumentedResponse('searchCustomers', response);
    expect(names(response.body.data)).toEqual(['Abe', 'Bea']);
  });

  it('requires search text', async () => {
    const response = await request(app).get(`${URL}/search`);
    expect(response.status).toBe(400);
    expectDocumentedResponse('searchCustomers', response);
  });
});

describe('PUT and PATCH /customers/{id}', () => {
  it('replaces everything with PUT', async () => {
    const { id, createdAt } = await createCustomer();
    const replacement = {
      firstName: 'New',
      lastName: 'Name',
      email: 'new@example.com',
      phoneNumber: '5550100',
      status: 'INACTIVE',
    };
    const response = await request(app).put(`${URL}/${id}`).send(replacement);
    expect(response.status).toBe(200);
    expectDocumentedResponse('replaceCustomer', response);
    expect(response.body.data).toMatchObject({ ...replacement, id, createdAt, city: null });
  });

  it('changes only the given fields with PATCH', async () => {
    const before = await createCustomer();
    const response = await request(app).patch(`${URL}/${before.id}`).send({ city: null });
    expect(response.status).toBe(200);
    expectDocumentedResponse('updateCustomer', response);
    expect(response.body.data).toEqual({
      ...before,
      city: null,
      updatedAt: response.body.data.updatedAt,
    });
  });

  it('returns 409 when the new email belongs to someone else', async () => {
    await createCustomer({ email: 'taken@example.com' });
    const { id } = await createCustomer();
    const response = await request(app).patch(`${URL}/${id}`).send({ email: 'taken@example.com' });
    expect(response.status).toBe(409);
    expectDocumentedResponse('updateCustomer', response);
  });

  it('returns 422 for an invalid payload', async () => {
    const { id } = await createCustomer();
    const put = await request(app).put(`${URL}/${id}`).send({ firstName: 'Only' });
    const patch = await request(app).patch(`${URL}/${id}`).send({});
    expect([put.status, patch.status]).toEqual([422, 422]);
    expectDocumentedResponse('replaceCustomer', put);
    expectDocumentedResponse('updateCustomer', patch);
  });
});

describe('DELETE /customers/{id}', () => {
  it('deletes a customer', async () => {
    const { id } = await createCustomer();
    const response = await request(app).delete(`${URL}/${id}`);
    expect(response.status).toBe(204);
    expectDocumentedResponse('deleteCustomer', response);
    await request(app).get(`${URL}/${id}`).expect(404);
  });
});

describe('unknown and invalid ids', () => {
  const operations = [
    { method: 'get', operationId: 'getCustomer', body: undefined },
    { method: 'put', operationId: 'replaceCustomer', body: customerRequest() },
    { method: 'patch', operationId: 'updateCustomer', body: { city: 'Pune' } },
    { method: 'delete', operationId: 'deleteCustomer', body: undefined },
  ] as const;

  it.each(operations)('$method returns 404 or 400', async ({ method, operationId, body }) => {
    const unknown = await request(app)[method](`${URL}/${UNKNOWN_ID}`).send(body);
    const invalid = await request(app)[method](`${URL}/123`).send(body);
    expect([unknown.status, invalid.status]).toEqual([404, 400]);
    expectDocumentedResponse(operationId, unknown);
    expectDocumentedResponse(operationId, invalid);
  });
});

describe('system endpoints', () => {
  it('reports health', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expectDocumentedResponse('getHealth', response);
  });

  it('serves the OpenAPI document and Swagger UI', async () => {
    const json = await request(app).get('/api-docs.json').expect(200);
    expect(json.body.openapi).toBe('3.0.3');
    const page = await request(app).get('/api-docs/').expect(200);
    expect(page.text).toContain('swagger-ui');
  });

  it('answers an unknown route with the common error structure', async () => {
    const response = await request(app).get('/nope').expect(404);
    expect(response.body).toMatchObject({ success: false, error: { code: 'ROUTE_NOT_FOUND' } });
  });

  it('answers an unexpected failure with a documented 500', async () => {
    const broken = createApp({
      prisma: {
        customer: { count: () => Promise.reject(new Error('database is down')) },
      } as unknown as TestDatabase['prisma'],
      logger: pino({ level: 'silent' }),
    });
    const response = await request(broken).get('/health');
    expect(response.status).toBe(500);
    expectDocumentedResponse('getHealth', response);
    expect(response.text).not.toContain('database is down');
  });
});
