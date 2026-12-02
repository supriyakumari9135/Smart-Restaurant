import { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { HTTP_STATUS, HttpStatusCode } from '../constants/httpStatus';
import { ApiErrorDetail, ApiResponse } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

interface SyntaxErrorWithStatus extends SyntaxError {
  status?: number;
  type?: string;
}

interface MongoDuplicateError extends Error {
  code?: number;
  keyValue?: Record<string, unknown>;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let statusCode: HttpStatusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details: ApiErrorDetail[] | undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'DATABASE_VALIDATION_ERROR';
    message = 'Database validation failed';
    details = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'INVALID_IDENTIFIER';
    message = `Invalid value provided for ${err.path}`;
  } else if ((err as MongoDuplicateError)?.code === 11000) {
    const duplicateKey = Object.keys((err as MongoDuplicateError).keyValue ?? {})[0];
    statusCode = HTTP_STATUS.CONFLICT;
    code = 'DUPLICATE_RESOURCE';
    message = duplicateKey
      ? `A record with this ${duplicateKey} already exists`
      : 'Duplicate resource conflict';
  } else if (
    err instanceof SyntaxError &&
    (err as SyntaxErrorWithStatus).status === 400 &&
    'body' in err
  ) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload';
  }

  logger.error('Request error handled', {
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    message: err instanceof Error ? err.message : String(err),
    ...(env.IS_PRODUCTION ? {} : { stack: err instanceof Error ? err.stack : undefined }),
  });

  const payload: ApiResponse<never> = {
    success: false,
    message,
    error: {
      code,
      ...(details && details.length > 0 ? { details } : {}),
    },
  };

  res.status(statusCode).json(payload);
};
