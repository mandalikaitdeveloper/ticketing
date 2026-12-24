import type { ResponseTicketAssignmentItemDTO } from "@ticketing/shared/ticket/ticket.schema";

type RequesterCellProps = Pick<ResponseTicketAssignmentItemDTO, "requester" | "department">;

export function departmentLabel({ department }: Pick<RequesterCellProps, "department">) {
    return department?.display_name ?? department?.slug ?? "Tanpa departemen";
}

export function RequesterCell({ requester, department }: RequesterCellProps) {
    return (
        <span className="wrap-anywhere whitespace-normal">
            {requester.name}{" "}
            <span className="block text-xs text-muted-foreground [dl_&]:inline [dl_&]:[font-size:inherit] [dl_&]:before:content-['('] [dl_&]:after:content-[')']">
                {departmentLabel({ department })}
            </span>
        </span>
    );
}
