import { describe, expect, test } from "bun:test";
import { isValidPermissionKey } from "./permissions.ts";
import { permissionPrerequisites } from "./permission-dependencies.ts";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "./permission-presets.ts";

// README BR6: the three ERP Jabatan presets equal FRM-IT-03 §IV. The Penyetuju column is void (Rev.01 §1).
type Actor = "requester" | "itStaff" | "itAdmin";
type Row = { action: string; keys: Record<Actor, readonly string[]> };

const MATRIX: readonly Row[] = [
  { action: "Membuat tiket", keys: { requester: ["ticketing:ticket:create"], itStaff: [], itAdmin: [] } },
  {
    action: "Melihat tiket",
    keys: {
      requester: ["ticketing:ticket:read-own"],
      itStaff: ["ticketing:ticket:read-assigned"],
      itAdmin: ["ticketing:ticket:read-all"],
    },
  },
  { action: "Membatalkan sebelum dikerjakan", keys: { requester: ["ticketing:ticket:cancel-own"], itStaff: [], itAdmin: [] } },
  { action: "Menetapkan prioritas, target, dan staf", keys: { requester: [], itStaff: [], itAdmin: ["ticketing:ticket:assign"] } },
  { action: "Mengubah jenis dan kategori", keys: { requester: [], itStaff: [], itAdmin: ["ticketing:ticket:reclassify"] } },
  { action: "Menolak tiket baru", keys: { requester: [], itStaff: [], itAdmin: ["ticketing:ticket:reject"] } },
  { action: "Mulai proses, minta info, tandai selesai", keys: { requester: [], itStaff: ["ticketing:ticket:work"], itAdmin: [] } },
  {
    action: "Membalas tiket",
    keys: {
      requester: ["ticketing:ticket:reply-own"],
      itStaff: ["ticketing:ticket:reply-assigned"],
      itAdmin: ["ticketing:ticket:reply-all"],
    },
  },
  { action: "Membuka kembali tiket selesai", keys: { requester: ["ticketing:ticket:reopen-own"], itStaff: [], itAdmin: [] } },
  {
    action: "Menutup tiket",
    keys: { requester: [], itStaff: ["ticketing:ticket:close-assigned"], itAdmin: ["ticketing:ticket:close-all"] },
  },
  {
    action: "Melihat kalender kerja IT",
    keys: { requester: ["ticketing:calendar:read"], itStaff: ["ticketing:calendar:read"], itAdmin: ["ticketing:calendar:read"] },
  },
  {
    action: "Melihat dasbor dan mengubah pengaturan",
    keys: {
      requester: [],
      itStaff: [],
      itAdmin: [
        "ticketing:dashboard:read",
        "ticketing:category:manage",
        "ticketing:holiday:manage",
        "ticketing:target-default:manage",
        "ticketing:department:manage",
      ],
    },
  },
];

// Keys that are not a cell of §IV: the supporting reads and the own-ticket edit (Rev.01 BR28).
const SUPPORT: Record<Actor, readonly string[]> = {
  requester: ["ticketing:ticket:update-own", "ticketing:notification:read", "ticketing:category:read"],
  itStaff: ["ticketing:notification:read", "ticketing:category:read"],
  itAdmin: [
    "ticketing:notification:read",
    "ticketing:category:read",
    "ticketing:holiday:read",
    "ticketing:target-default:read",
    "ticketing:department:read",
    "ticketing:person:read",
  ],
};

const PRESETS: Record<Actor, readonly string[]> = {
  requester: PRESET_REQUESTER,
  itStaff: PRESET_IT_STAFF,
  itAdmin: PRESET_IT_ADMIN,
};
const ACTORS: Actor[] = ["requester", "itStaff", "itAdmin"];

describe("ERP Jabatan presets (BR6, AC7, AC8)", () => {
  test("each action of §IV maps to the keys of the actors that have it, and to no other actor", () => {
    for (const row of MATRIX) {
      const universe = new Set(ACTORS.flatMap((actor) => row.keys[actor]));
      for (const actor of ACTORS) {
        const held = PRESETS[actor].filter((key) => universe.has(key));
        expect([...held].sort(), `${row.action} / ${actor}`).toEqual([...row.keys[actor]].sort());
      }
    }
  });

  test("a preset holds exactly the matrix keys and the supporting keys of its actor", () => {
    for (const actor of ACTORS) {
      const expected = new Set([...MATRIX.flatMap((row) => row.keys[actor]), ...SUPPORT[actor]]);
      expect([...PRESETS[actor]].sort()).toEqual([...expected].sort());
    }
  });

  test("every preset key is in the registry (AC8)", () => {
    for (const actor of ACTORS) {
      for (const key of PRESETS[actor]) expect(isValidPermissionKey(key), key).toBe(true);
    }
  });

  test("a preset lists no key twice and holds the prerequisites of each key", () => {
    for (const actor of ACTORS) {
      const keys = PRESETS[actor];
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) {
        for (const needed of permissionPrerequisites(key)) expect(keys, `${actor}: ${key} needs ${needed}`).toContain(needed);
      }
    }
  });

  test("the foundation keys stay outside the presets", () => {
    for (const actor of ACTORS) {
      for (const key of PRESETS[actor]) {
        expect(key.startsWith("ticketing:activity-log:") || key.startsWith("ticketing:integration:")).toBe(false);
      }
    }
  });

  test("the Admin IT preset has no ticket:work and the Requester preset has no IT key", () => {
    expect(PRESET_IT_ADMIN).not.toContain("ticketing:ticket:work");
    expect(PRESET_REQUESTER.some((key) => key.endsWith("-assigned") || key.endsWith("-all"))).toBe(false);
  });
});
