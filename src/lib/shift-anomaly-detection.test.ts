import { describe, expect, it } from "vitest";
import { ShiftStatus, type Shift } from "@/lib/api/shifts";
import { detectShiftAnomalyCodes, shiftToAnomalyRecord } from "./shift-anomaly-detection";

const pastShift = (extra: Partial<Shift> = {}): Shift =>
  ({
    id: "shift-1",
    agencyId: "agency-1",
    employeeId: "employee-1",
    date: "2024-01-10",
    startTime: "10:00 AM",
    endTime: "02:00 PM",
    status: ShiftStatus.AVAILABLE,
    ...extra,
  }) as Shift;

describe("detectShiftAnomalyCodes", () => {
  it("flags an ordinary past EVV shift without clock-in as missed", () => {
    expect(detectShiftAnomalyCodes(pastShift())).toEqual(["missed"]);
    expect(detectShiftAnomalyCodes(pastShift({ evvMode: "exempt" }))).toEqual(["missed"]);
    expect(shiftToAnomalyRecord(pastShift())?.anomalyCodes).toEqual(["missed"]);
  });

  it("does not flag group outing, manual-timesheet, attendance, or EVV-exempt service shifts as missed", () => {
    expect(detectShiftAnomalyCodes(pastShift({ ciSessionId: "outing-1" }))).toEqual([]);
    expect(detectShiftAnomalyCodes(pastShift({ manualTimesheetOnly: true }))).toEqual([]);
    expect(detectShiftAnomalyCodes(pastShift({ clockMethod: "attendance" }))).toEqual([]);
    expect(
      detectShiftAnomalyCodes(
        pastShift({
          serviceCode: "T2021",
          client: {
            id: "c1",
            services: [{ id: "svc-1", name: "Day Hab", code: "T2021", evvMode: "exempt" }],
          },
        }),
      ),
    ).toEqual([]);
    expect(shiftToAnomalyRecord(pastShift({ ciSessionId: "outing-1" }))).toBeNull();
  });

  it("keeps invalid_time, unassigned, incomplete_clock, and late_clock_in checks intact", () => {
    expect(
      detectShiftAnomalyCodes(
        pastShift({
          ciSessionId: "outing-1",
          employeeId: undefined,
          startTime: "02:00:PM",
          endTime: "10:00:AM",
        }),
      ),
    ).toEqual(["invalid_time", "unassigned"]);

    expect(
      detectShiftAnomalyCodes(
        pastShift({
          clockedInAt: "2024-01-10T15:20:00Z",
          estimatedEndTime: "2024-01-10T19:20:00Z",
        }),
      ),
    ).toEqual(["incomplete_clock", "late_clock_in"]);
  });
});
