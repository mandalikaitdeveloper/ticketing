import { LogOut } from "lucide-react";
import { useState } from "react";
import { useAtomValue } from "jotai";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useActionAuth } from "@/features/auth/use.auth";
import { hasUnsavedFormTextAtom } from "@/lib/unsaved-form";
import { LogoutConfirmDialog } from "./logout-confirm-dialog";

export function LogoutMenuItem() {
  const { logout } = useActionAuth();
  const hasUnsavedText = useAtomValue(hasUnsavedFormTextAtom);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const busy = logout.isPending || logout.isSuccess;

  return (
    <>
      <DropdownMenuItem
        onSelect={(event) => {
          if (hasUnsavedText) {
            // The confirmation dialog is mounted inside the menu.
            event.preventDefault();
            setConfirmOpen(true);
          } else {
            logout.mutate();
          }
        }}
        disabled={busy}
      >
        <LogOut />
        <span>{busy ? "Keluar..." : "Keluar"}</span>
      </DropdownMenuItem>
      <LogoutConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} onConfirm={() => logout.mutate()} />
    </>
  );
}
