// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { usePermissions } from "@/features/auth/use.permissions";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "./session.fixture";

const K = PERMISSIONS.ticketing;

function setup(session: ReturnType<typeof makeSession>) {
  const store = createStore();
  store.set(currentUserAtom, session);
  const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
  return renderHook(() => usePermissions(), { wrapper }).result.current;
}

describe("usePermissions (effectiveKeys, BR8)", () => {
  it("holds only the keys of the session", () => {
    const can = setup(makeSession({ permissions: [K.ticketReadOwn] }));
    expect(can.has(K.ticketReadOwn)).toBe(true);
    expect(can.has(K.ticketReadAll)).toBe(false);
    expect(can.hasAny([K.ticketReadAll, K.ticketReadOwn])).toBe(true);
    expect(can.hasAll([K.ticketReadAll, K.ticketReadOwn])).toBe(false);
  });

  it("gives an is_system session every non-actor key", () => {
    const can = setup(makeSession({ is_system: true, permissions: [] }));
    expect(can.has(K.ticketAssign)).toBe(true);
    expect(can.has(K.integrationManage)).toBe(true);
  });

  it("gives an is_system session no actor key, so no Tiket saya key (AC16)", () => {
    const can = setup(makeSession({ is_system: true, permissions: [] }));
    expect(can.has(K.ticketReadOwn)).toBe(false);
    expect(can.has(K.ticketCreate)).toBe(false);
    expect(can.has(K.ticketWork)).toBe(false);
  });

  it("gives an is_system session an actor key only when it holds the key", () => {
    const can = setup(makeSession({ is_system: true, permissions: [K.ticketCreate] }));
    expect(can.has(K.ticketCreate)).toBe(true);
    expect(can.has(K.ticketReadOwn)).toBe(false);
  });

  it("gives the wildcard string no bypass", () => {
    const can = setup(makeSession({ permissions: ["*"] }));
    expect(can.has(K.integrationRead)).toBe(false);
  });
});
