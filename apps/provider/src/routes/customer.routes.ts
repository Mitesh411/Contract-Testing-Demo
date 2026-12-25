import { Router } from 'express';
import type { CustomerController } from '../controllers/customer.controller';
import { validateRequest } from '../middleware/validate-request';
import type { OpenApiContract } from '../validators/openapi-contract';

export function createCustomerRouter(
  controller: CustomerController,
  contract: OpenApiContract,
): Router {
  const router = Router();
  const validate = (operationId: string) => validateRequest(contract, operationId);

  router.get('/', validate('listCustomers'), controller.list);
  router.post('/', validate('createCustomer'), controller.create);
  // Must stay above "/:id", which would otherwise treat "search" as an id.
  router.get('/search', validate('searchCustomers'), controller.search);
  router.get('/:id', validate('getCustomer'), controller.get);
  router.put('/:id', validate('replaceCustomer'), controller.replace);
  router.patch('/:id', validate('updateCustomer'), controller.update);
  router.delete('/:id', validate('deleteCustomer'), controller.delete);

  return router;
}
