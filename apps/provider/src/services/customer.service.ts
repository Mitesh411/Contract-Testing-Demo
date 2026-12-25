import type {
  CreateCustomerRequest,
  Customer,
  CustomerListQuery,
  CustomerPage,
  CustomerSearchQuery,
  ReplaceCustomerRequest,
  UpdateCustomerRequest,
} from '../models/customer';
import { CustomerNotFoundError } from '../models/errors';
import type { CustomerData, CustomerRepository } from '../repositories/customer.repository';

export class CustomerService {
  constructor(private readonly repository: CustomerRepository) {}

  list(query: CustomerListQuery): Promise<CustomerPage> {
    return this.findPage(query);
  }

  search({ q, ...query }: CustomerSearchQuery): Promise<CustomerPage> {
    return this.findPage(query, q);
  }

  async get(id: string): Promise<Customer> {
    return orNotFound(await this.repository.findById(id));
  }

  create(request: CreateCustomerRequest): Promise<Customer> {
    return this.repository.create(toCompleteData({ status: 'ACTIVE', ...request }));
  }

  async replace(id: string, request: ReplaceCustomerRequest): Promise<Customer> {
    return orNotFound(await this.repository.update(id, toCompleteData(request)));
  }

  async update(id: string, request: UpdateCustomerRequest): Promise<Customer> {
    const data = request.email
      ? { ...request, email: normalizeEmail(request.email) }
      : { ...request };
    return orNotFound(await this.repository.update(id, data));
  }

  async delete(id: string): Promise<void> {
    if (!(await this.repository.delete(id))) throw new CustomerNotFoundError();
  }

  private async findPage(query: CustomerListQuery, searchText?: string): Promise<CustomerPage> {
    const { customers, totalItems } = await this.repository.findMany(query, searchText);
    const { page, limit } = query;
    return {
      customers,
      pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) },
    };
  }
}

function orNotFound(customer: Customer | null): Customer {
  if (!customer) throw new CustomerNotFoundError();
  return customer;
}

function normalizeEmail(email: string): string {
  return email.toLowerCase();
}

function toCompleteData(request: ReplaceCustomerRequest): CustomerData {
  return {
    companyName: null,
    address: null,
    city: null,
    country: null,
    ...request,
    email: normalizeEmail(request.email),
  };
}
