import type { OpenAPIV3 } from 'openapi-types';
import type { CompatibilityStatus } from './compatibility';

type ObjectSchema = OpenAPIV3.NonArraySchemaObject &
  Required<Pick<OpenAPIV3.NonArraySchemaObject, 'properties' | 'required'>>;

export interface CompatibilityScenario {
  change: string;
  previous: string;
  updated: string;
  expected: CompatibilityStatus;
  blocksRelease: boolean;
  /** Edits a private copy of the current specification. */
  apply(document: OpenAPIV3.Document): void;
}

const schema = (document: OpenAPIV3.Document, name: string) =>
  document.components?.schemas?.[name] as ObjectSchema;

const text: OpenAPIV3.SchemaObject = { type: 'string' };
const without = (list: string[], item: string) => list.filter((value) => value !== item);

/** One scenario for each kind of change that an API team should be able to judge. */
export const scenarios: CompatibilityScenario[] = [
  {
    change: 'Add optional response field',
    previous: 'Customer has no loyaltyTier',
    updated: 'Customer.loyaltyTier: string (optional)',
    expected: 'COMPATIBLE',
    blocksRelease: false,
    apply: (document) => {
      schema(document, 'Customer').properties['loyaltyTier'] = text;
    },
  },
  {
    change: 'Add required response field',
    previous: 'Customer has no loyaltyTier',
    updated: 'Customer.loyaltyTier: string (required)',
    expected: 'POTENTIALLY_BREAKING',
    blocksRelease: false,
    apply: (document) => {
      const customer = schema(document, 'Customer');
      customer.properties['loyaltyTier'] = text;
      customer.required.push('loyaltyTier');
    },
  },
  {
    change: 'Remove response field',
    previous: 'Customer.phoneNumber: string',
    updated: 'Customer has no phoneNumber',
    expected: 'POTENTIALLY_BREAKING',
    blocksRelease: true,
    apply: (document) => {
      const customer = schema(document, 'Customer');
      delete customer.properties['phoneNumber'];
      customer.required = without(customer.required, 'phoneNumber');
    },
  },
  {
    change: 'Rename response property',
    previous: 'Customer.email',
    updated: 'Customer.emailAddress',
    expected: 'BREAKING',
    blocksRelease: true,
    apply: (document) => {
      const customer = schema(document, 'Customer');
      customer.properties['emailAddress'] = customer.properties['email']!;
      delete customer.properties['email'];
      customer.required = [...without(customer.required, 'email'), 'emailAddress'];
    },
  },
  {
    change: 'Change string to number',
    previous: 'Customer.phoneNumber: string',
    updated: 'Customer.phoneNumber: number',
    expected: 'BREAKING',
    blocksRelease: true,
    apply: (document) => {
      schema(document, 'Customer').properties['phoneNumber'] = { type: 'number' };
    },
  },
  {
    change: 'Change HTTP status code',
    previous: 'POST /customers returns 201',
    updated: 'POST /customers returns 202',
    expected: 'POTENTIALLY_BREAKING',
    blocksRelease: true,
    apply: (document) => {
      const { responses } = document.paths['/api/v1/customers']!.post!;
      responses['202'] = responses['201']!;
      delete responses['201'];
    },
  },
  {
    change: 'Add optional request field',
    previous: 'CreateCustomerRequest has no nickname',
    updated: 'CreateCustomerRequest.nickname: string (optional)',
    expected: 'COMPATIBLE',
    blocksRelease: false,
    apply: (document) => {
      schema(document, 'CreateCustomerRequest').properties['nickname'] = text;
    },
  },
  {
    change: 'Make optional request field mandatory',
    previous: 'CreateCustomerRequest.city is optional',
    updated: 'CreateCustomerRequest.city is mandatory',
    expected: 'BREAKING',
    blocksRelease: true,
    apply: (document) => {
      schema(document, 'CreateCustomerRequest').required.push('city');
    },
  },
  {
    change: 'Remove supported enum value',
    previous: 'CustomerStatus: ACTIVE | INACTIVE',
    updated: 'CustomerStatus: ACTIVE',
    expected: 'BREAKING',
    blocksRelease: true,
    apply: (document) => {
      schema(document, 'CustomerStatus').enum = ['ACTIVE'];
    },
  },
  {
    change: 'Add response enum value',
    previous: 'Customer.status: ACTIVE | INACTIVE',
    updated: 'Customer.status: ACTIVE | INACTIVE | SUSPENDED',
    expected: 'POTENTIALLY_BREAKING',
    blocksRelease: true,
    apply: (document) => {
      schema(document, 'Customer').properties['status'] = {
        type: 'string',
        enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
      };
    },
  },
];
