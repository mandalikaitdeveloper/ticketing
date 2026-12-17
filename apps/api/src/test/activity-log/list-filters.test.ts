import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { listActivityLogs } from "../../modules/application/activity-log/activity-log.service.js";

const EMAIL = "svc-actlog-filters@test.local";
const OTHER = "svc-actlog-filters-other@test.local";

beforeAll(async () => {
  await prisma.loggingActivity.deleteMany({ where: { email: { in: [EMAIL, OTHER] } } });
  await prisma.loggingActivity.createMany({
    data: [
      { email: EMAIL, activity: "UPDATE", description: "Ubah Departemen: IT", created_at: new Date("2026-03-01T00:00:00.000Z") },
      { email: EMAIL, activity: "UPDATE", description: "Ubah Kategori: Jaringan", created_at: new Date("2026-03-10T00:00:00.000Z") },
      { email: OTHER, activity: "UPDATE", description: "Ubah Departemen: HR", created_at: new Date("2026-03-10T00:00:00.000Z") },
    ],
  });
});
afterAll(async () => {
  await prisma.loggingActivity.deleteMany({ where: { email: { in: [EMAIL, OTHER] } } });
});

describe("listActivityLogs filters (list screen: search, email, date range)", () => {
  test("search matches the description, case-insensitive", async () => {
    const result = await listActivityLogs({ email: EMAIL, search: "KATEGORI" });
    expect(result.items.map((item) => item.description)).toEqual(["Ubah Kategori: Jaringan"]);
    expect(result.total).toBe(1);
  });

  test("email matches part of the address, case-insensitive", async () => {
    const result = await listActivityLogs({ email: "FILTERS-OTHER@" });
    expect(result.items.map((item) => item.email)).toEqual([OTHER]);
  });

  test("date_from is an inclusive lower bound", async () => {
    const result = await listActivityLogs({ email: EMAIL, date_from: new Date("2026-03-10T00:00:00.000Z") });
    expect(result.items.map((item) => item.description)).toEqual(["Ubah Kategori: Jaringan"]);
  });

  test("a search with no match returns an empty page and total 0", async () => {
    const result = await listActivityLogs({ email: EMAIL, search: "tidak-ada-kata-ini" });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });
});
