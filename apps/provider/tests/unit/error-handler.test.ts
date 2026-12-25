import type { Request, Response } from 'express';
import pino from 'pino';
import { errorHandler } from '../../src/middleware/error-handler';
import { CustomerNotFoundError } from '../../src/models/errors';

function handle(error: unknown) {
  const response = { status: jest.fn().mockReturnThis(), json: jest.fn(), headersSent: false };
  const request = { originalUrl: '/api/v1/customers?q=private' } as Request;
  errorHandler(pino({ level: 'silent' }))(
    error,
    request,
    response as unknown as Response,
    jest.fn(),
  );
  return { status: response.status.mock.calls[0]?.[0], body: response.json.mock.calls[0]?.[0] };
}

describe('errorHandler', () => {
  it('returns the common error structure for an expected error', () => {
    expect(handle(new CustomerNotFoundError())).toEqual({
      status: 404,
      body: {
        success: false,
        error: { code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found', details: [] },
        timestamp: expect.any(String),
        path: '/api/v1/customers',
      },
    });
  });

  it('does not reveal the cause of an unexpected error', () => {
    const { status, body } = handle(new Error('password=secret'));
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('treats unreadable input as a bad request', () => {
    const syntaxError = Object.assign(new SyntaxError('Unexpected token'), { status: 400 });
    expect(handle(syntaxError)).toMatchObject({
      status: 400,
      body: { error: { code: 'INVALID_REQUEST' } },
    });
  });
});
