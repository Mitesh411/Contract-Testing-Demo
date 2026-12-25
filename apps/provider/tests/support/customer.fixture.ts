import type { Customer, CreateCustomerRequest } from '../../src/models/customer';

export const CUSTOMER_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
export const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

/** A valid create request. Override only what matters to the test. */
export function customerRequest(
  overrides: Partial<CreateCustomerRequest> = {},
): CreateCustomerRequest {
  return {
    firstName: 'Asha',
    lastName: 'Rao',
    email: 'asha.rao@example.com',
    phoneNumber: '+91 98765 43210',
    companyName: 'Example Industries',
    address: '12 Residency Road',
    city: 'Bengaluru',
    country: 'India',
    status: 'ACTIVE',
    ...overrides,
  };
}

export function customer(overrides: Partial<Customer> = {}): Customer {
  return {
    id: CUSTOMER_ID,
    firstName: 'Asha',
    lastName: 'Rao',
    email: 'asha.rao@example.com',
    phoneNumber: '+91 98765 43210',
    companyName: 'Example Industries',
    address: '12 Residency Road',
    city: 'Bengaluru',
    country: 'India',
    status: 'ACTIVE',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}
