/**
 * Request Validation Middleware — Zod-powered runtime schema enforcement.
 *
 * Usage:
 *   import { validateBody } from '../middleware/validate.js';
 *   import { reconstructSchema } from '../schemas/index.js';
 *
 *   router.post('/reconstruct', validateBody(reconstructSchema), async (req, res) => {
 *     // req.body is now validated and typed
 *   });
 *
 * On validation failure:
 *   HTTP 400 with structured error response:
 *   {
 *     "error": "validation_failed",
 *     "message": "Request body validation failed",
 *     "issues": [
 *       { "path": "images.0.headPose.yaw", "message": "Required", "code": "invalid_type" }
 *     ]
 *   }
 *
 * Architecture note:
 *   This middleware runs ONLY on server-side Express routes. It does NOT
 *   enter the browser bundle. Zod is a server-only dependency.
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

/**
 * Create Express middleware that validates req.body against a Zod schema.
 * On success: replaces req.body with the parsed (and defaulted) value.
 * On failure: responds with 400 and structured validation errors.
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      }));

      res.status(400).json({
        error: 'validation_failed',
        message: 'Request body validation failed',
        issues,
      });
      return;
    }

    // Replace req.body with the validated + defaulted value
    req.body = result.data;
    next();
  };
}

/**
 * Validate query parameters against a Zod schema.
 */
export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      }));

      res.status(400).json({
        error: 'validation_failed',
        message: 'Query parameter validation failed',
        issues,
      });
      return;
    }

    (req as any).validatedQuery = result.data;
    next();
  };
}
