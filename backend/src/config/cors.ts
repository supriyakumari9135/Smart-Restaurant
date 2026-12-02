import { CorsOptions } from 'cors';
import { env } from './env';
import { AppError } from '../utils/AppError';
import { HTTP_STATUS } from '../constants/httpStatus';

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (Postman, curl, server-to-server) with no Origin header
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.CLIENT_ORIGINS.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(
      new AppError(
        `Origin ${origin} is not allowed by CORS policy`,
        HTTP_STATUS.FORBIDDEN,
        'CORS_NOT_ALLOWED'
      )
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token', 'X-Restaurant-Id'],
};
