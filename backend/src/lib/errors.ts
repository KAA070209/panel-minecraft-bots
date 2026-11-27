import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST') => new HttpError(400, message, code);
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
  res.status(error.status).json({ error: error.message, code: error.code });
}
