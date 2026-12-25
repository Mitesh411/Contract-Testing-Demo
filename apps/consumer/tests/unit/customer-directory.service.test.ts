import { CustomerApiError, type CustomerApiClient } from '../../src/clients/customer-api.client';
import type { Customer, NewCustomer } from '../../src/schemas/customer';
import { CustomerDirectoryService } from '../../src/services/customer-directory.service';

const customer: Customer = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  firstName: 'Asha',
  lastName: 'Rao',
  email: 'asha.rao@example.com',
  phoneNumber: '+91 98765 43210',
  companyName: null,
  city: 'Bengaluru',
  country: null,
  status: 'ACTIVE',
  createdAt: '2026-01-01T10:00:00.000Z',
};

function createService(api: Partial<jest.Mocked<CustomerApiClient>>) {
  return new CustomerDirectoryService(api as unknown as CustomerApiClient);
}

describe('CustomerDirectoryService', () => {
  it('turns a customer into a directory entry', async () => {
    const service = createService({ get: jest.fn().mockResolvedValue(customer) });
    await expect(service.lookUp(customer.id)).resolves.toEqual({
      id: customer.id,
      name: 'Asha Rao',
      email: 'asha.rao@example.com',
      phone: '+91 98765 43210',
      company: 'Private customer',
      location: 'Bengaluru',
      customerSince: '2026-01-01',
      active: true,
    });
  });

  it('returns undefined when the customer is unknown', async () => {
    const notFound = new CustomerApiError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found', []);
    const service = createService({ get: jest.fn().mockRejectedValue(notFound) });
    await expect(service.lookUp(customer.id)).resolves.toBeUndefined();
  });

  it('passes on every other error', async () => {
    const failure = new CustomerApiError(500, 'INTERNAL_SERVER_ERROR', 'Failed', []);
    const service = createService({ get: jest.fn().mockRejectedValue(failure) });
    await expect(service.lookUp(customer.id)).rejects.toBe(failure);
  });

  it('does not send an invalid payload to the provider', async () => {
    const create = jest.fn();
    const service = createService({ create });
    await expect(service.register({ firstName: 'Asha' } as NewCustomer)).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });
});
