import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  status: number;
  code: string;
  retryAfterSeconds?: number;

  constructor(status: number, message: string, code = 'ERROR', retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST', retryAfterSeconds?: number) =>
  new HttpError(400, message, code, retryAfterSeconds);
export const unauthorized = (message = 'Silakan login terlebih dahulu', code = 'UNAUTHORIZED') =>
  new HttpError(401, message, code);
export const forbidden = (message = 'Akses ditolak', code = 'FORBIDDEN') => new HttpError(403, message, code);
export const notFound = (message = 'Data tidak ditemukan', code = 'NOT_FOUND') => new HttpError(404, message, code);
export const conflict = (message: string, code = 'CONFLICT') => new HttpError(409, message, code);

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const error = err instanceof HttpError ? err : new HttpError(500, 'Terjadi kesalahan pada server', 'INTERNAL');
  if (!(err instanceof HttpError)) console.error('[api] error:', err);
  const payload: Record<string, unknown> = { error: error.message, code: error.code };
  if (error.retryAfterSeconds && error.retryAfterSeconds > 0) {
    payload.retryAfterSeconds = error.retryAfterSeconds;
    res.setHeader('Retry-After', String(error.retryAfterSeconds));
  }
  res.status(error.status).json(payload);
}
