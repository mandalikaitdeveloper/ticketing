import { Link } from "@tanstack/react-router";
import type { ResponseTicketDashboardWorkloadDTO } from "@ticketing/shared/ticket/dashboard/dashboard.schema";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { CardHeading, CardShell, type CardQuery } from "../../summary/components/card-shell";

type WorkloadQuery = CardQuery<ResponseTicketDashboardWorkloadDTO>;

export function WorkloadTile({ query }: { query: WorkloadQuery }) {
    return (
        <CardShell label="BEBAN KERJA STAF" query={query} showTime={false}>
            {(data) => {
                const open = data.items.reduce((sum, row) => sum + row.open_count, 0);
                const staff = data.items.filter((row) => row.is_it_staff).length;
                return (
                    <>
                        <CardHeading label="BEBAN KERJA STAF" />
                        <p className="text-3xl font-bold tabular-nums">{open} tiket terbuka</p>
                        <p className="text-xs text-muted-foreground">{staff} Staf IT</p>
                    </>
                );
            }}
        </CardShell>
    );
}

export function WorkloadList({ query }: { query: WorkloadQuery }) {
    return (
        <CardShell label="Beban Kerja Staf" query={query}>
            {(data) => (
                <>
                    <h2 className="text-sm font-semibold">Beban Kerja Staf</h2>
                    {data.items.length === 0 ? (
                        <div>
                            <p className="font-semibold">Belum ada Staf IT.</p>
                            <p className="text-sm text-muted-foreground">Staf IT tampil setelah masuk ke Ticketing dengan izin Staf IT.</p>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Staf IT</TableHead>
                                    <TableHead className="text-right">Terbuka</TableHead>
                                    <TableHead className="text-right">Lewat Target</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.items.map((row) => (
                                    <TableRow key={row.person.id}>
                                        <TableCell>
                                            <Link
                                                to="/ticket/assignment"
                                                search={{ view: "assigned", assignee_id: row.person.id }}
                                                className="font-medium text-primary hover:underline"
                                            >
                                                {row.person.name}
                                            </Link>
                                            {!row.is_it_staff && <Badge variant="secondary" className="ml-2">Bukan Staf IT lagi</Badge>}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">{row.open_count}</TableCell>
                                        <TableCell className={cn("text-right tabular-nums", row.late_count > 0 && "font-semibold text-destructive")}>
                                            {row.late_count}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </>
            )}
        </CardShell>
    );
}
