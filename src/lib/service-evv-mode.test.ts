import { describe, expect, it } from "vitest";
import { serviceManualTimesheetOnly } from "./service-evv-mode";

describe("serviceManualTimesheetOnly", () => {
  it("follows the row's own EVV mode first", () => {
    expect(serviceManualTimesheetOnly({ evvMode: "intermittent" })).toBe(true);
    expect(serviceManualTimesheetOnly({ evvMode: "exempt" })).toBe(true);
    expect(serviceManualTimesheetOnly({ evvMode: "required", evvStatus: "EVV Exempt" })).toBe(false);
  });

  it("reads the SDR wording when the row has no mode", () => {
    expect(serviceManualTimesheetOnly({ evvStatus: "EVV Exempt" })).toBe(true);
    expect(serviceManualTimesheetOnly({ evvDescription: "Intermittent service" })).toBe(true);
    expect(serviceManualTimesheetOnly({ evvStatus: "EVV required" })).toBe(false);
  });

  it("leaves services with nothing on the row schedulable", () => {
    expect(serviceManualTimesheetOnly({})).toBe(false);
    expect(serviceManualTimesheetOnly(null)).toBe(false);
  });
});
