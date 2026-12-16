import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Public assets are static files: no module exports their names, so the test reads them (ADR 0011 item 3, plan AC8).
const publicDir = join(__dirname, "../../../public");

describe("public assets", () => {
    it("names the installed web app Ticketing", () => {
        const manifest: unknown = JSON.parse(readFileSync(join(publicDir, "manifest.json"), "utf8"));

        expect(manifest).toMatchObject({ name: "Ticketing", short_name: "Ticketing" });
    });

    it("opens the print channel with the Ticketing prefix of the print-report protocol", () => {
        const host = readFileSync(join(publicDir, "print-host.html"), "utf8");

        expect(host).toContain('new BroadcastChannel("ticketing-print:" + jobId)');
    });

    it("tells the user to return to the Ticketing tab when the print job expires", () => {
        const host = readFileSync(join(publicDir, "print-host.html"), "utf8");

        expect(host).toContain("Tab Ticketing tidak merespons. Tutup tab ini, kembali ke Ticketing, lalu klik tombol cetak lagi.");
        expect(host).not.toContain("ERP");
    });
});
