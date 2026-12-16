// The ERP permission manifest of Ticketing (ADR 0011 item 2). ERP takes the satellite keys from this
// file: an ERP admin uploads it to the Ticketing SSO client (ERP docs/integration/sso.md).
import { getAllPermissions } from "./permissions.js";
import { permissionLevel, type PermissionLevel } from "./permission-levels.js";
import { permissionPrerequisites } from "./permission-dependencies.js";

/** The SSO client code of Ticketing in ERP; every catalog key starts with `<app>:`. */
export const SSO_MANIFEST_APP = "ticketing";

export type SsoManifestPermission = {
  key: string;
  description: string;
  group: string;
  level: PermissionLevel;
  depends_on: string[];
};

export type SsoManifest = { format: 1; app: typeof SSO_MANIFEST_APP; permissions: SsoManifestPermission[] };

/** Builds the manifest from the catalog, the levels, and the prerequisites, in catalog order. */
export function buildSsoManifest(): SsoManifest {
  return {
    format: 1,
    app: SSO_MANIFEST_APP,
    permissions: getAllPermissions().map((p) => ({
      key: p.key,
      description: p.description,
      group: p.group,
      level: permissionLevel(p.key),
      depends_on: [...permissionPrerequisites(p.key)],
    })),
  };
}

/** The exact file text: two-space JSON and a final newline, so a regenerated file has no diff. */
export function renderSsoManifest(manifest: SsoManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
