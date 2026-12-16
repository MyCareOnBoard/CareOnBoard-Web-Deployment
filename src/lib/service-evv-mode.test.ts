import { describe, expect, it } from "vitest";
import { isNonEvvShift, serviceEvvDesignation } from "./service-evv-mode";

describe("serviceEvvDesignation", () => {
  it("follows the row's own EVV mode first", () => {
    expect(serviceEvvDesignation({ evvMode: "intermittent" })).toBe("intermittent");
    expect(serviceEvvDesignation({ evvMode: "exempt" })).toBe("exempt");
    expect(serviceEvvDesignation({ evvMode: "required", evvStatus: "EVV Exempt" })).toBeNull();
  });

  it("reads the SDR wording when the row has no mode", () => {
    expect(serviceEvvDesignation({ evvStatus: "EVV Exempt" })).toBe("exempt");
    expect(serviceEvvDesignation({ evvStatus: "No", evvDescription: "EVV exempt, live-in caregiver" })).toBe("exempt");
    expect(serviceEvvDesignation({ evvDescription: "Intermittent service" })).toBe("intermittent");
    expect(serviceEvvDesignation({ evvStatus: "EVV required" })).toBeNull();
  });

  it("leaves services with nothing on the row as EVV clock-in services", () => {
    expect(serviceEvvDesignation({})).toBeNull();
    expect(serviceEvvDesignation(null)).toBeNull();
  });
});

describe("isNonEvvShift", () => {
  it("returns false for nullish or ordinary EVV shifts", () => {
    expect(isNonEvvShift(null)).toBe(false);
    expect(isNonEvvShift(undefined)).toBe(false);
    expect(isNonEvvShift({})).toBe(false);
    expect(isNonEvvShift({ serviceCode: "H2015", client: { services: [{ id: "svc-1", code: "H2015" }] } })).toBe(false);
  });

  it("returns true for outing, manual-timesheet, and attendance shifts", () => {
    expect(isNonEvvShift({ ciSessionId: "outing-1" })).toBe(true);
    expect(isNonEvvShift({ manualTimesheetOnly: true })).toBe(true);
    expect(isNonEvvShift({ clockMethod: "attendance" })).toBe(true);
  });

  it("does not treat shift evvMode=exempt alone as non-EVV", () => {
    expect(isNonEvvShift({ evvMode: "exempt" } as Parameters<typeof isNonEvvShift>[0])).toBe(false);
    expect(isNonEvvShift({ evvMode: "exempt", manualTimesheetOnly: false } as Parameters<typeof isNonEvvShift>[0])).toBe(false);
  });

  it("matches client service by serviceAuthorizationId first, then by serviceCode", () => {
    const client = {
      services: [
        { id: "auth-req", code: "H2015", evvMode: "required" as const },
        { id: "auth-ex", code: "H2015", evvMode: "exempt" as const },
        { id: "auth-sdr", code: "T2021", evvStatus: "EVV Exempt" },
        { id: "auth-int", code: "S5130", evvDescription: "Intermittent" },
      ],
    };
    expect(isNonEvvShift({ serviceCode: "H2015", serviceAuthorizationId: "auth-req", client })).toBe(false);
    expect(isNonEvvShift({ serviceCode: "H2015", serviceAuthorizationId: "auth-ex", client })).toBe(true);
    expect(isNonEvvShift({ serviceCode: "t2021", client })).toBe(true);
    expect(isNonEvvShift({ serviceCode: "S5130", client })).toBe(true);
    expect(isNonEvvShift({ serviceCode: "UNKNOWN", client })).toBe(false);
  });
});
