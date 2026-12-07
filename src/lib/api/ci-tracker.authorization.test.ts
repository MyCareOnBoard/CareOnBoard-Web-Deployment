import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios", () => ({ default: {} }));

import { authorizationAllows } from "./ci-tracker";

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
