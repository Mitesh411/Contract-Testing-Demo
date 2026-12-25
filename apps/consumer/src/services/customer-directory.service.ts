import { CustomerApiError, type CustomerApiClient } from '../clients/customer-api.client';
import { NewCustomerSchema, type Customer, type NewCustomer } from '../schemas/customer';

export interface DirectoryEntry {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  location: string;
  customerSince: string;
  active: boolean;
}

/** A customer directory built on the Customer Management API. */
export class CustomerDirectoryService {
  constructor(private readonly api: CustomerApiClient) {}

  /** Validates the payload locally; throws a ZodError without calling the provider if invalid. */
  async register(input: NewCustomer): Promise<DirectoryEntry> {
    return toEntry(await this.api.create(NewCustomerSchema.parse(input)));
  }

  /** Returns undefined for an unknown customer, which is a normal result of a lookup. */
  async lookUp(id: string): Promise<DirectoryEntry | undefined> {
    try {
      return toEntry(await this.api.get(id));
    } catch (error) {
      if (error instanceof CustomerApiError && error.code === 'CUSTOMER_NOT_FOUND') {
        return undefined;
      }
      throw error;
    }
  }

  async find(text: string): Promise<DirectoryEntry[]> {
    const { data } = await this.api.search(text, { status: 'ACTIVE' });
    return data.map(toEntry);
  }

  async deactivate(id: string): Promise<DirectoryEntry> {
    return toEntry(await this.api.setStatus(id, 'INACTIVE'));
  }

  async remove(id: string): Promise<void> {
    await this.api.delete(id);
  }
}

function toEntry(customer: Customer): DirectoryEntry {
  const location = [customer.city, customer.country].filter(Boolean).join(', ');
  return {
    id: customer.id,
    name: `${customer.firstName} ${customer.lastName}`,
    email: customer.email,
    phone: customer.phoneNumber,
    company: customer.companyName ?? 'Private customer',
    location: location || 'Unknown',
    customerSince: customer.createdAt.slice(0, 10),
    active: customer.status === 'ACTIVE',
  };
}
