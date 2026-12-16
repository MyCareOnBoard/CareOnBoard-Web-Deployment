import { describe, it, expect } from "vitest";
import { ShiftStatus, type Shift } from "@/lib/api/shifts";
import { formatCountdown, getExpiryState } from "./shift-expiry";

describe("formatCountdown", () => {
  it("returns Expired for non-positive", () => {
    expect(formatCountdown(0)).toBe("Expired");
    expect(formatCountdown(-1000)).toBe("Expired");
  });

  it("formats under one minute as seconds", () => {
    expect(formatCountdown(500)).toBe("Expiring in 1s");
    expect(formatCountdown(59_000)).toMatch(/^Expiring in \d+s$/);
  });

  it("formats minutes and seconds with padding", () => {
    expect(formatCountdown(60_000)).toBe("Expiring in 1m 00s");
    expect(formatCountdown(125_000)).toBe("Expiring in 2m 05s");
  });

  it("handles one hour plus", () => {
    expect(formatCountdown(3_661_000)).toBe("Expiring in 61m 01s");
  });
});

describe("getExpiryState", () => {
  const baseShift = (extra: Partial<Shift> = {}): Shift =>
    ({
      id: "s1",
      date: "2026-11-24",
      startTime: "10:00 AM",
      endTime: "02:00 PM",
      status: ShiftStatus.AVAILABLE,
      ...extra,
    }) as Shift;

  // 10:00 AM EST on 2026-11-24 is 15:00 UTC.
  const atUtc = (time: string) => new Date(`2026-11-24T${time}Z`);

  it("overnight shift same evening is not expired from pastEnd alone", () => {
    const shift = {
      id: "s1",
      date: "2026-04-23",
      startTime: "10:00 PM",
      endTime: "2:00 AM",
      status: "available",
      actionStatus: "clock_in",
    } as Shift;
    const now = new Date(2026, 3, 23, 23, 0, 0);
    const st = getExpiryState(shift, now);
    expect(st).not.toBeNull();
    expect(st!.isExpired).toBe(false);
  });

  it("tracks expiring window and client-side expiry for ordinary EVV shifts", () => {
    const expiring = getExpiryState(baseShift(), atUtc("15:20:00"));
    expect(expiring?.isExpiringWindow).toBe(true);
    expect(expiring?.isExpired).toBe(false);

    const expired = getExpiryState(baseShift(), atUtc("16:05:00"));
    expect(expired?.isExpired).toBe(true);
    expect(expired?.isExpiringWindow).toBe(false);

    // evvMode === "exempt" alone does not bypass EVV expiry
    const defaultExempt = getExpiryState(baseShift({ evvMode: "exempt" }), atUtc("16:05:00"));
    expect(defaultExempt?.isExpired).toBe(true);
  });

  it("returns null for group outing, manual-timesheet, attendance, and EVV-exempt service shifts", () => {
    const nonEvvShifts = [
      baseShift({ ciSessionId: "outing-1" }),
      baseShift({ manualTimesheetOnly: true }),
      baseShift({ clockMethod: "attendance" }),
      baseShift({
        serviceCode: "T2021",
        client: { id: "c1", services: [{ id: "svc-1", name: "Day Hab", code: "T2021", evvMode: "exempt" }] },
      }),
    ];

    for (const shift of nonEvvShifts) {
      expect(getExpiryState(shift, atUtc("15:20:00"))).toBeNull();
      expect(getExpiryState(shift, atUtc("20:00:00"))).toBeNull();
    }
  });

  it("still respects explicit status === ShiftStatus.EXPIRED even on non-EVV shifts", () => {
    const ordinaryExpired = getExpiryState(baseShift({ status: ShiftStatus.EXPIRED }), atUtc("14:00:00"));
    expect(ordinaryExpired).toMatchObject({ isExpired: true, isExpiringWindow: false });

    const outingExpired = getExpiryState(
      baseShift({ ciSessionId: "outing-1", status: ShiftStatus.EXPIRED }),
      atUtc("14:00:00"),
    );
    expect(outingExpired).toMatchObject({ isExpired: true, isExpiringWindow: false });
  });
});
