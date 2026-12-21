import { fireEvent, screen } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";

export function TestTicketDetail(props: Omit<ComponentProps<typeof TicketDetailPage>, "tab" | "onTabChange">) {
    const [tab, setTab] = useState("deskripsi");
    return <TicketDetailPage {...props} tab={tab} onTabChange={setTab} />;
}

export async function openTicketTab(label: "Deskripsi" | "Balasan" | "Riwayat") {
    const name = label === "Balasan" ? /^Balasan/ : label;
    fireEvent.mouseDown(await screen.findByRole("tab", { name }), { button: 0 });
    return screen.findByRole("tabpanel", { name });
}
