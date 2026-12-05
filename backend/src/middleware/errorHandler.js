export class ApiError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.name = 'ApiError';
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed.',
      details: err.flatten().fieldErrors,
    });
  }

  if (err?.name === 'ValidationError') {
    return res.status(400).json({
      error: err.message || 'Database schema validation failed.',
    });
  }

  if (err?.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    return res.status(409).json({
      error: `Duplicate entry conflict on ${keys.join(', ') || 'unique field'}.`,
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Authentication token is invalid or expired.',
    });
  }

  if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  console.error('[STACKYR API Error]', err);
  return res.status(500).json({
    error: 'Internal server error.',
  });
}
