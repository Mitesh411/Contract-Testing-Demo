import { Prisma, type PrismaClient } from '@prisma/client';
import { EmailAlreadyExistsError } from '../../src/models/errors';
import { PrismaCustomerRepository } from '../../src/repositories/customer.repository';
import { CUSTOMER_ID } from '../support/customer.fixture';

function repositoryFailingWith(error: Error) {
  const update = jest.fn().mockRejectedValue(error);
  return new PrismaCustomerRepository({ customer: { update } } as unknown as PrismaClient);
}

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' });

// Queries are covered by the integration tests; this file covers error translation only.
describe('PrismaCustomerRepository errors', () => {
  it('translates a unique violation', async () => {
    await expect(
      repositoryFailingWith(prismaError('P2002')).update(CUSTOMER_ID, {}),
    ).rejects.toBeInstanceOf(EmailAlreadyExistsError);
  });

  it('returns null when the row does not exist', async () => {
    await expect(
      repositoryFailingWith(prismaError('P2025')).update(CUSTOMER_ID, {}),
    ).resolves.toBeNull();
  });

  it('does not hide other database errors', async () => {
    const error = prismaError('P1001');
    await expect(repositoryFailingWith(error).update(CUSTOMER_ID, {})).rejects.toBe(error);
  });
});
