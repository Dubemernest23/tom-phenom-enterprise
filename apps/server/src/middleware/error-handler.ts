import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../shared/appError.js';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
};

const logError = (req: { method: string; originalUrl: string }, err: unknown) => {
  const label = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`;

  if (err instanceof Error) {
    console.error(label, '-', err.name + ':', err.message);
    if (err.stack) console.error(err.stack);

    // mysql2 errors carry extra detail (code, errno, sqlMessage) that explains DB failures
    const dbErr = err as Error & { code?: string; errno?: number; sqlMessage?: string };
    if (dbErr.code || dbErr.sqlMessage) {
      console.error('  db details:', {
        code: dbErr.code,
        errno: dbErr.errno,
        sqlMessage: dbErr.sqlMessage,
      });
    }
  } else {
    console.error(label, '- non-Error thrown:', err);
  }
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Invalid request data.',
      issues: err.issues,
    });
    return;
  }

  if (err instanceof AppError) {
    // Expected 4xx errors (wrong password, not found) are routine, so only log server errors
    if (err.statusCode >= 500) logError(req, err);

    res.status(err.statusCode).json({
      error: env.nodeEnv === 'production' && err.statusCode >= 500
        ? 'Internal server error.'
        : err.message,
    });
    return;
  }

  // Anything else is unexpected, so always log it
  logError(req, err);

  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({
    error: env.nodeEnv === 'production' ? 'Internal server error.' : message,
  });
};