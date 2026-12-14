import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios", () => ({ default: {} }));

import { authorizationAllows, authorizationAllowsAnyClient } from "./ci-tracker";

describe("authorizationAllows", () => {
  const staff = { id: "emp-1", uid: "user-1" };

  it("allows anyone when no day is restricted", () => {
    expect(authorizationAllows({ assignedDspLists: [] }, staff)).toBe(true);
    expect(authorizationAllows(undefined, staff)).toBe(true);
  });

  it("allows nobody when an authorization names no DSP", () => {
    expect(authorizationAllows({ assignedDspLists: [[]] }, staff)).toBe(false);
  });

  it("matches the employee or user id, and needs every restricted day", () => {
    expect(authorizationAllows({ assignedDspLists: [["user-1"], ["emp-1"]] }, staff)).toBe(true);
    expect(authorizationAllows({ assignedDspLists: [["emp-1"], ["emp-2"]] }, staff)).toBe(false);
  });
});

describe("authorizationAllowsAnyClient", () => {
  const staff1 = { id: "emp-1", uid: "user-1" };
  const staff2 = { id: "emp-2", uid: "user-2" };
  const staff3 = { id: "emp-3", uid: "user-3" };

  it("offers staff assigned to at least one selected client for this service", () => {
    const selected = [
      { assignedDspLists: [["emp-1"]] },
      { assignedDspLists: [["user-2"]] },
      { assignedDspLists: [[]] },
    ];
    expect(authorizationAllowsAnyClient(selected, staff1)).toBe(true);
    expect(authorizationAllowsAnyClient(selected, staff2)).toBe(true);
    expect(authorizationAllowsAnyClient(selected, staff3)).toBe(false);
  });

  it("rejects everyone when no client is selected or no client assigns any DSP", () => {
    expect(authorizationAllowsAnyClient([], staff1)).toBe(false);
    expect(authorizationAllowsAnyClient([{ assignedDspLists: [] }], staff1)).toBe(false);
    expect(authorizationAllowsAnyClient([{ assignedDspLists: [[]] }, { assignedDspLists: [[]] }], staff1)).toBe(false);
  });

  it("checks every day in a multi-day outing across the selected clients", () => {
    const rotating = [
      { assignedDspLists: [["emp-1"], ["emp-2"]] },
      { assignedDspLists: [["emp-2"], ["emp-1"]] },
    ];
    expect(authorizationAllowsAnyClient(rotating, staff1)).toBe(true);
    expect(authorizationAllowsAnyClient(rotating, staff2)).toBe(true);
    expect(authorizationAllowsAnyClient(rotating, staff3)).toBe(false);

    const expiring = [
      { assignedDspLists: [["emp-1"], []] },
      { assignedDspLists: [["emp-2"], ["emp-2"]] },
    ];
    expect(authorizationAllowsAnyClient(expiring, staff1)).toBe(false);
    expect(authorizationAllowsAnyClient(expiring, staff2)).toBe(true);
  });
});
