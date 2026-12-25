import type { Request, Response } from 'express';
import { CustomerController } from '../../src/controllers/customer.controller';
import type { CustomerService } from '../../src/services/customer.service';
import { customer, CUSTOMER_ID } from '../support/customer.fixture';

function setUp(service: Partial<jest.Mocked<CustomerService>>, input: object) {
  const response = {
    locals: { input },
    status: jest.fn().mockReturnThis(),
    location: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    end: jest.fn().mockReturnThis(),
  };
  return {
    controller: new CustomerController(service as unknown as CustomerService),
    request: { baseUrl: '/api/v1/customers' } as Request,
    response,
    res: response as unknown as Response,
  };
}

describe('CustomerController', () => {
  it('answers a creation with 201 and the location of the customer', async () => {
    const service = { create: jest.fn().mockResolvedValue(customer()) };
    const { controller, request, response, res } = setUp(service, { body: {} });
    await controller.create(request, res);
    expect(response.status).toHaveBeenCalledWith(201);
    expect(response.location).toHaveBeenCalledWith(`/api/v1/customers/${CUSTOMER_ID}`);
    expect(response.json).toHaveBeenCalledWith({ success: true, data: customer() });
  });

  it('answers a deletion with 204 and no body', async () => {
    const service = { delete: jest.fn().mockResolvedValue(undefined) };
    const { controller, request, response, res } = setUp(service, { path: { id: CUSTOMER_ID } });
    await controller.delete(request, res);
    expect(service.delete).toHaveBeenCalledWith(CUSTOMER_ID);
    expect(response.status).toHaveBeenCalledWith(204);
    expect(response.json).not.toHaveBeenCalled();
  });

  it('puts pagination next to the data', async () => {
    const page = {
      customers: [customer()],
      pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1 },
    };
    const service = { list: jest.fn().mockResolvedValue(page) };
    const { controller, request, response, res } = setUp(service, { query: {} });
    await controller.list(request, res);
    expect(response.json).toHaveBeenCalledWith({
      success: true,
      data: page.customers,
      pagination: page.pagination,
    });
  });
});
