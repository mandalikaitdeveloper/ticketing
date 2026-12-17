import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useActionAuth } from "../use.auth";

/**
 * Akses Ditolak: message page for a person with a session and no Ticketing key (BR12, AC17).
 * Centered card, no sidebar, one primary action: Keluar ends the session (docs/modules/rbac/ui.md).
 */
export function AccessDeniedPage() {
  const { logout } = useActionAuth();
  const busy = logout.isPending || logout.isSuccess;

  return (
    <main className="flex min-h-screen w-full items-center justify-center px-4 py-12">
      <Card className="w-full max-w-[420px] text-center">
        <CardHeader>
          <h1 className="text-xl leading-none font-semibold">Akses Ditolak</h1>
          <CardDescription>Anda belum memiliki hak akses Ticketing. Hubungi admin ERP.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" disabled={busy} onClick={() => logout.mutate()}>
            {busy ? "Keluar..." : "Keluar"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
