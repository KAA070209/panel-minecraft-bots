import type { NextFunction, Response } from 'express';
import { env } from '../config/env';
import { store } from '../db/store';
import { forbidden, unauthorized } from './errors';
import type { AuthedRequest, WorkerRecord } from '../types';

export interface WorkerAuthedRequest extends AuthedRequest {
  worker?: WorkerRecord;
}

export async function requireWorkerAuth(
  req: WorkerAuthedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = String(req.headers.authorization || '');
    const bearer = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, '').trim() : '';
    const secret = bearer || String(req.headers['x-worker-secret'] || '').trim();
    if (!secret) throw unauthorized('Worker secret diperlukan', 'WORKER_AUTH_REQUIRED');

    const workerId = String(req.headers['x-worker-id'] || req.body?.workerId || '').trim();
    if (workerId) {
      const worker = await store.getWorker(workerId);
      if (!worker) {
        if (env.workerSecret !== secret) {
          throw forbidden('Worker secret tidak valid', 'WORKER_SECRET_INVALID');
        }
        return next();
      }
      if (worker.secretHash && worker.secretHash !== secret && env.workerSecret !== secret) {
        throw forbidden('Worker secret tidak valid', 'WORKER_SECRET_INVALID');
      }
      if (!worker.secretHash && env.workerSecret !== secret) {
        throw forbidden('Worker secret tidak valid', 'WORKER_SECRET_INVALID');
      }
      req.worker = worker;
      return next();
    }

    if (env.workerSecret !== secret) {
      throw forbidden('Worker secret tidak valid', 'WORKER_SECRET_INVALID');
    }
    next();
  } catch (error) {
    next(error);
  }
}