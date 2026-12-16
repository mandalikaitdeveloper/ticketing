import { LogOut } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useActionAuth } from "@/features/auth/use.auth";

/**
 * "Keluar" of the account menus (topbar and sidebar). No confirmation: it loses no data (DS-M03).
 * The item stays busy after success because the browser is still leaving for ERP (AC24).
 */
export function LogoutMenuItem() {
  const { logout } = useActionAuth();
  const busy = logout.isPending || logout.isSuccess;

  return (
    <DropdownMenuItem
      onSelect={(event) => {
        // Keep the menu open so the busy label stays visible until the page navigates.
        event.preventDefault();
        logout.mutate();
      }}
      disabled={busy}
    >
      <LogOut />
      <span>{busy ? "Keluar..." : "Keluar"}</span>
    </DropdownMenuItem>
  );
}
