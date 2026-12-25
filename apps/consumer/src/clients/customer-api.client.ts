import { z } from 'zod';
import {
  CustomerPageSchema,
  CustomerResponseSchema,
  ErrorResponseSchema,
  type Customer,
  type CustomerPage,
  type CustomerReplacement,
  type CustomerStatus,
  type ErrorDetail,
  type NewCustomer,
} from '../schemas/customer';

/** An error response from the provider, in the shape the rest of the consumer relies on. */
export class CustomerApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ErrorDetail[],
  ) {
    super(message);
    this.name = 'CustomerApiError';
  }
}

/** The provider answered with something this consumer cannot use. */
export class UnexpectedResponseError extends Error {
  constructor(request: string, reason: string) {
    super(`Unexpected response to ${request}: ${reason}`);
    this.name = 'UnexpectedResponseError';
  }
}

export interface PageOptions {
  page?: number;
  limit?: number;
  status?: CustomerStatus;
}

const CUSTOMERS_PATH = '/api/v1/customers';
const REQUEST_TIMEOUT_MS = 10_000;

/** All HTTP knowledge of the consumer. The Pact tests exercise this class. */
export class CustomerApiClient {
  constructor(private readonly baseUrl: string) {}

  list(options: PageOptions = {}): Promise<CustomerPage> {
    return this.request('GET', withQuery(CUSTOMERS_PATH, { ...options }), CustomerPageSchema);
  }

  search(text: string, options: PageOptions = {}): Promise<CustomerPage> {
    const path = withQuery(`${CUSTOMERS_PATH}/search`, { q: text, ...options });
    return this.request('GET', path, CustomerPageSchema);
  }

  async get(id: string): Promise<Customer> {
    return (await this.request('GET', customerPath(id), CustomerResponseSchema)).data;
  }

  async create(customer: NewCustomer): Promise<Customer> {
    return (await this.request('POST', CUSTOMERS_PATH, CustomerResponseSchema, customer)).data;
  }

  async replace(id: string, customer: CustomerReplacement): Promise<Customer> {
    return (await this.request('PUT', customerPath(id), CustomerResponseSchema, customer)).data;
  }

  async setStatus(id: string, status: CustomerStatus): Promise<Customer> {
    return (await this.request('PATCH', customerPath(id), CustomerResponseSchema, { status })).data;
  }

  async delete(id: string): Promise<void> {
    await this.send('DELETE', customerPath(id));
  }

  private async request<Schema extends z.ZodType>(
    method: string,
    path: string,
    schema: Schema,
    body?: unknown,
  ): Promise<z.infer<Schema>> {
    const response = await this.send(method, path, body);
    const result = schema.safeParse(await readJson(response));
    if (!result.success) {
      throw new UnexpectedResponseError(`${method} ${path}`, z.prettifyError(result.error));
    }
    return result.data;
  }

  private async send(method: string, path: string, body?: unknown): Promise<Response> {
    const response = await fetch(new URL(path, this.baseUrl), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) return response;

    const parsed = ErrorResponseSchema.safeParse(await readJson(response));
    if (!parsed.success) {
      throw new UnexpectedResponseError(`${method} ${path}`, `HTTP ${response.status}`);
    }
    const { code, message, details } = parsed.data.error;
    throw new CustomerApiError(response.status, code, message, details);
  }
}

function customerPath(id: string): string {
  return `${CUSTOMERS_PATH}/${encodeURIComponent(id)}`;
}

function withQuery(path: string, values: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) query.set(name, String(value));
  }
  return query.size > 0 ? `${path}?${query.toString()}` : path;
}

/** Returns undefined for a body that is not JSON; the schema check then reports it. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}
