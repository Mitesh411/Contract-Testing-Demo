import type { Request, Response } from 'express';
import { getInput } from '../middleware/validate-request';
import type {
  CreateCustomerRequest,
  CustomerListQuery,
  CustomerPage,
  CustomerSearchQuery,
  ReplaceCustomerRequest,
  UpdateCustomerRequest,
} from '../models/customer';
import type { CustomerService } from '../services/customer.service';

/** Translates between HTTP and the service. Input has already been validated. */
export class CustomerController {
  constructor(private readonly service: CustomerService) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const { query } = getInput<undefined, CustomerListQuery>(res);
    sendPage(res, await this.service.list(query));
  };

  search = async (_req: Request, res: Response): Promise<void> => {
    const { query } = getInput<undefined, CustomerSearchQuery>(res);
    sendPage(res, await this.service.search(query));
  };

  get = async (_req: Request, res: Response): Promise<void> => {
    const { path } = getInput(res);
    res.json({ success: true, data: await this.service.get(path.id) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const { body } = getInput<CreateCustomerRequest>(res);
    const customer = await this.service.create(body);
    res
      .status(201)
      .location(`${req.baseUrl}/${customer.id}`)
      .json({ success: true, data: customer });
  };

  replace = async (_req: Request, res: Response): Promise<void> => {
    const { path, body } = getInput<ReplaceCustomerRequest>(res);
    res.json({ success: true, data: await this.service.replace(path.id, body) });
  };

  update = async (_req: Request, res: Response): Promise<void> => {
    const { path, body } = getInput<UpdateCustomerRequest>(res);
    res.json({ success: true, data: await this.service.update(path.id, body) });
  };

  delete = async (_req: Request, res: Response): Promise<void> => {
    const { path } = getInput(res);
    await this.service.delete(path.id);
    res.status(204).end();
  };
}

function sendPage(res: Response, { customers, pagination }: CustomerPage): void {
  res.json({ success: true, data: customers, pagination });
}
