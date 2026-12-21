import { clientToFormData } from "./clientToFormData";
import type { Client } from "@/lib/api/clients";
import { describe, expect, it } from "vitest";
import { createInitialAddClientFormData } from "../types/formData";
import { formDataToApiPayload } from "./formDataToApiPayload";

describe("formDataToApiPayload HHA", () => {
  it("maps HHA-specific fields and does not require DDD outcomes", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.countyState = "Essex / NJ";
    data.stage1.zipCode = "07001";
    data.stage1.medicareId = "M-123";
    data.stage1.referralInfo = {
      source: "Hospital",
      organization: "General Hospital",
      contactPerson: "Nurse Intake",
      contactNumber: "555-1000",
    };
    data.stage2.hhaAuthorizations = [
      {
        id: "auth-1",
        authorizationNumber: "A123",
        serviceId: "T1019",
        serviceName: "Personal Care Assistant",
        serviceCode: "T1019",
        approvedHours: "20",
        startDate: new Date("2026-06-09T00:00:00.000Z"),
        endDate: new Date("2026-06-30T00:00:00.000Z"),
        payerSource: "UHC",
        unitType: "15-min",
        rate: "6.67",
        serviceType: "Personal Care",
        clientPayType: "15-min",
        staffRate: "12.50",
        payType: "hourly",
        assignedDsps: [{ id: "dsp-1", name: "Jamie Helper" }],
      },
    ];

    const payload = formDataToApiPayload(data, false, true, false);

    expect(payload.type).toBe("hha");
    expect(payload.medicareId).toBe("M-123");
    expect(payload.referralInfo?.source).toBe("Hospital");
    expect(payload.hhaAuthorizations?.[0]?.serviceCode).toBe("T1019");
    expect(payload.hhaAuthorizations?.[0]?.serviceType).toBe("Personal Care");
    expect(payload.hhaAuthorizations?.[0]?.startDate).toBe("2026-06-09");
    expect(payload.hhaAuthorizations?.[0]?.endDate).toBe("2026-06-30");
    expect(payload.hhaAuthorizations?.[0]?.assignedDsps).toEqual([
      { id: "dsp-1", name: "Jamie Helper" },
    ]);
    expect(payload.outcomes).toEqual([]);
    expect(payload.ispMetadata).toBeUndefined();
  });

  it("keeps catalog-service rows with pay fields in progressive saves", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };
    data.stage2.hhaAuthorizations = [
      {
        id: "auth-1",
        serviceId: "T1019",
        serviceCode: "T1019",
        serviceName: "Personal Care Assistant",
        unitType: "15-min",
        rate: "6.67",
        staffRate: "12.50",
        payType: "hourly",
        assignedDsps: [],
      },
    ];

    const payload = formDataToApiPayload(data, false, true, false);

    expect(payload.hhaAuthorizations?.[0]?.serviceId).toBe("T1019");
  });

  it("excludes service rows missing staffRate/payType from progressive saves", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };
    data.stage2.hhaAuthorizations = [
      {
        id: "auth-1",
        serviceId: "T1019",
        serviceCode: "T1019",
        serviceName: "Personal Care Assistant",
        unitType: "15-min",
        rate: "6.67",
        assignedDsps: [],
      },
    ];

    const payload = formDataToApiPayload(data, false, true, false);

    expect(payload.hhaAuthorizations).toBeUndefined();
  });

  it("throws on final submit when a service row lacks staffRate/payType", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };
    data.stage2.hhaAuthorizations = [
      {
        id: "auth-1",
        serviceCode: "T1019",
        serviceName: "Personal Care Assistant",
        unitType: "15-min",
        assignedDsps: [],
      },
    ];

    expect(() => formDataToApiPayload(data, false, false, false)).toThrow(
      /staff rate and pay type.*Personal Care Assistant/i,
    );
  });

  it("never includes telephonyPhone in the payload", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };

    const payload = formDataToApiPayload(data, false, true, false);

    expect("telephonyPhone" in payload).toBe(false);
  });

  it("omits seeded empty HHA insurance and authorization rows", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };

    const payload = formDataToApiPayload(data, false, true, false);

    expect(payload.insuranceInfo).toBeUndefined();
    expect(payload.hhaAuthorizations).toBeUndefined();
  });

  it("serializes local-midnight HHA authorization and admission dates without shifting a day early in UTC+ timezones", () => {
    const data = createInitialAddClientFormData();
    data.type = "hha";
    data.stage1.firstName = "Jane";
    data.stage1.lastName = "Client";
    data.stage1.address = "10 Main St";
    data.stage1.location = { lat: "40.7", lon: "-74.0" };

    // Simulate UTC+2 browser local midnight (2026-12-01 00:00+02:00 === 2026-11-30T22:00:00.000Z).
    const makeUtcPlus2LocalMidnight = (utcIso: string, year: number, monthIndex: number, day: number) => {
      const d = new Date(utcIso);
      d.getFullYear = () => year;
      d.getMonth = () => monthIndex;
      d.getDate = () => day;
      return d;
    };

    data.stage1.admissionDate = makeUtcPlus2LocalMidnight("2026-11-30T22:00:00.000Z", 2026, 11, 1);
    data.stage2.hhaAuthorizations = [
      {
        id: "auth-1",
        serviceId: "T1019",
        serviceCode: "T1019",
        serviceName: "Personal Care Assistant",
        startDate: makeUtcPlus2LocalMidnight("2026-11-30T22:00:00.000Z", 2026, 11, 1),
        endDate: makeUtcPlus2LocalMidnight("2027-05-30T22:00:00.000Z", 2027, 4, 31),
        staffRate: "12.50",
        payType: "hourly",
        assignedDsps: [],
      },
    ];

    const payload = formDataToApiPayload(data, false, true, false);
    expect(payload.admissionDate).toBe("2026-12-01");
    expect(payload.hhaAuthorizations?.[0]?.startDate).toBe("2026-12-01");
    expect(payload.hhaAuthorizations?.[0]?.endDate).toBe("2027-05-31");
  });
});

