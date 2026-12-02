import cors from 'cors';
import express, { Application } from 'express';
import helmet from 'helmet';
import { corsOptions } from './config/cors';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFound';
import { apiRateLimiter } from './middleware/rateLimiter';
import { requestLogger } from './middleware/requestLogger';
import { registerApiModules } from './modules';

export function createApp(): Application {
  const app = express();

  // Trust reverse proxy headers when deployed behind load balancers (Render, Railway, Nginx)
  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // Restricted CORS
  app.use(cors(corsOptions));

  // Request payload size limits
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Safe HTTP request logging
  app.use(requestLogger);

  // Baseline API rate limiting
  app.use('/api', apiRateLimiter);

  // Versioned modular routes
  app.use('/api/v1', registerApiModules());

  // Fallback 404 & centralized error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
