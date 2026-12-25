import { z } from 'zod';

/**
 * The consumer's own view of the API. It lists only the fields this application uses and is
 * deliberately not shared with the provider: a contract test proves something only when each
 * side states its expectations independently.
 *
 * Zod drops unknown keys, so the provider may add response fields without breaking us.
 */
export const CustomerSchema = z.object({
  id: z.uuid(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.email(),
  phoneNumber: z.string(),
  companyName: z.string().nullable(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  createdAt: z.iso.datetime(),
});

export const CustomerResponseSchema = z.object({ data: CustomerSchema });

export const CustomerPageSchema = z.object({
  data: z.array(CustomerSchema),
  pagination: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    totalItems: z.number().int(),
    totalPages: z.number().int(),
  }),
});

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })),
  }),
});

/** Checked before a request leaves the consumer, to give callers feedback without a round trip. */
export const NewCustomerSchema = z.strictObject({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  email: z.email(),
  phoneNumber: z.string().min(7),
  companyName: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  country: z.string().min(1).optional(),
});

export type Customer = z.infer<typeof CustomerSchema>;
export type CustomerPage = z.infer<typeof CustomerPageSchema>;
export type NewCustomer = z.infer<typeof NewCustomerSchema>;
export type CustomerStatus = Customer['status'];
export type CustomerReplacement = NewCustomer & { status: CustomerStatus };
export type ErrorDetail = z.infer<typeof ErrorResponseSchema>['error']['details'][number];
