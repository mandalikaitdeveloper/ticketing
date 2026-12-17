import type { ResponseDepartmentDTO } from "@ticketing/shared/department/department.schema";
import { Can } from "@/components/auth/can";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DataTableColumnDef } from "@/components/ui/table/table-features";
import { PERMISSIONS } from "@/shared/permissions";

export function departmentColumns(onRename: (department: ResponseDepartmentDTO, trigger: HTMLButtonElement) => void)
    : DataTableColumnDef<ResponseDepartmentDTO>[] {
    return [
        {
            id: "department",
            header: "Departemen",
            enableHiding: false,
            cell: ({ row: { original: department } }) => (
                <div className="whitespace-normal break-words">
                    <div className="font-semibold">{department.display_name ?? department.slug}</div>
                    {department.display_name && <div className="text-xs text-muted-foreground">{department.slug}</div>}
                </div>
            ),
        },
        {
            id: "status",
            header: "Status",
            cell: ({ row: { original } }) => original.display_name
                ? <span className="text-muted-foreground">–</span>
                : <Badge variant="secondary">Belum Diberi Nama</Badge>,
        },
        {
            id: "actions",
            header: "Aksi",
            cell: ({ row: { original: department } }) => (
                <Can perm={PERMISSIONS.ticketing.departmentManage}>
                    <Button type="button" size="sm" variant="outline"
                        aria-label={`Ubah Nama ${department.display_name ?? department.slug}`}
                        onClick={(event) => onRename(department, event.currentTarget)}>
                        Ubah Nama
                    </Button>
                </Can>
            ),
        },
    ];
}
