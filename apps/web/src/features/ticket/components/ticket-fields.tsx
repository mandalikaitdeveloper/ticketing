import type { UseFormReturn } from "react-hook-form";
import { TICKET_TYPE, type TicketTypeDTO } from "@ticketing/shared/enums";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { InputForm } from "@/components/ui/form/input";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { SelectForm } from "@/components/ui/form/select";
import { TextareaForm } from "@/components/ui/form/text.area";
import { TICKET_TYPE_LABELS, TITLE_PUBLIC_TEXT, TYPE_CATEGORY_LOCKED_TEXT } from "../ticket.labels";
import type { TicketFieldsValues } from "../ticket-form.schema";
import { useTicketCategories } from "../use.ticket";

// One example per type (ticket BR38, ui.md → Software request types and categories). No example names a device repair.
const examples: Record<TicketTypeDTO, string> = {
    incident: "Transaksi POS gagal disimpan, laporan ERP tidak muncul",
    service: "Tambah kolom di laporan, ubah alur persetujuan cuti di HRIS",
    access: "Akun baru atau tambah hak menu di ERP, POS, HRIS",
    project: "Modul baru, integrasi POS ke ERP, aplikasi baru",
    procurement: "Lisensi software, langganan aplikasi, laptop atau server baru",
};

export const ticketTypeOptions = TICKET_TYPE.map((value) => ({ value, label: TICKET_TYPE_LABELS[value], description: examples[value] }));

export function TicketCategoryField({ control, error, categories, current, busy }: {
    control: UseFormReturn<TicketFieldsValues>["control"] | UseFormReturn<Pick<TicketFieldsValues, "type" | "category_id">>["control"];
    error?: { message?: string };
    categories: ReturnType<typeof useTicketCategories>;
    current?: ResponseTicketDTO["category"];
    busy: boolean;
}) {
    const options = (categories.data?.items ?? []).map((category) => ({ label: category.name, value: category.id }));
    if (current && !options.some((option) => option.value === current.id)) {
        const inactive = !current.is_active || Boolean(categories.data);
        options.push({ label: inactive ? `${current.name} (nonaktif)` : current.name, value: current.id });
    }
    return (
        <div className="space-y-2">
            <SelectForm name="category_id" control={control} label="Kategori" placeholder="Pilih kategori" required
                options={options} isLoading={categories.isPending} disabled={busy || !options.length} error={error} />
            {categories.isError && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <p role="alert">Kategori tidak dapat dimuat.</p>
                    <Button type="button" variant="link" size="sm" disabled={busy || categories.isFetching}
                        onClick={() => void categories.refetch()}>Coba Lagi</Button>
                </div>
            )}
            {categories.isSuccess && !options.length && (
                <p role="status" className="text-sm text-muted-foreground">Belum ada kategori aktif. Hubungi Admin IT.</p>
            )}
        </div>
    );
}

export function TicketFields({ form, categories, current, busy, typeCategoryLocked = false }: {
    form: UseFormReturn<TicketFieldsValues>;
    categories: ReturnType<typeof useTicketCategories>;
    current?: ResponseTicketDTO["category"];
    busy: boolean;
    /** After an IT Admin reclassified the ticket, type and category show their stored values and stay disabled (BR33). */
    typeCategoryLocked?: boolean;
}) {
    const { control, formState: { errors } } = form;
    const fixed = busy || typeCategoryLocked;
    return (
        <>
            <div className="space-y-1">
                <InputForm name="title" control={control} label="Judul" maxLength={120} required readOnly={busy}
                    error={errors.title} aria-invalid={Boolean(errors.title)} aria-describedby="ticket-title-hint" />
                <p id="ticket-title-hint" className="text-xs text-muted-foreground">{TITLE_PUBLIC_TEXT}</p>
            </div>
            <RadioGroupForm name="type" control={control} label="Jenis Permintaan" options={ticketTypeOptions} disabled={fixed} />
            <TicketCategoryField control={control} error={errors.category_id} categories={categories} current={current} busy={fixed} />
            {typeCategoryLocked && <p className="text-xs text-muted-foreground">{TYPE_CATEGORY_LOCKED_TEXT}</p>}
            <div className="space-y-1">
                <TextareaForm name="description" control={control} label="Deskripsi" maxLength={4000} required
                    readOnly={busy} aria-invalid={Boolean(errors.description)} aria-describedby="ticket-password-hint" error={errors.description} />
                <p id="ticket-password-hint" className="text-xs text-muted-foreground">
                    Jangan menulis kata sandi di deskripsi.
                    {!current && <span> Bila perlu, sertakan foto atau dokumen di Lampiran.</span>}
                </p>
            </div>
        </>
    );
}