it("preserves raw document metadata and serializes new calendar dates consistently", () => {
  const original = { key: "form485" as const, url: "https://example.test/485", issuedOnDate: "2026-09-15T15:00:00.000Z" };
  const data = clientToFormData({ id: "one", type: "hha", documents: [original] } as Client);
  data.stage1.firstName = "Jane";
  data.stage1.lastName = "Client";
  data.stage1.address = "10 Main St";
  data.stage1.location = { lat: "40.7", lon: "-74.0" };
  const slot = data.stage3.docs.find(doc => doc.key === "form485")!;
  const unchanged = formDataToApiPayload(data, false, true).documents!.find(doc => doc.key === "form485")!;
  expect(unchanged).toEqual(original);
  expect(unchanged).not.toHaveProperty("signed");
  slot.expiryDate = new Date(2027, 8, 16);
  slot.editedDates = { expiryDate: true };
  expect(formDataToApiPayload(data, false, true).documents!.find(doc => doc.key === "form485")).toEqual({ ...original, expiryDate: "2027-09-16" });
});

it.each(['ddd', 'hha'] as const)('preserves medication answers through %s wizard load and save', type => {
  for (const trainingRequired of [false, true]) {
    const medicationSupportSettings = {underMedication: true, trainingRequired};
    const form = clientToFormData({id: 'client', type, medicationSupportSettings});
    expect(form.medicationSupportSettings).toEqual(medicationSupportSettings);
    expect(formDataToApiPayload(form, false, true).medicationSupportSettings).toEqual(medicationSupportSettings);
  }
  expect(formDataToApiPayload(createInitialAddClientFormData(), false, true)).not.toHaveProperty('medicationSupportSettings');
});

it('round-trips the acuity requirement and stores concrete types without a separate Both value', () => {
  const acuityRequirements = {enabled: true, types: ['medication', 'behavioral'] as const};
  const data = clientToFormData({id: 'client', acuityRequirements: {...acuityRequirements, types: [...acuityRequirements.types]}});
  expect(formDataToApiPayload(data, false, true).acuityRequirements).toEqual(acuityRequirements);
});

it.each([null, "required", "exempt", "intermittent"] as const)("round-trips per-service EVV mode %s for DDD and HHA services", evvMode => {
  const expected = evvMode ?? undefined; // null/absent from the API = "Default"
  const form = clientToFormData({
    id: "evv", firstName: "A", lastName: "B", address: "Addr", location: { lat: "1", lon: "2" },
    outcomes: [{ id: "o", statement: "Goal", services: [{ id: "s", name: "Service", code: "X", evvMode }] }],
    hhaAuthorizations: [{ id: "a", serviceId: "T1019", serviceCode: "T1019", staffRate: "12.50", payType: "hourly", evvMode }],
  } as unknown as Client);
  expect(form.stage2.outcomes[0].services[0].evvMode).toBe(expected);
  expect(form.stage2.hhaAuthorizations?.[0]?.evvMode).toBe(expected);

  form.type = "ddd";
  const ddd = formDataToApiPayload(form, false, false, false).outcomes?.[0].services?.[0];
  form.type = "hha";
  const hha = formDataToApiPayload(form, false, true, false).hhaAuthorizations?.[0];
  for (const svc of [ddd, hha]) {
    expect(svc?.evvMode).toBe(expected);
    // Default is omitted from the JSON body, not sent as null/"default".
    expect("evvMode" in JSON.parse(JSON.stringify(svc))).toBe(Boolean(expected));
  }
});
