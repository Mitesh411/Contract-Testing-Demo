import { Router } from 'express';
import type { OpenAPIV3 } from 'openapi-types';
import swaggerUi from 'swagger-ui-express';

/** Serves the document that the validators were compiled from, so the docs cannot drift. */
export function createDocsRouter(document: OpenAPIV3.Document): Router {
  const router = Router();
  router.get('/api-docs.json', (_req, res) => {
    res.json(document);
  });
  router.use('/api-docs', swaggerUi.serve, swaggerUi.setup(document));
  return router;
}
