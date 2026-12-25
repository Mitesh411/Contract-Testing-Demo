import type { CustomerListQuery } from '../../src/models/customer';
import { CustomerNotFoundError } from '../../src/models/errors';
import type { CustomerRepository } from '../../src/repositories/customer.repository';
import { CustomerService } from '../../src/services/customer.service';
import { customer, CUSTOMER_ID, customerRequest } from '../support/customer.fixture';

const query: CustomerListQuery = { page: 1, limit: 10, sortBy: 'email', sortOrder: 'asc' };

function setUp() {
  const repository: jest.Mocked<CustomerRepository> = {
    findMany: jest.fn().mockResolvedValue({ customers: [customer()], totalItems: 21 }),
    findById: jest.fn().mockResolvedValue(customer()),
    create: jest.fn().mockResolvedValue(customer()),
    update: jest.fn().mockResolvedValue(customer()),
    delete: jest.fn().mockResolvedValue(true),
  };
  return { repository, service: new CustomerService(repository) };
}

describe('CustomerService', () => {
  it('calculates the number of pages', async () => {
    const { service } = setUp();
    const { pagination } = await service.list(query);
    expect(pagination).toEqual({ page: 1, limit: 10, totalItems: 21, totalPages: 3 });
  });

  it('passes the search text separately from the filters', async () => {
    const { service, repository } = setUp();
    await service.search({ ...query, q: 'rao' });
    expect(repository.findMany).toHaveBeenCalledWith(query, 'rao');
  });

  it('completes a new customer with defaults and a lower-case email', async () => {
    const { service, repository } = setUp();
    await service.create({
      firstName: 'Asha',
      lastName: 'Rao',
      email: 'Asha.Rao@Example.com',
      phoneNumber: '5550100',
    });
    expect(repository.create).toHaveBeenCalledWith({
      firstName: 'Asha',
      lastName: 'Rao',
      email: 'asha.rao@example.com',
      phoneNumber: '5550100',
      companyName: null,
      address: null,
      city: null,
      country: null,
      status: 'ACTIVE',
    });
  });

  it('clears omitted optional fields when replacing, but not when patching', async () => {
    const { service, repository } = setUp();
    const { firstName, lastName, email, phoneNumber } = customerRequest();
    await service.replace(CUSTOMER_ID, {
      firstName,
      lastName,
      email,
      phoneNumber,
      status: 'ACTIVE',
    });
    expect(repository.update.mock.lastCall?.[1]).toMatchObject({ city: null, country: null });

    await service.update(CUSTOMER_ID, { status: 'INACTIVE' });
    expect(repository.update.mock.lastCall?.[1]).toEqual({ status: 'INACTIVE' });
  });

  it('reports an unknown customer from every operation on one customer', async () => {
    const { service, repository } = setUp();
    repository.findById.mockResolvedValue(null);
    repository.update.mockResolvedValue(null);
    repository.delete.mockResolvedValue(false);
    const replacement = { ...customerRequest(), status: 'ACTIVE' as const };

    await expect(service.get(CUSTOMER_ID)).rejects.toThrow(CustomerNotFoundError);
    await expect(service.replace(CUSTOMER_ID, replacement)).rejects.toThrow(CustomerNotFoundError);
    await expect(service.update(CUSTOMER_ID, {})).rejects.toThrow(CustomerNotFoundError);
    await expect(service.delete(CUSTOMER_ID)).rejects.toThrow(CustomerNotFoundError);
  });
});
