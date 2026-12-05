import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Application, Request } from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import { apiRateLimiter } from './middleware/rateLimiter';
import { requestLogger } from './middleware/requestLogger';
import {
  jsonCompressionMiddleware,
  requestContextMiddleware,
  sanitizeInputMiddleware,
} from './middleware/securityHardening';
import { registerApiModules } from './modules';

export function createApp(): Application {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(requestContextMiddleware);
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(sanitizeInputMiddleware);
  app.use(jsonCompressionMiddleware);
  app.use(requestLogger);
  app.use('/api', apiRateLimiter);

  app.use('/api/v1', registerApiModules());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
