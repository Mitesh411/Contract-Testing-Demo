import {
  CustomerApiClient,
  CustomerApiError,
  UnexpectedResponseError,
} from '../../src/clients/customer-api.client';

const fetchMock = jest.spyOn(globalThis, 'fetch');
const client = new CustomerApiClient('http://provider.test');

afterEach(() => fetchMock.mockReset());
afterAll(() => fetchMock.mockRestore());

describe('CustomerApiClient', () => {
  it('escapes ids so they cannot change the request path', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await client.delete('../admin?x=1');
    expect(fetchMock.mock.calls[0]?.[0]).toEqual(
      new URL('http://provider.test/api/v1/customers/..%2Fadmin%3Fx%3D1'),
    );
  });

  it('reports a success response that lacks required fields', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, data: { id: 'x' } }));
    await expect(client.get('x')).rejects.toBeInstanceOf(UnexpectedResponseError);
  });

  it('reports an error response that is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(client.get('x')).rejects.toThrow('HTTP 502');
  });

  it('exposes the provider error code and details', async () => {
    const details = [{ field: 'email', message: 'must be unique' }];
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: 'EMAIL_ALREADY_EXISTS', message: 'Duplicate', details } },
        { status: 409 },
      ),
    );
    await expect(client.get('x')).rejects.toEqual(
      new CustomerApiError(409, 'EMAIL_ALREADY_EXISTS', 'Duplicate', details),
    );
  });
});
