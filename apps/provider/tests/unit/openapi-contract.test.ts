import {
  loadOpenApiDocument,
  OpenApiContract,
  toErrorDetails,
} from '../../src/validators/openapi-contract';
import { customerRequest } from '../support/customer.fixture';

const contract = new OpenApiContract(loadOpenApiDocument());

function bodyErrors(operationId: string, body: unknown) {
  const validate = contract.requestValidators(operationId).body;
  if (!validate) throw new Error(`${operationId} has no body`);
  validate(body);
  return toErrorDetails(validate.errors);
}

describe('OpenApiContract', () => {
  it('accepts a complete and a minimal new customer', () => {
    const { firstName, lastName, email, phoneNumber } = customerRequest();
    expect(bodyErrors('createCustomer', customerRequest())).toEqual([]);
    expect(bodyErrors('createCustomer', { firstName, lastName, email, phoneNumber })).toEqual([]);
  });

  it.each([
    ['a missing field', { lastName: undefined }, 'lastName', 'is required'],
    ['a blank name', { firstName: '   ' }, 'firstName', 'must match pattern "\\S"'],
    ['an invalid email', { email: 'nope' }, 'email', 'must match format "email"'],
    ['a wrong type', { city: 42 }, 'city', 'must be string'],
    ['an unknown status', { status: 'GONE' }, 'status', 'must be one of: ACTIVE, INACTIVE'],
    ['an unknown field', { role: 'admin' }, 'role', 'is not allowed'],
  ])('rejects %s', (_case, change, field, message) => {
    // The round trip drops undefined values, as sending JSON would.
    const body: unknown = JSON.parse(JSON.stringify({ ...customerRequest(), ...change }));
    expect(bodyErrors('createCustomer', body)).toEqual([{ field, message }]);
  });

  it('rejects an empty patch', () => {
    expect(bodyErrors('updateCustomer', {})).toHaveLength(1);
  });

  it('converts query values and applies documented defaults', () => {
    const query = { page: '2' };
    expect(contract.requestValidators('listCustomers').query(query)).toBe(true);
    expect(query).toEqual({ page: 2, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' });
  });

  it('refuses to start with an undocumented operation', () => {
    expect(() => contract.requestValidators('dropDatabase')).toThrow(/not documented/);
  });
});
