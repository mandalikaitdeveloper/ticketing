import prisma from "../../../config/prisma.js";
import { env } from "../../../config/env.js";
import { UnauthorizedError } from "../../../lib/errors.js";
import { deriveRole } from "@ticketing/shared/rbac/roles";
import type { ResponseMeSessionDTO } from "./me.schema.js";

/** ERP profile page. Trailing slashes of the ERP root are removed, so the URL has no double slash. */
export function erpProfileUrl(erpWebUrl: string): string {
    return `${erpWebUrl.replace(/\/+$/, "")}/me`;
}

/**
 * Identity of the caller's own session (S05). The session row is the source: a session that ended, expired,
 * or belongs to another `sub` returns 401, so a logout ends access at once.
 */
export async function getSessionIdentity(user: { id: string; fid?: string }): Promise<ResponseMeSessionDTO> {
    if (!user.fid) throw new UnauthorizedError("Session required");
    const session = await prisma.ssoSession.findFirst({
        where: { id: user.fid, sub: user.id, ended_at: null, expires_at: { gt: new Date() } },
    });
    if (!session) throw new UnauthorizedError("Session ended");
    // `division` is the department display name (department BR23). A department without a name, or a caller without a person row
    // yet, shows the ERP slug of the session. No division in the session means no department, so the answer is null.
    const person = await prisma.person.findUnique({ where: { sub: session.sub }, select: { department: { select: { display_name: true } } } });
    const departmentName = person?.department?.display_name?.trim();
    return {
        sub: session.sub,
        email: session.email,
        name: session.name,
        is_system: session.is_system,
        division: session.division === null ? null : departmentName || session.division,
        position: session.position,
        permissions: session.permissions,
        erp_profile_url: erpProfileUrl(env.ERP_WEB_URL),
        erp_web_url: env.ERP_WEB_URL,
        role: deriveRole({ is_system: session.is_system, permissions: session.permissions }),
    };
}
