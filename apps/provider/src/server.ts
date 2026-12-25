import { createApp } from './app';
import { createPrismaClient } from './config/database';
import { loadEnv } from './config/env';
import { createLogger } from './utils/logger';

const env = loadEnv();
const logger = createLogger(env.LOG_LEVEL);
const prisma = createPrismaClient(env.DATABASE_URL);

const server = createApp({ prisma, logger }).listen(env.PORT, env.HOST, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'Could not start the server');
    process.exit(1);
  }
  logger.info(`API:        http://localhost:${env.PORT}/api/v1/customers`);
  logger.info(`Swagger UI: http://localhost:${env.PORT}/api-docs`);
});

function shutDown(signal: string): void {
  logger.info(`${signal} received, shutting down`);
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
