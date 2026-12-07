import { describe, expect, it } from "vitest";
import { serviceEvvDesignation } from "./service-evv-mode";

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
