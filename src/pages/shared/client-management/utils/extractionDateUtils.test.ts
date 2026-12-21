import { describe, expect, it } from "vitest";
import { createInitialDocs } from "../types/formData";
import {
  applyDerivedDocDatesToSlot,
  parseIsoOrUsDate,
  toCivilDate,
} from "./extractionDateUtils";

describe("parseIsoOrUsDate", () => {
  it("parses valid ISO YYYY-MM-DD and US MM/DD/YYYY dates as local midnight", () => {
    const iso = parseIsoOrUsDate("2026-10-01");
    expect(iso?.getFullYear()).toBe(2026);
    expect(iso?.getMonth()).toBe(9);
    expect(iso?.getDate()).toBe(1);

    const us = parseIsoOrUsDate("12/01/2026");
    expect(us?.getFullYear()).toBe(2026);
    expect(us?.getMonth()).toBe(11);
    expect(us?.getDate()).toBe(1);

    const leap = parseIsoOrUsDate("2028-02-29");
    expect(leap?.getFullYear()).toBe(2028);
    expect(leap?.getMonth()).toBe(1);
    expect(leap?.getDate()).toBe(29);

    const leapUs = parseIsoOrUsDate("02/29/2028");
    expect(leapUs?.getFullYear()).toBe(2028);
    expect(leapUs?.getMonth()).toBe(1);
    expect(leapUs?.getDate()).toBe(29);
  });

  it("rejects calendar rollovers for ISO and US date inputs", () => {
    expect(parseIsoOrUsDate("2026-02-31")).toBeUndefined();
    expect(parseIsoOrUsDate("2026-02-29")).toBeUndefined();
    expect(parseIsoOrUsDate("2026-13-45")).toBeUndefined();
    expect(parseIsoOrUsDate("2026-04-31")).toBeUndefined();
    expect(parseIsoOrUsDate("2026-00-10")).toBeUndefined();
    expect(parseIsoOrUsDate("2026-02-31T00:00:00Z")).toBeUndefined();

    expect(parseIsoOrUsDate("02/30/2026")).toBeUndefined();
    expect(parseIsoOrUsDate("02/29/2025")).toBeUndefined();
    expect(parseIsoOrUsDate("13/01/2026")).toBeUndefined();
    expect(parseIsoOrUsDate("04/31/2026")).toBeUndefined();
    expect(parseIsoOrUsDate("00/10/2026")).toBeUndefined();
  });

  it("returns undefined for blank or no-data tokens", () => {
    expect(parseIsoOrUsDate("")).toBeUndefined();
    expect(parseIsoOrUsDate("   ")).toBeUndefined();
    expect(parseIsoOrUsDate("N/A")).toBeUndefined();
    expect(parseIsoOrUsDate("Not applicable")).toBeUndefined();
  });
});

describe("toCivilDate", () => {
  it("keeps UTC-midnight dates unchanged and formats local non-UTC-midnight dates from local calendar fields", () => {
    expect(toCivilDate(new Date("2026-06-09T00:00:00.000Z"))).toBe("2026-06-09");
    expect(toCivilDate(new Date(Number.NaN))).toBeUndefined();

    // Simulate a UTC+2 browser's `new Date(2026, 11, 1)` (2026-11-30T22:00:00.000Z in UTC).
    const utcPlus2LocalMidnight = new Date("2026-11-30T22:00:00.000Z");
    utcPlus2LocalMidnight.getFullYear = () => 2026;
    utcPlus2LocalMidnight.getMonth = () => 11;
    utcPlus2LocalMidnight.getDate = () => 1;
    expect(toCivilDate(utcPlus2LocalMidnight)).toBe("2026-12-01");
  });
});

describe("applyDerivedDocDatesToSlot", () => {
  it("preserves existing dates when overwrite is false and avoids inverted ranges", () => {
    const file = new File(["%PDF"], "ISP.pdf", { type: "application/pdf" });
    const docs = createInitialDocs("ddd").map((d) =>
      d.key === "isp"
        ? {
            ...d,
            file,
            fileName: file.name,
            issuedOnDate: new Date(2025, 0, 1),
            expiryDate: new Date(2025, 11, 31),
          }
        : d,
    );

    const preserved = applyDerivedDocDatesToSlot(
      docs,
      "isp",
      [new Date(2026, 9, 1)],
      [new Date(2027, 8, 30)],
      false,
    );
    const ispPreserved = preserved.find((d) => d.key === "isp");
    expect(toCivilDate(ispPreserved?.issuedOnDate)).toBe("2025-01-01");
    expect(toCivilDate(ispPreserved?.expiryDate)).toBe("2025-12-31");

    const freshDocs = createInitialDocs("ddd").map((d) =>
      d.key === "isp" ? { ...d, file, fileName: file.name } : d,
    );
    const inverted = applyDerivedDocDatesToSlot(
      freshDocs,
      "isp",
      [new Date(2027, 0, 1)],
      [new Date(2026, 0, 1)],
      true,
    );
    const ispInverted = inverted.find((d) => d.key === "isp");
    expect(toCivilDate(ispInverted?.issuedOnDate)).toBe("2027-01-01");
    expect(ispInverted?.expiryDate).toBeUndefined();
  });
});
