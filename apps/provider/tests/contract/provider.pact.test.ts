import { readFileSync } from 'node:fs';
import type { RequestHandler } from 'express';
import {
  PACT_FILE,
  readMismatches,
  renameResponseField,
  verifyProvider,
} from '../support/pact-verification';
import { createProviderStates } from '../support/provider-states';
import { createTestDatabase, type TestDatabase } from '../support/test-database';

describe('customer-provider', () => {
  it('honours the contract with customer-consumer', async () => {
    await verifyProvider();
  });
});

describe('contract mismatch detection', () => {
  const mismatchesFor = (intercept: RequestHandler) =>
    verifyProvider({ intercept }).then(
      () => new Map<string, string[]>(),
      (error: unknown) => readMismatches(error),
    );

  it('names the interaction and field when a response field is renamed', async () => {
    const mismatches = await mismatchesFor(renameResponseField('email', 'emailAddress'));
    expect(mismatches.get('a request for an active customer')?.join()).toMatch(/email/);
  });

  it('reports a changed status code', async () => {
    const mismatches = await mismatchesFor((req, res, next) => {
      if (req.method === 'DELETE') res.status(200).json({ success: true });
      else next();
    });
    expect([...mismatches.keys()].sort()).toEqual([
      'a request to delete a non-existing customer',
      'a request to delete an existing customer',
    ]);
  });

  it('ignores a renamed field that the consumer does not use', async () => {
    // Pact protects known consumers only; the OpenAPI comparison catches this change.
    const mismatches = await mismatchesFor(renameResponseField('address', 'streetAddress'));
    expect(mismatches.size).toBe(0);
  });
});

describe('provider states', () => {
  let database: TestDatabase;
  beforeAll(() => {
    database = createTestDatabase();
  });
  afterAll(() => database.close());

  const count = () => database.prisma.customer.count();

  it('has a handler for every state in the contract', () => {
    const pact = JSON.parse(readFileSync(PACT_FILE, 'utf8')) as {
      interactions: { providerStates?: { name: string }[] }[];
    };
    const used = pact.interactions.flatMap((i) => i.providerStates ?? []).map((s) => s.name);
    const handled = Object.keys(createProviderStates(database.prisma));
    expect([...new Set(used)].sort()).toEqual(handled.sort());
  });

  it.each([
    ['customer exists', 1],
    ['customer already exists', 1],
    ['customer is active', 1],
    ['customer is inactive', 1],
    ['customer does not exist', 0],
    ['customer database is empty', 0],
  ])('"%s" is repeatable and cleans up', async (name, expectedCustomers) => {
    const state = createProviderStates(database.prisma)[name];
    await state?.setup();
    await state?.setup();
    expect(await count()).toBe(expectedCustomers);
    await state?.teardown();
    expect(await count()).toBe(0);
  });
});
