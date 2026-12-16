import { ExternalLink } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoField } from "@/components/ui/info-field";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/components/providers/page-title";
import { isHttpUrl } from "@/lib/safe-url";
import { useMe } from "../use.me";

const EMPTY_VALUE = "-";

/** Object page, display only (BR16): the data comes from ERP, so Ticketing has no edit control. */
export function MeProfilePage() {
    usePageTitle("Profil");
    const { data: me, isLoading, isError } = useMe();

    if (isError) {
        return (
            <Alert variant="destructive">
                <AlertDescription>Profil tidak bisa dimuat. Muat ulang halaman.</AlertDescription>
            </Alert>
        );
    }

    if (isLoading || !me) {
        return (
            <div className="flex w-full flex-col gap-5">
                <Skeleton className="h-8 w-56" />
                <Skeleton className="h-32 w-full rounded-md" />
                <Skeleton className="h-32 w-full rounded-md" />
            </div>
        );
    }

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground">{me.name}</h1>
                {isHttpUrl(me.erp_profile_url) && (
                    <Button variant="outline" asChild>
                        <a href={me.erp_profile_url} target="_blank" rel="noopener noreferrer">
                            Kelola profil di ERP
                            <ExternalLink aria-hidden />
                        </a>
                    </Button>
                )}
            </div>

            <Card role="region" aria-label="Identitas">
                <CardHeader>
                    <CardTitle>Identitas</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InfoField label="Nama">{me.name}</InfoField>
                    <InfoField label="Email">{me.email}</InfoField>
                </CardContent>
            </Card>

            <Card role="region" aria-label="Jabatan">
                <CardHeader>
                    <CardTitle>Jabatan</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <InfoField label="Divisi">{me.division ?? EMPTY_VALUE}</InfoField>
                    <InfoField label="Jabatan">{me.position ?? EMPTY_VALUE}</InfoField>
                    {me.is_system && <Badge variant="secondary" className="w-fit">Akses sistem</Badge>}
                </CardContent>
            </Card>
        </div>
    );
}
