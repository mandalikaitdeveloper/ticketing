import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { startSsoLoginAfterSignOut } from "../auth.sso";

export function LogoutSpinner() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center bg-background">
      <Loader2 aria-hidden="true" className="size-8 text-primary motion-safe:animate-spin" />
      <span className="sr-only">Kembali ke halaman masuk…</span>
    </div>
  );
}

export function SignedOutPage() {
  useEffect(() => {
    startSsoLoginAfterSignOut();
  }, []);

  return <LogoutSpinner />;
}
