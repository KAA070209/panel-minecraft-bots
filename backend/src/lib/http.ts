import { z, type ZodTypeAny } from 'zod';
import { badRequest } from './errors';

export function parseBody<S extends ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Input tidak valid', 'VALIDATION_ERROR');
  }
  return result.data;
}
