import type { ErrorDetail } from '../models/customer';

/**
 * Finds text that JSON and URLs allow but databases reject: the null character, which PostgreSQL
 * cannot store, and unpaired surrogates, which have no UTF-8 encoding.
 *
 * This is a limit on every text, not a rule of one field, so it is not repeated as a pattern in
 * the OpenAPI schemas. Call it after schema validation, which guarantees a flat object.
 */
export function findUnstorableText(input: object): ErrorDetail[] {
  return Object.entries(input)
    .filter(
      ([, value]) =>
        typeof value === 'string' && (value.includes('\u0000') || !value.isWellFormed()),
    )
    .map(([field]) => ({ field, message: 'contains characters that cannot be stored' }));
}
