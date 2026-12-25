import type { components, operations } from './openapi.generated';

// Every API type is derived from docs/openapi.yaml through the generated file.
type Schemas = components['schemas'];

export type Customer = Schemas['Customer'];
export type CustomerStatus = Schemas['CustomerStatus'];
export type CreateCustomerRequest = Schemas['CreateCustomerRequest'];
export type ReplaceCustomerRequest = Schemas['ReplaceCustomerRequest'];
export type UpdateCustomerRequest = Schemas['UpdateCustomerRequest'];
export type Pagination = Schemas['Pagination'];
export type ErrorResponse = Schemas['ErrorResponse'];
export type ErrorCode = ErrorResponse['error']['code'];
export type ErrorDetail = Schemas['ErrorDetail'];

type RawListQuery = NonNullable<operations['listCustomers']['parameters']['query']>;
type DefaultedParameter = 'page' | 'limit' | 'sortBy' | 'sortOrder';

/** List query after validation: parameters with a default in the spec are always present. */
export type CustomerListQuery = Required<Pick<RawListQuery, DefaultedParameter>> &
  Omit<RawListQuery, DefaultedParameter>;

export type CustomerSearchQuery = CustomerListQuery & { q: string };

export interface CustomerPage {
  customers: Customer[];
  pagination: Pagination;
}
