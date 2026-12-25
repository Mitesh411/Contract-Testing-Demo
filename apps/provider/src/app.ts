import type { PrismaClient } from '@prisma/client';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import { CustomerController } from './controllers/customer.controller';
import { errorHandler, routeNotFound } from './middleware/error-handler';
import { PrismaCustomerRepository } from './repositories/customer.repository';
import { createCustomerRouter } from './routes/customer.routes';
import { createDocsRouter } from './routes/docs.routes';
import { CustomerService } from './services/customer.service';
import { loadOpenApiDocument, OpenApiContract } from './validators/openapi-contract';

export interface AppDependencies {
  prisma: PrismaClient;
  logger: Logger;
}

/** Wires the application without opening a port, so tests can use it in-process. */
export function createApp({ prisma, logger }: AppDependencies): Express {
  const contract = new OpenApiContract(loadOpenApiDocument());
  const customers = new CustomerController(
    new CustomerService(new PrismaCustomerRepository(prisma)),
  );

  const app = express();
  app.use(helmet());
  app.use(pinoHttp({ logger }));
  app.use(createDocsRouter(contract.document));
  app.use(express.json());

  app.get('/health', async (_req, res) => {
    await prisma.customer.count();
    res.json({ success: true, data: { status: 'UP' } });
  });
  app.use('/api/v1/customers', createCustomerRouter(customers, contract));

  app.use(routeNotFound);
  app.use(errorHandler(logger));
  return app;
}
