import { describe, expect, it } from "vitest";
import {
    applyCardMove, columnDropPosition, dropTarget, isBoardWindowOpen, keyboardCardStep, keyboardColumnStep, pointerOverId,
} from "@/features/ticket/board/board.move";
import { boardErrorText, boardLockedText } from "@/features/ticket/board/board.errors";
import { ApiClientError } from "@/lib/api";
import { cardAnnouncement, columnAnnouncement } from "@/features/ticket/board/board.announcements";
import {
    assigneeOptions, CardFormSchema, MoveFormSchema, NO_ASSIGNEE, QuickAddFormSchema, toCardCreateRequest, toCardFormValues, toCardMoveRequest,
    toCardUpdateRequest,
} from "@/features/ticket/board/board-form.schema";
import { ids, layout, makeBoard, makeCard } from "./board.fixture";

const columns = () => makeBoard().board!.columns;

describe("drop place of a dragged card", () => {
    it("takes the index of the card under it in the same column, in both directions", () => {
        expect(dropTarget(columns(), ids.a, ids.b)).toEqual({ columnId: ids.todo, position: 1 });
        expect(dropTarget(columns(), ids.b, ids.a)).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("goes before a card of another column that is under it", () => {
        expect(dropTarget(columns(), ids.a, ids.c)).toEqual({ columnId: ids.done, position: 0 });
    });

    it("goes to the end of a column that is under it", () => {
        expect(dropTarget(columns(), ids.a, ids.doing)).toEqual({ columnId: ids.doing, position: 0 });
        expect(dropTarget(columns(), ids.a, ids.done)).toEqual({ columnId: ids.done, position: 1 });
        expect(dropTarget(columns(), ids.a, ids.todo)).toEqual({ columnId: ids.todo, position: 1 });
    });

    it("has no place for an unknown card or target", () => {
        expect(dropTarget(columns(), "x", ids.todo)).toBeNull();
        expect(dropTarget(columns(), ids.a, "x")).toBeNull();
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

describe("pointer drag target (B-F1, B-F2, B-F3)", () => {
    /** "Belum mulai" = [a, b, d], "Dikerjakan" = [], "Selesai" = [c]. */
    const board = () => {
        const list = columns();
        list[0]!.cards.push(makeCard({ id: "d", title: "Ketiga", position: 2 }));
        return list;
    };
    // Columns of 288 px with a gap of 12 px; cards of 40 px with a gap of 8 px from y 50. The done column is short.
    const rects: Record<string, { left: number; top: number; width: number; height: number }> = {
        [ids.todo]: { left: 0, top: 0, width: 288, height: 300 },
        [ids.doing]: { left: 300, top: 0, width: 288, height: 100 },
        [ids.done]: { left: 600, top: 0, width: 288, height: 130 },
        [ids.a]: { left: 8, top: 50, width: 272, height: 40 },
        [ids.b]: { left: 8, top: 98, width: 272, height: 40 },
        d: { left: 8, top: 146, width: 272, height: 40 },
        [ids.c]: { left: 608, top: 50, width: 272, height: 40 },
    };
    const area = { left: 0, top: 0, width: 1200, height: 312 };
    const place = (cardId: string, x: number, y: number) => {
        const over = pointerOverId(board(), { id: cardId, column: false }, { x, y }, area, (id) => rects[id]);
        return over && dropTarget(board(), cardId, over);
    };

    it("goes before or after one card by the side of its middle", () => {
        expect(place(ids.a, 700, 69)).toEqual({ columnId: ids.done, position: 0 });
        expect(place(ids.a, 700, 71)).toEqual({ columnId: ids.done, position: 1 });
    });

    it("takes the slot of a gap inside a filled column, and the end below the last card", () => {
        expect(place(ids.c, 100, 94)).toEqual({ columnId: ids.todo, position: 1 });
        expect(place(ids.c, 100, 142)).toEqual({ columnId: ids.todo, position: 2 });
        expect(place(ids.c, 100, 250)).toEqual({ columnId: ids.todo, position: 3 });
        expect(place(ids.c, 100, 10)).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("counts only the other cards in the own column", () => {
        expect(place(ids.a, 100, 70)).toEqual({ columnId: ids.todo, position: 0 });
        expect(place(ids.a, 100, 119)).toEqual({ columnId: ids.todo, position: 1 });
        expect(place("d", 100, 60)).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("takes an empty column, the space below a short one, and the near side of a column gap", () => {
        expect(place(ids.a, 400, 60)).toEqual({ columnId: ids.doing, position: 0 });
        expect(place(ids.a, 700, 250)).toEqual({ columnId: ids.done, position: 1 });
        expect(place(ids.a, 295, 60)).toEqual({ columnId: ids.doing, position: 0 });
        expect(place(ids.a, 290, 60)).toEqual({ columnId: ids.todo, position: 0 });
    });

    it("has no target outside the board, also beside the last column", () => {
        for (const [x, y] of [[100, -5], [100, 400], [-5, 60], [1300, 60], [1000, 60]] as const) {
            expect(place(ids.a, x, y)).toBeNull();
            expect(pointerOverId(board(), { id: ids.done, column: true }, { x, y }, area, (id) => rects[id])).toBeNull();
        }
    });

    it("gives the column under a dragged column", () => {
        expect(pointerOverId(board(), { id: ids.todo, column: true }, { x: 650, y: 200 }, area, (id) => rects[id])).toBe(ids.done);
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
        return over && dropTarget(board, cardId, over);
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
        expect(dropTarget(board, ids.a, over)).toEqual({ columnId: ids.done, position: 1 });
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
        expect(toCardMoveRequest({ column_id: ids.done, position: "top" })).toEqual({ column_id: ids.done, position: 0 });
    });

    it("sends the last valid position for Paling bawah, so a card added before the move stays above it (A-F4)", () => {
        expect(toCardMoveRequest({ column_id: ids.done, position: "bottom" })).toEqual({ column_id: ids.done, position: 199 });
    });

    it("keeps the date and id rules of the contract in the forms (A-F5, B-F8)", () => {
        const values = toCardFormValues(makeCard());
        expect(CardFormSchema.safeParse({ ...values, assignee_id: NO_ASSIGNEE }).success).toBe(true);
        expect(CardFormSchema.safeParse({ ...values, assignee_id: ids.b, target_date: "2026-12-31" }).success).toBe(true);
        expect(CardFormSchema.safeParse({ ...values, assignee_id: "bukan-id" }).error?.issues[0]?.message).toBe("Pelaksana kartu tidak valid");
        expect(CardFormSchema.safeParse({ ...values, target_date: "31/12/2026" }).success).toBe(false);
        expect(MoveFormSchema.safeParse({ column_id: "", position: "top" }).success).toBe(false);
        expect(MoveFormSchema.safeParse({ column_id: ids.done, position: "top" }).success).toBe(true);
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

    it("marks a former member who is still in the cached ticket detail (A-F6)", () => {
        const options = assigneeOptions(null, [{ id: "p2", name: "Sari" }], { id: "p2", name: "Sari", is_member: false });
        expect(options).toEqual([{ value: NO_ASSIGNEE, label: "Tanpa pelaksana" }, { value: "p2", label: "Sari (bukan anggota tiket lagi)" }]);
    });
});

describe("text of a dialog after the board turned read only", () => {
    it("names the edit right after BOARD_EDIT_FORBIDDEN and the ticket state otherwise", () => {
        expect(boardLockedText("BOARD_EDIT_FORBIDDEN")).toBe("Anda tidak bisa mengubah papan ini.");
        expect(boardLockedText("BOARD_READ_ONLY")).toBe("Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca.");
        expect(boardLockedText(undefined)).toBe("Tiket tidak aktif lagi. Papan sekarang hanya bisa dibaca.");
    });
});
