import type { ResponseMeSessionDTO } from "./auth.schema";

type RoleDisplaySource = Pick<ResponseMeSessionDTO, "division" | "position">;

const clean = (value: string | null | undefined): string => value?.trim() ?? "";

/** Display name of the ERP Jabatan: "<Division> · <Position>". Falls back to the part that exists. */
export function roleDisplayName(user: RoleDisplaySource | null | undefined): string {
    if (!user) return "";
    const division = clean(user.division);
    const position = clean(user.position);
    if (division && position) return `${division} · ${position}`;
    return position || division;
}

/** Avatar initials: the first letter of the first two words of the name, or "??" when there is none. */
export function initialsOf(name: string | null | undefined): string {
    const letters = (name ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0]);
    return letters.length ? letters.join("").toUpperCase() : "??";
}
