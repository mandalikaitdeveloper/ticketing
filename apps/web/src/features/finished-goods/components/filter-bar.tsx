import { RotateCcw, Search } from "lucide-react";
import { FINISHED_GOODS_GENDER_FILTER_VALUES, FINISHED_GOODS_STATUS_FILTER_VALUES } from "@ticketing/shared/finished-goods/finished-goods.schema";
import type {
    QueryFinishedGoodsListDTO,
    ResponseFinishedGoodsFilterOptionsDTO,
} from "@ticketing/shared/finished-goods/finished-goods.schema";
import { Button } from "@/components/ui/button";
import { SelectFilter } from "@/components/ui/form/select";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
    GENDER_FILTER_OPTIONS,
    STATUS_FILTER_OPTIONS,
    categoryOptions,
    sizeOptions,
} from "../finished-goods.utils";
import type { useFinishedGoodsFilterOptions, useFinishedGoodsTableState } from "../use.finished-goods";

type Table = ReturnType<typeof useFinishedGoodsTableState>;
type Options = ReturnType<typeof useFinishedGoodsFilterOptions>;

type Props = {
    table: Pick<
        Table,
        "searchInput" | "setSearch" | "hasCriteria" | "setCategory" | "setSize" | "setStatus" | "setGender" | "resetAll"
    >;
    params: QueryFinishedGoodsListDTO;
    options: Pick<Options, "data" | "isLoading" | "isError" | "isFetching" | "refetch">;
};

const asStatus = (value: string | number) => FINISHED_GOODS_STATUS_FILTER_VALUES.find((status) => status === value);
const asGender = (value: string | number) => FINISHED_GOODS_GENDER_FILTER_VALUES.find((gender) => gender === value);

/**
 * Search, four filters, and Atur Ulang of Daftar Produk. Category and size options come from the
 * filter-options request: its failure keeps the selected values (fallback labels) and offers its own
 * Coba Lagi. Search inside a selector only narrows the options already returned.
 */
export function FinishedGoodsFilterBar({ table, params, options }: Props) {
    const optionData: ResponseFinishedGoodsFilterOptionsDTO | undefined = options.data;
    return (
        <div className="flex w-full min-w-0 flex-col gap-3">
            <div className="flex min-w-0 flex-col gap-2 xl:flex-row xl:items-center">
                <InputGroup className="w-full min-w-0 bg-card xl:w-72 xl:shrink-0">
                    <InputGroupAddon>
                        <Search aria-hidden="true" className="size-4 text-muted-foreground" />
                    </InputGroupAddon>
                    <InputGroupInput
                        placeholder="Cari kode atau nama produk"
                        aria-label="Cari kode atau nama produk"
                        maxLength={100}
                        value={table.searchInput}
                        className="h-9 text-xs font-medium"
                        onChange={(event) => table.setSearch(event.target.value)}
                    />
                </InputGroup>
                <div className="grid w-full min-w-0 grid-cols-2 gap-2 sm:grid-cols-4 xl:flex-1">
                    <SelectFilter
                        className="min-w-0"
                        aria-label="Kategori Produk"
                        placeholder="Kategori Produk"
                        canSearching
                        isLoading={options.isLoading}
                        value={params.category_slug}
                        options={categoryOptions(optionData, params.category_slug)}
                        onChange={(value) => table.setCategory(String(value))}
                        onReset={() => table.setCategory(undefined)}
                    />
                    <SelectFilter
                        className="min-w-0"
                        aria-label="Ukuran"
                        placeholder="Ukuran"
                        canSearching
                        isLoading={options.isLoading}
                        value={params.size}
                        options={sizeOptions(optionData, params.size)}
                        onChange={(value) => table.setSize(Number(value))}
                        onReset={() => table.setSize(undefined)}
                    />
                    <SelectFilter
                        className="min-w-0"
                        aria-label="Status Produk"
                        placeholder="Status Produk"
                        value={params.status}
                        options={STATUS_FILTER_OPTIONS}
                        onChange={(value) => table.setStatus(asStatus(value))}
                        onReset={() => table.setStatus(undefined)}
                    />
                    <SelectFilter
                        className="min-w-0"
                        aria-label="Gender"
                        placeholder="Gender"
                        value={params.gender}
                        options={GENDER_FILTER_OPTIONS}
                        onChange={(value) => table.setGender(asGender(value))}
                        onReset={() => table.setGender(undefined)}
                    />
                </div>
                {table.hasCriteria && (
                    <Button variant="ghost" size="sm" className="shrink-0 self-start text-xs xl:self-auto" onClick={table.resetAll}>
                        <RotateCcw aria-hidden="true" className="size-3" /> Atur Ulang
                    </Button>
                )}
            </div>
            {options.isError && (
                <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Opsi kategori dan ukuran belum dapat dimuat.</span>
                    <Button
                        variant="outline"
                        size="sm"
                        aria-label="Coba Lagi memuat opsi filter"
                        disabled={options.isFetching}
                        onClick={() => void options.refetch()}
                    >
                        Coba Lagi
                    </Button>
                </div>
            )}
        </div>
    );
}
