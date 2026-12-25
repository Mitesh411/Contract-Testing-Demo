import type { PrismaClient } from '@prisma/client';
import { CUSTOMER_ID, customerRequest } from './customer.fixture';

/** Parameters a consumer may attach to `given(...)`. */
interface StateParameters {
  id?: string;
  email?: string;
  onlyMandatoryFields?: boolean;
}

interface StateHandler {
  setup(parameters?: unknown): Promise<void>;
  teardown(parameters?: unknown): Promise<void>;
}

/**
 * Handlers for every state named in a contract. Each one starts from an empty table and leaves
 * an empty table behind, so interactions can be verified in any order and repeatedly.
 */
export function createProviderStates(prisma: PrismaClient): Record<string, StateHandler> {
  const clear = async () => {
    await prisma.customer.deleteMany();
  };

  const seed = (status: 'ACTIVE' | 'INACTIVE') => async (parameters: StateParameters) => {
    const { id = CUSTOMER_ID, email = customerRequest().email } = parameters;
    const optional = parameters.onlyMandatoryFields
      ? { companyName: null, address: null, city: null, country: null }
      : {};
    await prisma.customer.create({
      data: { ...customerRequest({ email, status, ...optional }), id },
    });
  };

  const state = (arrange: (parameters: StateParameters) => Promise<void>): StateHandler => ({
    setup: async (parameters) => {
      await clear();
      await arrange(parameters ?? {});
    },
    teardown: clear,
  });
  const nothing = () => Promise.resolve();

  return {
    'customer exists': state(seed('ACTIVE')),
    'customer already exists': state(seed('ACTIVE')),
    'customer is active': state(seed('ACTIVE')),
    'customer is inactive': state(seed('INACTIVE')),
    'customer does not exist': state(nothing),
    'customer database is empty': state(nothing),
  };
}
