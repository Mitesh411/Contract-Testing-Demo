import path from 'node:path';
import { MatchersV3, PactV4, SpecificationVersion } from '@pact-foundation/pact';
import { CustomerApiClient, CustomerApiError } from '../../src/clients/customer-api.client';
import type { NewCustomer } from '../../src/schemas/customer';

const { boolean, datetime, eachLike, email, integer, like, regex, string, uuid } = MatchersV3;

const CUSTOMER_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const CUSTOMERS = '/api/v1/customers';

const pact = new PactV4({
  consumer: 'customer-consumer',
  provider: 'customer-provider',
  dir: path.resolve(__dirname, '../../../../contracts/pacts'),
  spec: SpecificationVersion.SPECIFICATION_VERSION_V4,
  logLevel: 'warn',
});

const jsonRequest = { Accept: 'application/json', 'Content-Type': 'application/json' };
const acceptJson = { Accept: 'application/json' };
// Pact requires the pattern to match the whole value, so the charset must be allowed for.
const jsonResponse = { 'Content-Type': regex(/^application\/json.*$/, 'application/json') };

const newCustomer: NewCustomer = {
  firstName: 'Asha',
  lastName: 'Rao',
  email: 'asha.rao@example.com',
  phoneNumber: '+91 98765 43210',
  companyName: 'Example Industries',
  city: 'Bengaluru',
  country: 'India',
};

/** Only fields the consumer reads. `address` and `updatedAt` are absent on purpose. */
const customer = {
  id: uuid(CUSTOMER_ID),
  firstName: string('Asha'),
  lastName: string('Rao'),
  email: email('asha.rao@example.com'),
  phoneNumber: string('+91 98765 43210'),
  companyName: string('Example Industries'),
  city: string('Bengaluru'),
  country: string('India'),
  status: regex(/^(ACTIVE|INACTIVE)$/, 'ACTIVE'),
  createdAt: datetime("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", '2026-01-01T10:00:00.000Z'),
};

const pagination = {
  page: integer(1),
  limit: integer(20),
  totalItems: integer(1),
  totalPages: integer(1),
};

const pageOfCustomers = { success: true, data: eachLike(customer), pagination };

function errorBody(code: string, details: unknown = []) {
  // The code is matched exactly because the consumer branches on it; the text is not.
  return { success: boolean(false), error: { code, message: string('Something failed'), details } };
}

const errorDetails = eachLike({ field: string('email'), message: string('is invalid') });

async function expectApiError(call: Promise<unknown>, status: number, code: string) {
  const error = await call.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(CustomerApiError);
  expect(error).toMatchObject({ status, code });
  return error as CustomerApiError;
}

