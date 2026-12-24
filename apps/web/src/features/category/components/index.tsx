import { useMemo, useState } from "react";
import { Plus, RefreshCw, Tags } from "lucide-react";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Can } from "@/components/auth/can";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable } from "@/components/ui/table/data";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { PERMISSIONS } from "@/shared/permissions";
import type { ResponseCategoryItemDTO } from "@ticketing/shared/category/category.schema";
import {
    CATEGORY_EMPTY_TEXT, CATEGORY_STATUS_LABELS, CATEGORY_STATUS_TABS, categoryStatusCounts, filterCategoriesByStatus, type CategoryStatusTab,
} from "../category.labels";
import { useActionCategory, useCategories, useCategoryTableState } from "../use.category";
import { CategoryColumns } from "./table/columns";
import { CategoryAddDialog } from "./category-add-dialog";
import { CategoryEditDialog } from "./category-edit-dialog";

// CDP on 2026-12-25 measured a 557 px full-mode minimum with 12 px text and long rows;
// 700 keeps Urutan in the pop-in line at a 668 px container (AC4, D4).
const CATEGORY_POP_IN_THRESHOLD = 700;

const NO_ITEMS: ResponseCategoryItemDTO[] = [];

export function CategoryPage() {
    usePageTitle("Kategori");
    const table = useCategoryTableState();
    const { data, isLoading, isFetching, isError, refetch } = useCategories();
    const { deactivate, activate } = useActionCategory();
    const [addOpen, setAddOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<ResponseCategoryItemDTO | null>(null);

    const items = data?.items ?? NO_ITEMS;
    const counts = useMemo(() => categoryStatusCounts(items), [items]);
    const rows = useMemo(() => filterCategoriesByStatus(items, table.status), [items, table.status]);
    // The server sends `limit`: the web keeps no copy of the number (FA01).
    const limitReached = data !== undefined && items.length >= data.limit;
    const busyId = deactivate.isPending ? deactivate.variables : activate.isPending ? activate.variables : undefined;
    // `mutateAsync` keeps its identity, the mutation result object does not. With the result object in the deps the columns
    // were rebuilt on every render, the row buttons were replaced, and the button that opened a dialog was gone when the
    // dialog closed, so Escape left focus on body (QA r2 keyboard).
    const deactivateAsync = deactivate.mutateAsync;
    const activateAsync = activate.mutateAsync;
    const columns = useMemo(
        () => CategoryColumns({
            busyId,
            onEdit: setEditTarget,
            onDeactivate: (category) => void deactivateAsync(category.id).catch(() => undefined),
            onActivate: (category) => void activateAsync(category.id).catch(() => undefined),
        }),
        [busyId, deactivateAsync, activateAsync],
    );

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">Kategori</h1>
                    <p className="text-sm text-muted-foreground">
                        Kategori aktif tampil di formulir tiket sesuai Urutan. Kategori nonaktif tetap tercatat di tiket lama.
                    </p>
                </div>
                {!limitReached && (
                    <Can perm={PERMISSIONS.ticketing.categoryManage}>
                        <Button size="sm" className="font-bold shadow-none" onClick={() => setAddOpen(true)}>
                            <Plus aria-hidden="true" className="mr-2 size-4" /> Tambah Kategori
                        </Button>
                    </Can>
                )}
            </div>

            <Card className="rounded-md border-border shadow-none">
                <CardContent className="flex flex-col gap-3 p-6">
                    <Tabs value={table.status} onValueChange={(value) => void table.setStatus(value as CategoryStatusTab)}>
                        <TabsList>
                            {CATEGORY_STATUS_TABS.map((tab) => (
                                <TabsTrigger key={tab} value={tab}>{CATEGORY_STATUS_LABELS[tab]} ({counts[tab]})</TabsTrigger>
                            ))}
                        </TabsList>
                    </Tabs>
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-foreground">
                            Kategori <span className="ml-1 font-normal tabular-nums text-muted-foreground">({rows.length})</span>
                            {limitReached && <span className="ml-3 text-xs font-normal text-muted-foreground">Batas {data?.limit} kategori tercapai.</span>}
                        </h2>
                        <Button variant="ghost" size="xs" className="text-muted-foreground" disabled={isFetching} onClick={() => void refetch()}>
                            <RefreshCw aria-hidden="true" className="size-3.5" /> Muat Ulang
                        </Button>
                    </div>
                    {isError ? (
                        <div role="alert" className="flex flex-col items-center gap-2 py-10 text-center">
                            <p className="text-sm font-semibold text-foreground">Kategori tidak dapat dimuat</p>
                            <Button variant="outline" size="sm" onClick={() => void refetch()}>Coba Lagi</Button>
                        </div>
                    ) : isLoading ? (
                        <TableSkeleton />
                    ) : rows.length === 0 ? (
                        <div className="flex flex-col items-center gap-2 py-10 text-center">
                            <Tags aria-hidden="true" className="size-8 text-muted-foreground" />
                            <p className="text-sm font-semibold text-foreground">{CATEGORY_EMPTY_TEXT[table.status].headline}</p>
                            <p className="text-xs text-muted-foreground">{CATEGORY_EMPTY_TEXT[table.status].text}</p>
                            {table.status === "all" && !limitReached && (
                                <Can perm={PERMISSIONS.ticketing.categoryManage}>
                                    <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)}>Tambah Kategori</Button>
                                </Can>
                            )}
                        </div>
                    ) : (
                        <DataTable
                            popInThreshold={CATEGORY_POP_IN_THRESHOLD}
                            tableId="category-table"
                            persistState={false}
                            showPagination={false}
                            columns={columns}
                            data={rows}
                            page={1}
                            pageSize={rows.length}
                            total={rows.length}
                            onPageChange={() => undefined}
                            onPageSizeChange={() => undefined}
                            getRowId={(row: ResponseCategoryItemDTO) => row.id}
                        />
                    )}
                </CardContent>
            </Card>

            {addOpen && <CategoryAddDialog onOpenChange={setAddOpen} />}
            {editTarget && <CategoryEditDialog category={editTarget} onOpenChange={(open) => { if (!open) setEditTarget(null); }} />}
        </div>
    );
}
