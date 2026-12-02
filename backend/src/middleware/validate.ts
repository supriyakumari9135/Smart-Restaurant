import { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { sanitizeNoSqlPayload } from '../utils/sanitize';

export interface RequestValidationSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * Sanitizes payloads against NoSQL operator injection and validates
 * against Zod schemas before controller execution.
 */
export const validateRequest =
  (schemas: RequestValidationSchemas): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const validated: Record<string, unknown> = {};

      if (schemas.body) {
        const sanitizedBody = sanitizeNoSqlPayload(req.body);
        const parsedBody = await schemas.body.parseAsync(sanitizedBody);
        req.body = parsedBody;
        validated.body = parsedBody;
      }

      if (schemas.query) {
        const sanitizedQuery = sanitizeNoSqlPayload(req.query);
        validated.query = await schemas.query.parseAsync(sanitizedQuery);
      }

      if (schemas.params) {
        const sanitizedParams = sanitizeNoSqlPayload(req.params);
        validated.params = await schemas.params.parseAsync(sanitizedParams);
      }

      res.locals.validated = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
