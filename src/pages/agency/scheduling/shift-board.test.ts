import { describe, expect, it } from "vitest";
import { ShiftStatus, type Shift } from "@/lib/api/shifts";
import type { CiRosterEntry, CiSession } from "@/lib/api/ci-tracker";
import {
  boardStatus,
  clientRef,
  clock24,
  clockSummary,
  formatDuration,
  groupOutings,
  isLeadOutingShift,
  isPerStaffOuting,
  outingClientCount,
  outingStaffSummaryAvatars,
  outingStatus,
  outingSummaryAvatars,
  rosterClientRef,
  scheduledMinutes,
  serviceLabel,
  sortOutingStaffShifts,
} from "./shift-board";

const future = new Date(Date.now() + 2 * 86400000).toLocaleDateString("en-CA");
const past = new Date(Date.now() - 2 * 86400000).toLocaleDateString("en-CA");

function shift(id: string, extra: Partial<Shift> = {}): Shift {
  return { id, date: future, startTime: "09:00 AM", endTime: "03:00 PM", status: ShiftStatus.PENDING, ...extra } as Shift;
}

describe("shift board helpers", () => {
  it("maps shifts to the four board states", () => {
    expect(boardStatus(shift("a"))).toBe("scheduled");
    expect(boardStatus(shift("b", { status: ShiftStatus.ONGOING, clockedInAt: new Date().toISOString() }))).toBe("active");
    expect(boardStatus(shift("c", { status: ShiftStatus.COMPLETED }))).toBe("completed");
    expect(boardStatus(shift("d", { status: ShiftStatus.EXPIRED }))).toBe("missed");
    expect(boardStatus(shift("e", { date: past }))).toBe("missed");
  });

  it("formats times and lengths, including shifts past midnight", () => {
    expect(clock24("09:00 AM")).toBe("09:00");
    expect(clock24("10.30:PM")).toBe("22:30");
    expect(scheduledMinutes({ startTime: "09:00 AM", endTime: "03:00 PM" })).toBe(360);
    expect(scheduledMinutes({ startTime: "10:00 PM", endTime: "06:00 AM" })).toBe(480);
    expect(formatDuration(360)).toBe("6 h");
    expect(formatDuration(183)).toBe("3 h 3 min");
    expect(formatDuration(45)).toBe("45 min");
  });

  it("reports clock times and worked minutes", () => {
    const start = new Date(2026, 10, 24, 8, 2);
    const end = new Date(2026, 10, 24, 11, 5);
    expect(clockSummary({ clockedInAt: start.toISOString(), clockedOutAt: end.toISOString() })).toEqual({ clockIn: "08:02", clockOut: "11:05", workedMinutes: 183 });
    expect(clockSummary({})).toEqual({ clockIn: null, clockOut: null, workedMinutes: null });
  });

  it("names clients by DDD number and services by the client's service name", () => {
    const withDdd = shift("a", { client: { id: "c1", dddId: "55120", services: [{ id: "s", code: "H2014", name: "Day habilitation" }] } as never, serviceCode: "H2014" });
    expect(clientRef(withDdd)).toBe("DDD-55120");
    expect(serviceLabel(withDdd)).toBe("Day habilitation (H2014)");
    expect(clientRef(shift("b", { clientId: "abcdef123" }))).toBe("#ABCDEF");
  });

  it("groups a group outing's shifts into one row and leaves lone shifts alone", () => {
    const items = groupOutings([
      shift("1"),
      shift("2", { ciSessionId: "o1" }),
      shift("3", { ciSessionId: "o1" }),
      shift("4", { ciSessionId: "o2" }),
      shift("5", { ciSessionId: "o1" }),
    ]);
    expect(items.map((i) => (i.kind === "outing" ? `outing:${i.shifts.map((s) => s.id).join("")}` : i.shift.id))).toEqual(["1", "outing:235", "4"]);
  });

  it("keeps a per-staff outing's single lead shift as an outing and counts its clientIds", () => {
    const lead = shift("L", { ciSessionId: "o3", ciRole: "lead", clientIds: ["a", "b", "c"] });
    const items = groupOutings([shift("1"), lead, shift("legacy", { ciSessionId: "o4" })]);
    expect(items.map((i) => (i.kind === "outing" ? `outing:${i.shifts.map((s) => s.id).join("")}` : i.shift.id))).toEqual(["1", "outing:L", "legacy"]);
    expect(outingClientCount([lead, shift("S", { ciSessionId: "o3", ciRole: "support", clientIds: ["a", "b", "c"] })])).toBe(3);
    // Legacy: one shift per client.
    expect(outingClientCount([shift("x", { ciSessionId: "o1" }), shift("y", { ciSessionId: "o1" })])).toBe(2);
  });

  it("rolls an outing's status up from its shifts", () => {
    expect(outingStatus([shift("a"), shift("b", { status: ShiftStatus.EXPIRED })])).toBe("missed");
    expect(outingStatus([shift("a"), shift("b", { status: ShiftStatus.ONGOING })])).toBe("active");
    expect(outingStatus([shift("a", { status: ShiftStatus.COMPLETED }), shift("b", { status: ShiftStatus.COMPLETED })])).toBe("completed");
    expect(outingStatus([shift("a"), shift("b", { status: ShiftStatus.COMPLETED })])).toBe("scheduled");
  });

  it("shows a completed outing or lead shift as completed even with a pending or expired support shift", () => {
    const lead = shift("lead", { status: ShiftStatus.COMPLETED });
    const support = shift("support", { status: ShiftStatus.EXPIRED });
    expect(outingStatus([lead, support], { lead })).toBe("completed");
    expect(outingStatus([shift("a"), shift("b")], { outingCompleted: true })).toBe("completed");
    expect(outingStatus([shift("a"), support], { lead: shift("a") })).toBe("missed");
  });

  it("shows the outing as active while the lead is working, even if the support shift is missed", () => {
    const lead = shift("lead", { status: ShiftStatus.ONGOING });
    const support = shift("support", { status: ShiftStatus.EXPIRED });
    expect(outingStatus([lead, support], { lead })).toBe("active");
  });

  it("identifies per-staff outings from shiftModel, ciRole, or multi-client clientIds", () => {
    expect(isPerStaffOuting([shift("a")], { shiftModel: "perStaff" })).toBe(true);
    expect(isPerStaffOuting([shift("a", { ciRole: "lead" })])).toBe(true);
    expect(isPerStaffOuting([shift("a", { ciRole: "support" })])).toBe(true);
    expect(isPerStaffOuting([shift("a", { clientIds: ["c1", "c2"] })])).toBe(true);
    expect(isPerStaffOuting([shift("a"), shift("b")], { shiftModel: null })).toBe(false);
    expect(isPerStaffOuting([shift("a", { clientIds: ["c1"] })])).toBe(false);
  });

  it("builds outing summary avatars from session roster for per-staff outings and dedupes anchor shifts as fallback", () => {
    const anchorClient = { id: "c1", firstName: "Test", lastName: "ClientOne", profileImage: "https://example.com/c1.png" };
    const perStaffShifts = [
      shift("lead", { ciRole: "lead", clientId: "c1", clientIds: ["c1", "c2", "c3", "c4"], client: anchorClient as never }),
      shift("sup", { ciRole: "support", clientId: "c1", clientIds: ["c1", "c2", "c3", "c4"], client: anchorClient as never }),
    ];
    const roster = [
      { clientId: "c1", clientName: "Test ClientOne", clientRef: "REF-1" },
      { clientId: "c2", clientName: "Test ClientTwo", clientRef: "REF-2" },
      { clientId: "c3", clientName: "", clientRef: "REF-3" },
      { clientId: "c4", clientName: "Test ClientFour", clientRef: "REF-4" },
    ] as CiRosterEntry[];
    const session = { shiftModel: "perStaff", roster } as Pick<CiSession, "shiftModel" | "roster">;

    expect(outingSummaryAvatars(perStaffShifts, session)).toEqual([
      { key: "c1", name: "Test ClientOne", image: "https://example.com/c1.png" },
      { key: "c2", name: "Test ClientTwo", image: undefined },
      { key: "c3", name: "REF-3", image: undefined },
    ]);

    // When roster is unavailable, dedupes duplicate anchor clientId across staff shifts.
    expect(outingSummaryAvatars(perStaffShifts, { shiftModel: "perStaff", roster: [] })).toEqual([
      { key: "c1", name: "Test ClientOne", image: "https://example.com/c1.png" },
    ]);

    // When shifts lack clientId, falls back to first 3 shifts.
    const noClientIds = [
      shift("s1", { ciRole: "lead", client: { firstName: "Alice", lastName: "One" } as never }),
      shift("s2", { ciRole: "support", client: { firstName: "Bob", lastName: "Two" } as never }),
    ];
    expect(outingSummaryAvatars(noClientIds, null)).toEqual([
      { key: "s1", name: "Alice One", image: undefined },
      { key: "s2", name: "Bob Two", image: undefined },
    ]);

    // Legacy outing keeps exact first-3 shifts behavior.
    const legacyShifts = [
      shift("l1", { clientId: "c1", client: { id: "c1", firstName: "Alice", lastName: "One" } as never }),
      shift("l2", { clientId: "c2", client: { id: "c2", firstName: "Bob", lastName: "Two" } as never }),
    ];
    expect(outingSummaryAvatars(legacyShifts, { shiftModel: null, roster: [] })).toEqual([
      { key: "l1", name: "Alice One", image: undefined },
      { key: "l2", name: "Bob Two", image: undefined },
    ]);
  });

  it("sorts per-staff outing shifts with lead first and resolves roster client refs", () => {
    const supB = shift("sb", { ciRole: "support", employeeId: "e3", employee: { id: "e3", fullName: "Zoe Support" } as never });
    const supA = shift("sa", { ciRole: "support", employeeId: "e2", employee: { id: "e2", fullName: "Alex Support" } as never });
    const leadShift = shift("sl", { ciRole: "lead", employeeId: "e1", employee: { id: "e1", fullName: "Morgan Lead" } as never });

    expect(isLeadOutingShift(leadShift, "e1")).toBe(true);
    expect(isLeadOutingShift(supA, "e1")).toBe(false);
    expect(isLeadOutingShift(shift("by-id", { employeeId: "e1" }), "e1")).toBe(true);
    expect(isLeadOutingShift(shift("no-id"), undefined)).toBe(false);
    expect(sortOutingStaffShifts([supB, supA, leadShift], "e1").map((s) => s.id)).toEqual(["sl", "sa", "sb"]);

    const anchorWithDdd = shift("a1", { clientId: "c1", client: { id: "c1", dddId: "9001" } as never });
    const anchorWithoutOfficialId = shift("a2", { clientId: "c2", client: { id: "c2" } as never });
    expect(rosterClientRef({ clientId: "c1", clientRef: "#C1" }, [anchorWithDdd])).toBe("DDD-9001");
    expect(rosterClientRef({ clientId: "c2", clientRef: "REF-C2" }, [anchorWithoutOfficialId])).toBe("REF-C2");
    expect(rosterClientRef({ clientId: "c3", clientRef: "REF-C3" }, [anchorWithDdd])).toBe("REF-C3");
  });

  it("builds outing staff summary avatars lead-first, deduped, and capped at max", () => {
    const supB = shift("sb", {
      ciRole: "support",
      employeeId: "e3",
      employee: { id: "e3", fullName: "Zoe Support", profilePicture: "https://example.com/e3.png" } as never,
    });
    const supA = shift("sa", {
      ciRole: "support",
      employeeId: "e2",
      employee: { id: "e2", fullName: "Alex Support" } as never,
    });
    const leadShift = shift("sl", {
      ciRole: "lead",
      employeeId: "e1",
      employee: { id: "e1", fullName: "Morgan Lead", profilePicture: "https://example.com/e1.png" } as never,
    });

    expect(
      outingStaffSummaryAvatars([supB, supA, leadShift], {
        leadEmployeeId: "e1",
        employeeIds: ["e3", "e1", "e2", "e4"],
        staffNames: { e4: "Extra Staff" },
      }),
    ).toEqual([
      { key: "e1", name: "Morgan Lead", image: "https://example.com/e1.png" },
      { key: "e2", name: "Alex Support", image: undefined },
      { key: "e3", name: "Zoe Support", image: "https://example.com/e3.png" },
    ]);

    // Legacy outing with one shift employee plus additional staff listed on session.employeeIds / staffNames.
    expect(
      outingStaffSummaryAvatars([leadShift], {
        leadEmployeeId: "e1",
        employeeIds: ["e1", "e4", "e5"],
        staffNames: { e4: "Dana Support" },
      }, 3, "Unknown DSP"),
    ).toEqual([
      { key: "e1", name: "Morgan Lead", image: "https://example.com/e1.png" },
      { key: "e4", name: "Dana Support", image: undefined },
      { key: "e5", name: "Unknown DSP", image: undefined },
    ]);
  });
});
