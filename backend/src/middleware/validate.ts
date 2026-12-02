import { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';

export interface RequestValidationSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

/**
 * Reusable Zod validation middleware for Phase 2+ modules.
 * Stores parsed payloads in `res.locals.validated` without mutating read-only Express 5 getters.
 */
export const validateRequest =
  (schemas: RequestValidationSchemas): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const validated: Record<string, unknown> = {};

      if (schemas.body) {
        const parsedBody = await schemas.body.parseAsync(req.body);
        req.body = parsedBody;
        validated.body = parsedBody;
      }

      if (schemas.query) {
        validated.query = await schemas.query.parseAsync(req.query);
      }

      if (schemas.params) {
        validated.params = await schemas.params.parseAsync(req.params);
      }

      res.locals.validated = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
