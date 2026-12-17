import { validator } from 'hono/validator';
import type { Context } from 'hono';
import type { ZodSchema } from 'zod';
import { effectiveKeys } from '@ticketing/shared/rbac/scope';
import { ValidationError } from './errors.js';
import type { RequestUser } from '../types/index.js';

export function validate<T>(
  target: 'json' | 'query' | 'param',
  schema: ZodSchema<T>,
  statusCode = 422,
) {
  return validator(target, (value) => {
    const result = schema.safeParse(value);
    if (!result.success) {
      throw new ValidationError('Validasi gagal', result.error.issues, statusCode);
    }
    return result.data as T;
  });
}

export function getValidated<T>(c: Context, target: 'json' | 'query' | 'param'): T {
  return (c.req.valid as (t: string) => unknown)(target) as T;
}

export const hasPerm = (c: Context, perm: string): boolean => {
    const user = c.get('user') as RequestUser | undefined;
    if (!user) return false;
    // Same effective keys as requirePerm in middleware/permission.ts, so route access and field gating stay in sync.
    return effectiveKeys({ is_system: user.is_system === true, keys: user.perms ?? [] }).includes(perm);
};
