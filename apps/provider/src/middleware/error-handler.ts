import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import type { ErrorResponse } from '../models/customer';
import { ApiError, InvalidRequestError, RouteNotFoundError } from '../models/errors';

export const routeNotFound: RequestHandler = () => {
  throw new RouteNotFoundError();
};

function isClientError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  // Express and its body parser flag unreadable input (bad JSON, bad URL encoding, oversize body).
  if (isClientError(error)) return new InvalidRequestError('The request could not be read');
  return new ApiError(500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred');
}

/** The only place that writes error responses. Internal details are logged, never returned. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const apiError = toApiError(error);
    if (apiError.status === 500) logger.error({ err: error }, 'Unhandled error');

    const body: ErrorResponse = {
      success: false,
      error: { code: apiError.code, message: apiError.message, details: apiError.details },
      timestamp: new Date().toISOString(),
      path: req.originalUrl.split('?')[0] ?? '',
    };
    res.status(apiError.status).json(body);
  };
}
