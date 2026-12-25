import type { ErrorCode, ErrorDetail } from './customer';

/** An expected failure that maps directly to a documented error response. */
export class ApiError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 422 | 500,
    readonly code: ErrorCode,
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidRequestError extends ApiError {
  constructor(message: string, details: ErrorDetail[] = []) {
    super(400, 'INVALID_REQUEST', message, details);
  }
}

export class ValidationError extends ApiError {
  constructor(details: ErrorDetail[]) {
    super(422, 'VALIDATION_ERROR', 'Request body is invalid', details);
  }
}

export class CustomerNotFoundError extends ApiError {
  constructor() {
    super(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
  }
}

export class RouteNotFoundError extends ApiError {
  constructor() {
    super(404, 'ROUTE_NOT_FOUND', 'Route not found');
  }
}

export class EmailAlreadyExistsError extends ApiError {
  constructor() {
    super(409, 'EMAIL_ALREADY_EXISTS', 'A customer with this email already exists', [
      { field: 'email', message: 'must be unique' },
    ]);
  }
}
