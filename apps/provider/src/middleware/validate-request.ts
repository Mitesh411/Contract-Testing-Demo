import type { RequestHandler, Response } from 'express';
import { InvalidRequestError, ValidationError } from '../models/errors';
import { type OpenApiContract, toErrorDetails } from '../validators/openapi-contract';
import { findUnstorableText } from '../validators/unstorable-text';

export interface RequestInput<Body = undefined, Query = unknown> {
  path: { id: string };
  query: Query;
  body: Body;
}

/** Validates a request against its OpenAPI operation and stores the parsed input. */
export function validateRequest(contract: OpenApiContract, operationId: string): RequestHandler {
  const validators = contract.requestValidators(operationId);

  return (req, res, next) => {
    // Validate copies: Express 5 exposes req.query through a getter that re-parses the URL.
    const path = { ...req.params };
    const query = { ...req.query };

    const pathIsValid = validators.path(path);
    const queryIsValid = validators.query(query);
    if (!pathIsValid || !queryIsValid) {
      throw new InvalidRequestError('Request parameters are invalid', [
        ...toErrorDetails(validators.path.errors),
        ...toErrorDetails(validators.query.errors),
      ]);
    }

    const queryProblems = findUnstorableText(query);
    if (queryProblems.length > 0) {
      throw new InvalidRequestError('Request parameters are invalid', queryProblems);
    }

    const body: unknown = req.body;
    if (validators.body) {
      if (body === undefined) throw new InvalidRequestError('A JSON request body is required');
      if (!validators.body(body)) throw new ValidationError(toErrorDetails(validators.body.errors));
      const bodyProblems = findUnstorableText(body as object);
      if (bodyProblems.length > 0) throw new ValidationError(bodyProblems);
    }

    res.locals['input'] = { path, query, body };
    next();
  };
}

/** Input stored by `validateRequest`. The caller names the types its operation documents. */
export function getInput<Body = undefined, Query = unknown>(
  res: Response,
): RequestInput<Body, Query> {
  return res.locals['input'] as RequestInput<Body, Query>;
}
