import { describe, expect, it } from "vitest";
import {
    applyCardMove, columnDropPosition, dropTarget, isBoardWindowOpen, keyboardCardStep, keyboardColumnStep,
} from "@/features/ticket/board/board.move";
import { boardErrorText } from "@/features/ticket/board/board.errors";
import { ApiClientError } from "@/lib/api";
import { cardAnnouncement, columnAnnouncement } from "@/features/ticket/board/board.announcements";
import {
    assigneeOptions, CardFormSchema, NO_ASSIGNEE, QuickAddFormSchema, toCardCreateRequest, toCardFormValues, toCardMoveRequest,
    toCardUpdateRequest,
} from "@/features/ticket/board/board-form.schema";
import { ids, layout, makeBoard, makeCard } from "./board.fixture";

const columns = () => makeBoard().board!.columns;

describe("drop place of a dragged card", () => {
    it("takes the index of the card under it in the same column, in both directions", () => {
        expect(dropTarget(columns(), ids.a, ids.b, false)).toEqual({ columnId: ids.todo, position: 1 });
        expect(dropTarget(columns(), ids.b, ids.a, false)).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("goes before or after a card of another column by the half under the pointer", () => {
        expect(dropTarget(columns(), ids.a, ids.c, false)).toEqual({ columnId: ids.done, position: 0 });
        expect(dropTarget(columns(), ids.a, ids.c, true)).toEqual({ columnId: ids.done, position: 1 });
    });

    it("goes to the end of a column that is under it", () => {
        expect(dropTarget(columns(), ids.a, ids.doing, false)).toEqual({ columnId: ids.doing, position: 0 });
        expect(dropTarget(columns(), ids.a, ids.done, false)).toEqual({ columnId: ids.done, position: 1 });
        expect(dropTarget(columns(), ids.a, ids.todo, false)).toEqual({ columnId: ids.todo, position: 1 });
    });

    it("has no place for an unknown card or target", () => {
        expect(dropTarget(columns(), "x", ids.todo, false)).toBeNull();
        expect(dropTarget(columns(), ids.a, "x", false)).toBeNull();
    });

    it("gives the column position under a dragged column, also when a card is under it", () => {
        expect(columnDropPosition(columns(), ids.done)).toBe(2);
        expect(columnDropPosition(columns(), ids.c)).toBe(2);
        expect(columnDropPosition(columns(), "x")).toBe(-1);
    });

    it("keeps the card out of the late mark in the done column", () => {
        const late = makeBoard();
        late.board!.columns[0]!.cards[0] = makeCard({ is_late: true });
        const moved = applyCardMove(late, ids.a, ids.done, 0);
        expect(moved.board!.columns[2]!.cards[0]!.is_late).toBe(false);
        expect(layout(moved)?.[0]).toEqual(["Belum mulai", ["Uji ekspor"]]);
    });
});

describe("keyboard drag steps", () => {
    /** "Belum mulai" = [a, b, d], "Dikerjakan" = [], "Selesai" = [c]. */
    const threeCards = () => {
        const board = columns();
        board[0]!.cards.push(makeCard({ id: "d", title: "Ketiga", position: 2 }));
        return board;
    };
    /** The place after the arrow presses, or null when the last press has nowhere to go. */
    const press = (cardId: string, ...keys: string[]) => {
        const board = threeCards();
        let over: string | null = cardId;
        for (const key of keys) over = over && keyboardCardStep(board, cardId, over, key);
        return over && dropTarget(board, cardId, over, false);
    };

    it("moves a middle card one place up and down inside its column", () => {
        expect(press(ids.b, "ArrowUp")).toEqual({ columnId: ids.todo, position: 0 });
        expect(press(ids.b, "ArrowDown")).toEqual({ columnId: ids.todo, position: 2 });
    });

    it("has no step above the first card or below the last card", () => {
        expect(press(ids.a, "ArrowUp")).toBeNull();
        expect(press("d", "ArrowDown")).toBeNull();
    });

    it("goes to the neighbor column, also an empty one, and keeps the row where it can", () => {
        expect(press(ids.b, "ArrowRight")).toEqual({ columnId: ids.doing, position: 0 });
        expect(press(ids.a, "ArrowRight", "ArrowRight")).toEqual({ columnId: ids.done, position: 0 });
        expect(press(ids.b, "ArrowRight", "ArrowRight")).toEqual({ columnId: ids.done, position: 0 });
        expect(press(ids.c, "ArrowLeft")).toEqual({ columnId: ids.doing, position: 0 });
    });

    it("has no step left of the first column or right of the last column", () => {
        expect(press(ids.a, "ArrowLeft")).toBeNull();
        expect(press(ids.c, "ArrowRight")).toBeNull();
    });

    it("takes two moves in a row, from the place of the last one", () => {
        expect(press(ids.a, "ArrowDown", "ArrowDown")).toEqual({ columnId: ids.todo, position: 2 });
        expect(press(ids.a, "ArrowDown", "ArrowUp")).toEqual({ columnId: ids.todo, position: 0 });
        expect(press(ids.c, "ArrowLeft", "ArrowLeft")).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("reaches the end of another column and the places before its cards", () => {
        const board = threeCards();
        const over = keyboardCardStep(board, ids.a, ids.c, "ArrowDown")!;
        expect(dropTarget(board, ids.a, over, false)).toEqual({ columnId: ids.done, position: 1 });
        expect(keyboardCardStep(board, ids.a, over, "ArrowDown")).toBeNull();
        expect(keyboardCardStep(board, ids.a, over, "ArrowUp")).toBe(ids.c);
    });

    it("moves a column one place per Left or Right, and ignores Up and Down", () => {
        const board = columns();
        expect(keyboardColumnStep(board, ids.todo, "ArrowRight")).toBe(ids.doing);
        expect(keyboardColumnStep(board, ids.doing, "ArrowRight")).toBe(ids.done);
        expect(keyboardColumnStep(board, ids.done, "ArrowLeft")).toBe(ids.doing);
        expect(keyboardColumnStep(board, ids.todo, "ArrowLeft")).toBeNull();
        expect(keyboardColumnStep(board, ids.done, "ArrowRight")).toBeNull();
        expect(keyboardColumnStep(board, ids.doing, "ArrowUp")).toBeNull();
    });
});

describe("Indonesian drag announcements", () => {
    it("names the card, the column, and the position", () => {
        const place = { columnId: ids.doing, position: 0 };
        expect(cardAnnouncement("lift", columns(), ids.a)).toBe("Kartu Siapkan server diangkat dari Belum mulai, posisi 1 dari 2.");
        expect(cardAnnouncement("over", columns(), ids.a, place)).toBe("Kartu Siapkan server berada di Dikerjakan, posisi 1 dari 1.");
        expect(cardAnnouncement("drop", columns(), ids.a, place)).toBe("Kartu Siapkan server dipindah ke Dikerjakan, posisi 1 dari 1.");
        expect(cardAnnouncement("drop", columns(), ids.a, { columnId: ids.todo, position: 1 }))
            .toBe("Kartu Siapkan server dipindah ke Belum mulai, posisi 2 dari 2.");
        expect(cardAnnouncement("cancel", columns(), ids.a)).toBe("Pemindahan kartu Siapkan server dibatalkan.");
        expect(cardAnnouncement("drop", columns(), ids.a)).toBe("Pemindahan kartu Siapkan server dibatalkan.");
    });

    it("names the column and its position", () => {
        expect(columnAnnouncement("lift", columns(), ids.done)).toBe("Kolom Selesai diangkat dari posisi 3 dari 3.");
        expect(columnAnnouncement("over", columns(), ids.done, 0)).toBe("Kolom Selesai berada di posisi 1 dari 3.");
        expect(columnAnnouncement("drop", columns(), ids.done, 0)).toBe("Kolom Selesai dipindah ke posisi 1 dari 3.");
        expect(columnAnnouncement("cancel", columns(), ids.done)).toBe("Pemindahan kolom Selesai dibatalkan.");
    });
});

describe("board write errors (FS06)", () => {
    it("shows the API text of a refusal, and a generic Indonesian text for any other error", () => {
        expect(boardErrorText(new ApiClientError(500, "Terjadi kesalahan server"))).toBe("Terjadi kesalahan server");
        // A network failure is a TypeError of fetch with a browser text.
        expect(boardErrorText(new TypeError("Failed to fetch") as ApiClientError)).toBe("Terjadi kesalahan. Silakan coba lagi.");
    });
});

describe("board write window (BR6)", () => {
    it("is open only with a PIC on an active ticket", () => {
        const assignee = { id: "p" };
        for (const status of ["new", "in_progress", "waiting_requester"]) expect(isBoardWindowOpen({ status, assignee })).toBe(true);
        for (const status of ["resolved", "closed", "rejected", "cancelled"]) expect(isBoardWindowOpen({ status, assignee })).toBe(false);
        expect(isBoardWindowOpen({ status: "new", assignee: null })).toBe(false);
    });
});

describe("board forms", () => {
    const stored = makeCard({ notes: "Lama", target_date: "2026-12-24", assignee: { id: ids.b, name: "Bayu", is_member: false } });

    it("loads a card into the form, with the sentinel for no assignee", () => {
        expect(toCardFormValues(stored)).toEqual({ title: "Siapkan server", notes: "Lama", target_date: "2026-12-24", assignee_id: ids.b });
        expect(toCardFormValues(makeCard())).toEqual({ title: "Siapkan server", notes: "", target_date: undefined, assignee_id: NO_ASSIGNEE });
    });

    it("sends only the changed fields, and null clears the date and the assignee", () => {
        const values = toCardFormValues(stored);
        expect(toCardUpdateRequest(values, stored)).toBeNull();
        expect(toCardUpdateRequest({ ...values, title: "Judul baru" }, stored)).toEqual({ title: "Judul baru" });
        expect(toCardUpdateRequest({ ...values, notes: "", target_date: undefined, assignee_id: NO_ASSIGNEE }, stored))
            .toEqual({ notes: "", target_date: null, assignee_id: null });
    });

    it("keeps the shared limits and Indonesian messages, and trims the text", () => {
        const values = toCardFormValues(makeCard());
        expect(CardFormSchema.parse({ ...values, title: "  Rapi  " }).title).toBe("Rapi");
        const errors = CardFormSchema.safeParse({ ...values, title: " ", notes: "a".repeat(2001) }).error?.issues.map((issue) => issue.message);
        expect(errors).toEqual(["Judul kartu wajib diisi", "Catatan maksimal 2000 karakter"]);
        expect(QuickAddFormSchema.safeParse({ card_title: "a".repeat(121) }).error?.issues[0]?.message).toBe("Judul kartu maksimal 120 karakter");
    });

    it("converts the quick add and the move form to the wire body", () => {
        expect(toCardCreateRequest({ card_title: "Baru" }, ids.doing)).toEqual({ column_id: ids.doing, title: "Baru" });
        expect(toCardMoveRequest({ column_id: ids.done, position: "top" }, columns(), ids.a)).toEqual({ column_id: ids.done, position: 0 });
        expect(toCardMoveRequest({ column_id: ids.done, position: "bottom" }, columns(), ids.a)).toEqual({ column_id: ids.done, position: 1 });
        expect(toCardMoveRequest({ column_id: ids.todo, position: "bottom" }, columns(), ids.a)).toEqual({ column_id: ids.todo, position: 1 });
    });

    it("offers the PIC and the helpers, and keeps a former member as a marked option", () => {
        const pic = { id: "p1", name: "Dimas" };
        const helpers = [{ id: "p2", name: "Sari" }];
        const members = [{ value: NO_ASSIGNEE, label: "Tanpa pelaksana" }, { value: "p1", label: "Dimas (PIC)" }, { value: "p2", label: "Sari" }];
        expect(assigneeOptions(pic, helpers, null)).toEqual(members);
        expect(assigneeOptions(pic, helpers, { id: "p2", name: "Sari", is_member: true })).toEqual(members);
        expect(assigneeOptions(pic, helpers, { id: "p9", name: "Bayu", is_member: false }))
            .toEqual([...members, { value: "p9", label: "Bayu (bukan anggota tiket lagi)" }]);
    });
});
