import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ auth: { currentUser: null } }));

import { outingDates } from "./CiOutingForm";

describe("outingDates", () => {
  it("is just the start date without an end date", () => {
    expect(outingDates("2026-12-07", "")).toEqual(["2026-12-07"]);
    expect(outingDates("", "2026-12-09")).toEqual([]);
  });

  it("lists every day from the start to the end", () => {
    expect(outingDates("2026-12-07", "2026-12-09")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
  });

  it("can skip Saturdays and Sundays", () => {
    expect(outingDates("2026-12-11", "2026-12-14", true)).toEqual(["2026-12-11", "2026-12-14"]);
  });
});
