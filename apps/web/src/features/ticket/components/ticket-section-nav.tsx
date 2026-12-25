import { useLayoutEffect, useRef } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatNumber } from "@/lib/utils";
import { REPLY_PAGE_SIZE } from "../reply/reply.queries";
import { useReplies } from "../reply/use.reply";

export function TicketSectionNav({ number, replyPage, tab, showBoard }: { number: number; replyPage: number; tab: string; showBoard: boolean }) {
    const replies = useReplies(number, { page: replyPage, take: REPLY_PAGE_SIZE });
    const labels = {
        deskripsi: "Deskripsi",
        balasan: replies.data ? `Balasan (${formatNumber(replies.data.total)})` : "Balasan",
        riwayat: "Riwayat",
        ...(showBoard && { papan: "Papan" }),
    };
    const bar = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const main = bar.current?.closest("main");
        if (main) main.scrollTop = 0;
    }, [tab]);

    return (
        <TabsList ref={bar} aria-label="Bagian tiket"
            className="h-auto w-full justify-start gap-1 rounded-none border-b bg-background p-0 max-md:sticky max-md:-top-4 max-md:z-10">
            {Object.entries(labels).map(([id, label]) => (
                <TabsTrigger key={id} value={id}
                    className="min-h-12 min-w-0 rounded-none border-0 border-b-2 px-1 text-muted-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-none max-sm:text-[13px] md:flex-none md:px-5">
                    {label}
                </TabsTrigger>
            ))}
        </TabsList>
    );
}
