// src/middleware/permission.ts
import type { MiddlewareHandler } from 'hono';
import { PERMISSIONS, type PermissionKey } from '@ticketing/shared/rbac/permissions';
import { deriveRole, type TicketingRole } from '@ticketing/shared/rbac/roles';
import { ForbiddenError } from '../lib/errors.js';
import type { RequestUser } from '../types/index.js';

export const requirePerm = (key: PermissionKey): MiddlewareHandler<{ Variables: { user: RequestUser } }> =>
  async (c, next) => {
    const user = c.get('user');
    // System positions bypass per-key checks — access must not depend on the
    // seed keeping permissions[] in sync with the registry after new keys ship.
    if (user?.is_system) {
      await next();
      return;
    }
    if (!user?.perms?.includes(key)) {
      throw new ForbiddenError(`Permission required: ${key}`);
    }
    await next();
  };

/**
 * Checks the derived role of the session, not one key (N5). `requirePerm` lets every is_system account pass and
 * lets a person with two role keys pass. This guard refuses both unless the derived role matches.
 * Chain order on a role route: requirePerm(role key), then requireRole(role).
 * Takes one or more roles: the session passes when its derived role is any of them (the ticket reader gate, S5 N6).
 */
export const requireRole = (...roles: [TicketingRole, ...TicketingRole[]]): MiddlewareHandler<{ Variables: { user: RequestUser } }> =>
  async (c, next) => {
    const user = c.get('user');
    const derived = user ? deriveRole({ is_system: user.is_system, permissions: user.perms ?? [] }) : null;
    if (derived === null || !roles.includes(derived)) {
      throw new ForbiddenError(`Role required: ${roles.join(' or ')}`);
    }
    await next();
  };

/**
 * True when the key list of the session holds the IT Staff key (N5, S6 BR4). The `is_system` bypass of `requirePerm` is not a key,
 * so Z gives false. The worker actions of S6 use it after `requirePerm`, because the worker is defined by a real key and the assignment.
 */
export const holdsItStaffKey = (user: Partial<RequestUser> | undefined): boolean =>
  user?.perms?.includes(PERMISSIONS.ticketing.roleItStaff) ?? false;

export const requireAnyPerm =(...keys: PermissionKey[]): MiddlewareHandler<{ Variables: { user: RequestUser } }> =>
  async (c, next) => {
    const user = c.get('user');
    if (user?.is_system || keys.some((key) => user?.perms?.includes(key))) {
      await next();
      return;
    }
    throw new ForbiddenError(`One permission required: ${keys.join(', ')}`);
  };
