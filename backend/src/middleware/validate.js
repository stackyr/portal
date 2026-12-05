import { ApiError } from './errorHandler.js';

export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (params) {
        const res = params.safeParse(req.params);
        if (!res.success) {
          throw new ApiError(400, 'Invalid route parameters.', res.error.flatten().fieldErrors);
        }
        req.params = res.data;
      }
      if (query) {
        const res = query.safeParse(req.query);
        if (!res.success) {
          throw new ApiError(400, 'Invalid query parameters.', res.error.flatten().fieldErrors);
        }
        req.validatedQuery = res.data;
      }
      if (body) {
        const res = body.safeParse(req.body);
        if (!res.success) {
          const fieldErrors = res.error.flatten().fieldErrors;
          const firstMsg = Object.values(fieldErrors).flat()[0];
          throw new ApiError(400, firstMsg || 'Invalid request body.', fieldErrors);
        }
        req.body = res.data;
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
