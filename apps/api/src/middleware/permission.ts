// src/middleware/permission.ts
import type { MiddlewareHandler } from 'hono';
import type { PermissionKey } from '@ticketing/shared/rbac/permissions';
import { effectiveKeys } from '@ticketing/shared/rbac/scope';
import { ForbiddenError } from '../lib/errors.js';
import type { RequestUser } from '../types/index.js';

/**
 * The keys that a session counts as held. The `is_system` rule lives once in `effectiveKeys` (README BR8):
 * a bypass account passes every non-actor key and acts through an actor key only when it holds the key.
 */
const heldKeys = (user: RequestUser | undefined): string[] =>
  user ? effectiveKeys({ is_system: user.is_system === true, keys: user.perms ?? [] }) : [];

export const requirePerm = (key: PermissionKey): MiddlewareHandler<{ Variables: { user: RequestUser } }> =>
  async (c, next) => {
    if (!heldKeys(c.get('user')).includes(key)) {
      throw new ForbiddenError(`Permission required: ${key}`);
    }
    await next();
  };

export const requireAnyPerm = (...keys: PermissionKey[]): MiddlewareHandler<{ Variables: { user: RequestUser } }> =>
  async (c, next) => {
    const held = heldKeys(c.get('user'));
    if (!keys.some((key) => held.includes(key))) {
      throw new ForbiddenError(`One permission required: ${keys.join(', ')}`);
    }
    await next();
  };