describe('Customer API contract', () => {
  describe('successful interactions', () => {
    it('gets all customers', () =>
      pact
        .addInteraction()
        .given('customer exists', { id: CUSTOMER_ID })
        .uponReceiving('a request for the first page of customers')
        .withRequest('GET', CUSTOMERS, (request) =>
          request.query({ page: '1', limit: '20' }).headers(acceptJson),
        )
        .willRespondWith(200, (response) =>
          response.headers(jsonResponse).jsonBody(pageOfCustomers),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).list({ page: 1, limit: 20 });
          expect(result.data[0]).toMatchObject({ id: CUSTOMER_ID, status: 'ACTIVE' });
          expect(result.pagination.totalItems).toBe(1);
        }));

    it('gets an empty page when there are no customers', () =>
      pact
        .addInteraction()
        .given('customer database is empty')
        .uponReceiving('a request for all customers when none exist')
        .withRequest('GET', CUSTOMERS, (request) => request.headers(acceptJson))
        .willRespondWith(200, (response) =>
          response.headers(jsonResponse).jsonBody({
            success: true,
            data: [],
            pagination: { page: integer(1), limit: integer(20), totalItems: 0, totalPages: 0 },
          }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).list();
          expect(result.data).toEqual([]);
        }));

    it('gets a customer by id', () =>
      pact
        .addInteraction()
        .given('customer is active', { id: CUSTOMER_ID })
        .uponReceiving('a request for an active customer')
        .withRequest('GET', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) => request.headers(acceptJson))
        .willRespondWith(200, (response) =>
          response
            .headers(jsonResponse)
            .jsonBody({ success: true, data: { ...customer, id: CUSTOMER_ID, status: 'ACTIVE' } }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).get(CUSTOMER_ID);
          expect(result).toMatchObject({ id: CUSTOMER_ID, status: 'ACTIVE' });
        }));

    // Pact has no "optional field" matcher by design: an expectation is either verified or it
    // is not. Each variant the consumer must handle gets its own interaction instead.
    it('gets an inactive customer whose optional fields are null', () =>
      pact
        .addInteraction()
        .given('customer is inactive', { id: CUSTOMER_ID, onlyMandatoryFields: true })
        .uponReceiving('a request for an inactive customer without optional fields')
        .withRequest('GET', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) => request.headers(acceptJson))
        .willRespondWith(200, (response) =>
          response.headers(jsonResponse).jsonBody({
            success: true,
            data: {
              ...customer,
              id: CUSTOMER_ID,
              companyName: null,
              city: null,
              country: null,
              status: 'INACTIVE',
            },
          }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).get(CUSTOMER_ID);
          expect(result).toMatchObject({ companyName: null, city: null, status: 'INACTIVE' });
        }));

    it('creates a customer', () =>
      pact
        .addInteraction()
        .given('customer database is empty')
        .uponReceiving('a request to create a customer with valid data')
        .withRequest('POST', CUSTOMERS, (request) =>
          request.headers(jsonRequest).jsonBody(like(newCustomer)),
        )
        .willRespondWith(201, (response) =>
          response
            .headers({
              ...jsonResponse,
              Location: regex(
                /^\/api\/v1\/customers\/[0-9a-f-]{36}$/,
                `${CUSTOMERS}/${CUSTOMER_ID}`,
              ),
            })
            .jsonBody({
              success: true,
              data: { ...customer, firstName: 'Asha', email: newCustomer.email, status: 'ACTIVE' },
            }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).create(newCustomer);
          expect(result).toMatchObject({ id: CUSTOMER_ID, email: newCustomer.email });
        }));

    it('updates a customer', () =>
      pact
        .addInteraction()
        .given('customer exists', { id: CUSTOMER_ID })
        .uponReceiving('a request to update an existing customer')
        .withRequest('PUT', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) =>
          request
            .headers(jsonRequest)
            .jsonBody(like({ ...newCustomer, city: 'Mumbai', status: 'ACTIVE' })),
        )
        .willRespondWith(200, (response) =>
          response
            .headers(jsonResponse)
            .jsonBody({ success: true, data: { ...customer, id: CUSTOMER_ID, city: 'Mumbai' } }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).replace(CUSTOMER_ID, {
            ...newCustomer,
            city: 'Mumbai',
            status: 'ACTIVE',
          });
          expect(result.city).toBe('Mumbai');
        }));

    it('deactivates a customer', () =>
      pact
        .addInteraction()
        .given('customer is active', { id: CUSTOMER_ID })
        .uponReceiving('a request to deactivate a customer')
        .withRequest('PATCH', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) =>
          request.headers(jsonRequest).jsonBody({ status: 'INACTIVE' }),
        )
        .willRespondWith(200, (response) =>
          response.headers(jsonResponse).jsonBody({
            success: true,
            data: { ...customer, id: CUSTOMER_ID, status: 'INACTIVE' },
          }),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).setStatus(CUSTOMER_ID, 'INACTIVE');
          expect(result.status).toBe('INACTIVE');
        }));

    it('deletes a customer', () =>
      pact
        .addInteraction()
        .given('customer exists', { id: CUSTOMER_ID })
        .uponReceiving('a request to delete an existing customer')
        .withRequest('DELETE', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) =>
          request.headers(acceptJson),
        )
        .willRespondWith(204)
        .executeTest(async (server) => {
          await expect(
            new CustomerApiClient(server.url).delete(CUSTOMER_ID),
          ).resolves.toBeUndefined();
        }));

    it('searches customers', () =>
      pact
        .addInteraction()
        .given('customer exists', { id: CUSTOMER_ID })
        .uponReceiving('a search for active customers by name')
        .withRequest('GET', `${CUSTOMERS}/search`, (request) =>
          request.query({ q: 'rao', status: 'ACTIVE' }).headers(acceptJson),
        )
        .willRespondWith(200, (response) =>
          response.headers(jsonResponse).jsonBody(pageOfCustomers),
        )
        .executeTest(async (server) => {
          const result = await new CustomerApiClient(server.url).search('rao', {
            status: 'ACTIVE',
          });
          expect(result.data).toHaveLength(1);
        }));
  });

  describe('failed interactions', () => {
    it('rejects an id that is not a UUID', () =>
      pact
        .addInteraction()
        .uponReceiving('a request for a customer with an invalid UUID')
        .withRequest('GET', `${CUSTOMERS}/not-a-uuid`, (request) => request.headers(acceptJson))
        .willRespondWith(400, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('INVALID_REQUEST', errorDetails)),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).get('not-a-uuid'),
            400,
            'INVALID_REQUEST',
          ),
        ));

    it('reports a customer that does not exist', () =>
      pact
        .addInteraction()
        .given('customer does not exist', { id: UNKNOWN_ID })
        .uponReceiving('a request for a non-existing customer')
        .withRequest('GET', `${CUSTOMERS}/${UNKNOWN_ID}`, (request) => request.headers(acceptJson))
        .willRespondWith(404, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('CUSTOMER_NOT_FOUND')),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).get(UNKNOWN_ID),
            404,
            'CUSTOMER_NOT_FOUND',
          ),
        ));

    it('rejects a new customer without mandatory fields', () => {
      const incomplete = { firstName: 'Asha' };
      return pact
        .addInteraction()
        .uponReceiving('a request to create a customer without mandatory fields')
        .withRequest('POST', CUSTOMERS, (request) =>
          request.headers(jsonRequest).jsonBody(incomplete),
        )
        .willRespondWith(422, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('VALIDATION_ERROR', errorDetails)),
        )
        .executeTest(async (server) => {
          const call = new CustomerApiClient(server.url).create(incomplete as NewCustomer);
          const error = await expectApiError(call, 422, 'VALIDATION_ERROR');
          expect(error.details).not.toHaveLength(0);
        });
    });

    it('rejects a new customer with an invalid email', () => {
      const invalid = { ...newCustomer, email: 'not-an-email' };
      return pact
        .addInteraction()
        .uponReceiving('a request to create a customer with an invalid email')
        .withRequest('POST', CUSTOMERS, (request) => request.headers(jsonRequest).jsonBody(invalid))
        .willRespondWith(422, (response) =>
          response
            .headers(jsonResponse)
            .jsonBody(
              errorBody('VALIDATION_ERROR', [{ field: 'email', message: string('is invalid') }]),
            ),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).create(invalid),
            422,
            'VALIDATION_ERROR',
          ),
        );
    });

    it('rejects a duplicate email', () =>
      pact
        .addInteraction()
        .given('customer already exists', { email: newCustomer.email })
        .uponReceiving('a request to create a customer with a duplicate email')
        .withRequest('POST', CUSTOMERS, (request) =>
          request.headers(jsonRequest).jsonBody(newCustomer),
        )
        .willRespondWith(409, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('EMAIL_ALREADY_EXISTS', errorDetails)),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).create(newCustomer),
            409,
            'EMAIL_ALREADY_EXISTS',
          ),
        ));

    it('rejects an update with an invalid payload', () => {
      const invalid = { ...newCustomer, status: 'DELETED' };
      return pact
        .addInteraction()
        .given('customer exists', { id: CUSTOMER_ID })
        .uponReceiving('a request to update a customer with an invalid payload')
        .withRequest('PUT', `${CUSTOMERS}/${CUSTOMER_ID}`, (request) =>
          request.headers(jsonRequest).jsonBody(invalid),
        )
        .willRespondWith(422, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('VALIDATION_ERROR', errorDetails)),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).replace(CUSTOMER_ID, invalid as never),
            422,
            'VALIDATION_ERROR',
          ),
        );
    });

    it('reports deletion of a customer that does not exist', () =>
      pact
        .addInteraction()
        .given('customer does not exist', { id: UNKNOWN_ID })
        .uponReceiving('a request to delete a non-existing customer')
        .withRequest('DELETE', `${CUSTOMERS}/${UNKNOWN_ID}`, (request) =>
          request.headers(acceptJson),
        )
        .willRespondWith(404, (response) =>
          response.headers(jsonResponse).jsonBody(errorBody('CUSTOMER_NOT_FOUND')),
        )
        .executeTest((server) =>
          expectApiError(
            new CustomerApiClient(server.url).delete(UNKNOWN_ID),
            404,
            'CUSTOMER_NOT_FOUND',
          ),
        ));
  });
});
