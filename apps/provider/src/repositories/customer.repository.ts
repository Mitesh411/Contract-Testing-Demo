import { Prisma, type Customer as CustomerRow, type PrismaClient } from '@prisma/client';
import type {
  Customer,
  CustomerListQuery,
  CustomerStatus,
  ReplaceCustomerRequest,
  UpdateCustomerRequest,
} from '../models/customer';
import { EmailAlreadyExistsError } from '../models/errors';
import { ConcurrencyLimiter } from '../utils/concurrency-limiter';

/** A complete set of writable fields. Optional ones are explicitly null when absent. */
export type CustomerData = Required<ReplaceCustomerRequest>;

export interface CustomerRepository {
  findMany(
    query: CustomerListQuery,
    searchText?: string,
  ): Promise<{ customers: Customer[]; totalItems: number }>;
  findById(id: string): Promise<Customer | null>;
  create(data: CustomerData): Promise<Customer>;
  /** Returns null when the customer does not exist. */
  update(id: string, data: UpdateCustomerRequest): Promise<Customer | null>;
  /** Returns false when the customer does not exist. */
  delete(id: string): Promise<boolean>;
}

const SEARCH_FIELDS = ['firstName', 'lastName', 'email', 'companyName'] as const;

/** Fewer than the connections in Prisma's pool, so searches always leave some for other requests. */
const MAX_PARALLEL_SEARCHES = 2;

export class PrismaCustomerRepository implements CustomerRepository {
  private readonly searches = new ConcurrencyLimiter(MAX_PARALLEL_SEARCHES);

  constructor(private readonly prisma: PrismaClient) {}

  async findMany(query: CustomerListQuery, searchText?: string) {
    const { page, limit, sortBy, sortOrder, ...filters } = query;
    const where: Prisma.CustomerWhereInput = {
      ...(filters.status && { status: filters.status }),
      ...(filters.city && { city: filters.city }),
      ...(filters.country && { country: filters.country }),
      ...(searchText && {
        OR: SEARCH_FIELDS.map((field) => ({ [field]: containsIgnoringCase(searchText) })),
      }),
    };
    const skip = (page - 1) * limit;
    const readPage = async () => {
      const rows = await this.prisma.customer.findMany({
        where,
        // The id breaks ties, so a customer never appears on two pages.
        orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
        skip,
        take: limit,
      });
      // A page that is not full is the last one, so the total is known without a second query.
      const isLastPage = rows.length < limit && (rows.length > 0 || page === 1);
      const totalItems = isLastPage
        ? skip + rows.length
        : await this.prisma.customer.count({ where });
      return { customers: rows.map(toCustomer), totalItems };
    };
    return searchText ? this.searches.run(readPage) : readPage();
  }

  async findById(id: string) {
    const row = await this.prisma.customer.findUnique({ where: { id } });
    return row && toCustomer(row);
  }

  async create(data: CustomerData) {
    try {
      return toCustomer(await this.prisma.customer.create({ data }));
    } catch (error) {
      throw translateUniqueViolation(error);
    }
  }

  async update(id: string, data: UpdateCustomerRequest) {
    try {
      return toCustomer(await this.prisma.customer.update({ where: { id }, data }));
    } catch (error) {
      if (hasPrismaCode(error, 'P2025')) return null;
      throw translateUniqueViolation(error);
    }
  }

  async delete(id: string) {
    const { count } = await this.prisma.customer.deleteMany({ where: { id } });
    return count > 0;
  }
}

/**
 * SQLite's LIKE already ignores case and its generated client has no `mode` option;
 * PostgreSQL needs it. The enum below only exists in the PostgreSQL client.
 */
function containsIgnoringCase(text: string): Prisma.StringFilter {
  const isPostgres = 'QueryMode' in Prisma;
  return { contains: text, ...(isPostgres && { mode: 'insensitive' }) };
}

function toCustomer(row: CustomerRow): Customer {
  return {
    ...row,
    status: row.status as CustomerStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function hasPrismaCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

/** Email is the only unique column clients can set, so P2002 always means a duplicate email. */
function translateUniqueViolation(error: unknown): unknown {
  return hasPrismaCode(error, 'P2002') ? new EmailAlreadyExistsError() : error;
}
