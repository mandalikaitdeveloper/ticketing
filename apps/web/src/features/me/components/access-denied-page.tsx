import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useActionAuth } from "@/features/auth/use.auth";

export function AccessDeniedPage() {
    usePageTitle("Akses Ditolak");
    const { logout } = useActionAuth();
    const busy = logout.isPending || logout.isSuccess;

    return (
        <main className="flex min-h-dvh items-center justify-center px-4 py-12">
            <Card className="w-full max-w-md text-center">
                <CardHeader>
                    <h1 className="text-xl font-semibold">Akses Ditolak</h1>
                    <CardDescription>
                        Akun Anda belum punya peran di Ticketing. Hubungi admin ERP untuk meminta izin.
                    </CardDescription>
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
