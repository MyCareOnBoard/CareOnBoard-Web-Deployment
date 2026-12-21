import { describe, it, expect } from "vitest";
import { createInitialAddClientFormData } from "../types/formData";
import { mergeExtractionDraft } from "./mergeExtractionDraft";
import type { ClientExtractionResponse } from "../types/clientExtraction";
import type { Service } from "@/lib/api/services";

const HHA_CATALOG: Service[] = [
  {
    id: "T1019",
    program: "hha",
    type: "Personal Care",
    name: "Personal Care Assistant (Individual Services)",
    code: "T1019",
    unitType: "15-min",
    defaultRate: "6.67",
    modifier: null,
  },
  {
    id: "T1002 EP",
    program: "hha",
    type: "Private Duty Nursing",
    name: "Private Duty Nursing RN - EPSDT ages 0-20",
    code: "T1002 EP",
    unitType: "15-min",
    defaultRate: "15.50",
    modifier: "EP",
  },
];

function makeExtraction(partial: Partial<ClientExtractionResponse>): ClientExtractionResponse {
  return {
    detectedDocumentType: "unknown",
    draft: {},
    fieldConfidences: [],
    warnings: [],
    unmappedText: [],
    ...partial,
  };
}

describe("mergeExtractionDraft", () => {
  it("fails closed when overwrite imports a changed primary address over an attested address", () => {
    const initial = createInitialAddClientFormData();
    Object.assign(initial.stage1, { address: "42 Service Lane", location: { lat: "40.7", lon: "-74" }, line1: "42 Service Lane", city: "Newark", state: "NJ", postalCode: "07102", country: "US", payrollServiceLocations: [{ source: "primaryAddress" as const, attestedActualServiceLocation: true as const, effectiveFrom: "2026-08-14" }] });
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { address: "99 New Street" } } }), { overwrite: true });
    expect(formData._pendingImportedPrimaryGeocode).toBe(true);
    expect(formData.stage1.payrollServiceLocations).toEqual([]);
    expect(formData.stage1.line1).toBeUndefined();
  });

  it("keeps an absent payroll service-location choice absent when an import changes the primary address", () => {
    const initial = createInitialAddClientFormData();
    Object.assign(initial.stage1, { address: "42 Service Lane", location: { lat: "40.7", lon: "-74" }, line1: "42 Service Lane", city: "Newark", state: "NJ", postalCode: "07102", country: "US", payrollServiceLocations: undefined });

    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { address: "99 New Street" } } }), { overwrite: true });

    expect(formData.stage1.payrollServiceLocations).toBeUndefined();
  });

  it("mirrors an imported HHA unit into line2 and clears an attestation", () => {
    const initial = createInitialAddClientFormData();
    initial.type = "hha";
    Object.assign(initial.stage1, { line1: "42 Service Lane", line2: "Unit 3", city: "Newark", state: "NJ", postalCode: "07102", country: "US", homeInfo: { ...initial.stage1.homeInfo, apartmentNumber: "Unit 3" }, payrollServiceLocations: [{ source: "primaryAddress" as const, attestedActualServiceLocation: true as const, effectiveFrom: "2026-08-14" }] });
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { homeInfo: { apartmentNumber: "Unit 4" } } } }), { overwrite: true });
    expect(formData.stage1.line2).toBe("Unit 4");
    expect(formData.stage1.payrollServiceLocations).toEqual([]);
  });

  it("fails closed for a non-overwrite import that fills blank legacy address and unit fields", () => {
    const initial = createInitialAddClientFormData();
    initial.type = "hha";
    Object.assign(initial.stage1, { line1: "42 Service Lane", line2: "Unit 3", city: "Newark", state: "NJ", postalCode: "07102", country: "US", payrollServiceLocations: [{ source: "primaryAddress" as const, attestedActualServiceLocation: true as const, effectiveFrom: "2026-08-14" }] });
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { address: "99 New Street", homeInfo: { apartmentNumber: "Unit 4" } } } }));
    expect(formData._pendingImportedPrimaryGeocode).toBe(true);
    expect(formData.stage1.line2).toBe("Unit 4");
    expect(formData.stage1.homeInfo?.apartmentNumber).toBe("Unit 4");
    expect(formData.stage1.payrollServiceLocations).toEqual([]);
  });

  it("invalidates an attestation when an import keeps the address but changes its zip", () => {
    const initial = createInitialAddClientFormData();
    Object.assign(initial.stage1, { address: "42 Service Lane", zipCode: "07102", location: { lat: "40", lon: "-74" }, line1: "42 Service Lane", city: "Newark", state: "NJ", postalCode: "07102", country: "US", payrollServiceLocations: [{ source: "primaryAddress" as const, attestedActualServiceLocation: true as const, effectiveFrom: "2026-08-14" }] });
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { address: "42 Service Lane", zipCode: "07103" } } }), { overwrite: true });
    expect(formData._pendingImportedPrimaryGeocode).toBe(true);
    expect(formData.stage1.payrollServiceLocations).toEqual([]);
    expect(formData.stage1.line1).toBeUndefined();
  });

  it("clears an old HHA unit when a changed imported address supplies no unit", () => {
    const initial = createInitialAddClientFormData();
    initial.type = "hha";
    Object.assign(initial.stage1, { address: "42 Service Lane", line2: "Unit 3", homeInfo: { ...initial.stage1.homeInfo, apartmentNumber: "Unit 3" }, payrollServiceLocations: [{ source: "primaryAddress" as const, attestedActualServiceLocation: true as const, effectiveFrom: "2026-08-14" }] });
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage1: { address: "99 New Street" } } }), { overwrite: true });
    expect(formData.stage1.line2).toBeUndefined();
    expect(formData.stage1.homeInfo?.apartmentNumber).toBeUndefined();
    expect(formData.stage1.payrollServiceLocations).toEqual([]);
  });
  it("merges stage1 and attaches isp file", () => {
    const initial = createInitialAddClientFormData();
    const file = new File(["x"], "isp.pdf", { type: "application/pdf" });
    const extraction = makeExtraction({
      detectedDocumentType: "isp",
      draft: {
        stage1: { firstName: "Jane", lastName: "Doe", address: "1 Main St" },
      },
    });
    const { formData, localWarnings } = mergeExtractionDraft(initial, extraction, {
      importFile: file,
    });
    expect(formData.stage1.firstName).toBe("Jane");
    expect(formData.stage1.lastName).toBe("Doe");
    expect(formData.stage3.docs.find((d) => d.key === "isp")?.file).toBe(file);
    expect(formData._pendingImportedPrimaryGeocode).toBe(true);
    expect(
      localWarnings.some((w) => w.includes("Identity") && w.includes("matching suggestion")),
    ).toBe(false);
  });

  it("does not overwrite when overwrite is false", () => {
    const initial = createInitialAddClientFormData();
    initial.stage1.firstName = "Existing";
    const extraction = makeExtraction({
      draft: { stage1: { firstName: "New" } },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: false });
    expect(formData.stage1.firstName).toBe("Existing");
  });

  it("overwrites when overwrite is true", () => {
    const initial = createInitialAddClientFormData();
    initial.stage1.firstName = "Existing";
    const extraction = makeExtraction({
      draft: { stage1: { firstName: "New" } },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage1.firstName).toBe("New");
  });

  it("passes through non-binary gender without a mapping warning", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: { stage1: { gender: "non-binary" } },
    });
    const { formData, localWarnings } = mergeExtractionDraft(initial, extraction);
    expect(formData.stage1.gender).toBe("non-binary");
    expect(localWarnings.some((w) => w.toLowerCase().includes("gender"))).toBe(false);
  });

  it("normalizes capitalized marital status to the Stage 1 option value", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: { stage1: { maritalStatus: "Widowed" } },
    });
    const { formData, localWarnings } = mergeExtractionDraft(initial, extraction);
    expect(formData.stage1.maritalStatus).toBe("widowed");
    expect(localWarnings.some((w) => w.toLowerCase().includes("marital"))).toBe(false);
  });

  it("maps marital-status synonyms to canonical values", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: { stage1: { maritalStatus: "Never Married" } },
    });
    const { formData } = mergeExtractionDraft(initial, extraction);
    expect(formData.stage1.maritalStatus).toBe("single");
  });

  it("warns and leaves marital status unset when the value is unrecognized", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: { stage1: { maritalStatus: "Domestic Partner" } },
    });
    const { formData, localWarnings } = mergeExtractionDraft(initial, extraction);
    // Left unset (empty) so the picker stays blank rather than storing an unmatchable value.
    expect(formData.stage1.maritalStatus || "").toBe("");
    expect(localWarnings.some((w) => w.toLowerCase().includes("marital status"))).toBe(true);
  });

  it("treats extracted N/A and Not applicable as empty strings", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage1: { middleName: "N/A", firstName: "Jane" },
        stage2: { guardianName: "n / a" },
        stage3: { medicalConditions: ["Asthma", "N/A", "Not applicable"] },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage1.middleName).toBe("");
    expect(formData.stage1.firstName).toBe("Jane");
    expect(formData.stage2.guardianName).toBe("");
    expect(formData.stage3.medicalConditions).toEqual(["Asthma"]);
  });

  it("merges duplicate services by code into one row (nested outcomes)", () => {
    const initial = createInitialAddClientFormData();
    initial.stage2.outcomes = [
      {
        id: "o-existing",
        statement: "Authorization",
        services: [
          {
            id: "svc-existing",
            name: "Day Hab",
            code: "DH001",
            hours: "",
            totalHours: "",
            staffRate: "",
            payType: undefined,
            clientRate: "",
            clientPayType: undefined,
            ispEffectiveDate: undefined,
            startAuthDate: undefined,
            endAuthDate: undefined,
            pcptDate: undefined,
            sdrStartDate: undefined,
            sdrEndDate: undefined,
          },
        ],
      },
    ];
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Authorization",
              services: [{ name: "Day Hab", code: "DH001", hours: "12", rate: "45" }],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: false });
    expect(formData.stage2.outcomes.length).toBe(1);
    expect(formData.stage2.outcomes[0].services.length).toBe(1);
    expect(formData.stage2.outcomes[0].services[0].hours).toBe("12");
    expect(formData.stage2.outcomes[0].services[0].clientRate).toBe("45");
    expect(formData.stage2.outcomes[0].services[0].staffRate).toBe("");
  });

  it("prefers clientRate when both rate and clientRate are extracted", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Authorization",
              services: [
                {
                  name: "Day Hab",
                  code: "DH001",
                  rate: "30",
                  clientRate: "45",
                },
              ],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: false });
    expect(formData.stage2.outcomes[0].services[0].clientRate).toBe("45");
    expect(formData.stage2.outcomes[0].services[0].staffRate).toBe("");
  });

  it("seeds sdrDetails.frequency from ISP top-level frequency on import", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Authorization",
              services: [{ name: "Day Hab", code: "DH001", frequency: "Weekly" }],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: false });
    expect(formData.stage2.outcomes[0].services[0].frequency).toBe("Weekly");
    expect(formData.stage2.outcomes[0].services[0].sdrDetails?.frequency).toBe("Weekly");
  });

  it("maps ISP authorization scalars including totalHours and totalCost", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Authorization",
              services: [
                {
                  name: "Day Hab",
                  code: "DH001",
                  totalHours: "120",
                  totalUnits: "480",
                  totalCost: "$1,200.50",
                  unitType: "15 min",
                  clientRate: "$45.00",
                },
              ],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const svc = formData.stage2.outcomes[0].services[0];
    expect(svc.totalHours).toBe("120");
    expect(svc.totalUnits).toBe("480");
    expect(svc.totalCost).toBe("1200.50");
    expect(svc.clientRate).toBe("45.00");
    expect(svc.clientPayType).toBe("15-min");
    expect(svc.unitType).toBe("15 min");
  });

  it("maps unitType to clientPayType, not staff payType", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Goals",
              services: [
                {
                  name: "Hab",
                  code: "H1",
                  unitType: "15 min",
                  payType: "hourly",
                },
              ],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const s = formData.stage2.outcomes.flatMap((o) => o.services).find((x) => x.code === "H1");
    expect(s?.clientPayType).toBe("15-min");
    expect(s?.payType).toBeUndefined();
  });

  it("does not put unitType on staff payType when staff payType empty", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            { statement: "", services: [{ name: "X", code: "C1", unitType: "daily", payType: "" }] },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const s = formData.stage2.outcomes.flatMap((o) => o.services).find((x) => x.code === "C1");
    expect(s?.clientPayType).toBe("daily");
    expect(s?.payType).toBeUndefined();
  });

  it("normalizes Service(s) unit label to hourly client pay type", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            { statement: "", services: [{ name: "Respite", code: "R1", unitType: "Service(s)" }] },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const s = formData.stage2.outcomes.flatMap((o) => o.services).find((x) => x.code === "R1");
    expect(s?.clientPayType).toBe("hourly");
  });

  it("defaults transportation-like service to mile when unit unknown", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "",
              services: [{ name: "Non-emergency medical transport", code: "T1", unitType: "" }],
            },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const s = formData.stage2.outcomes.flatMap((o) => o.services).find((x) => x.code === "T1");
    expect(s?.clientPayType).toBe("mile");
  });

  it("maps guardian relationship synonyms and legacy parent", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: { guardianRelationship: "mom" },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage2.guardianRelationship).toBe("mother");

    const extraction2 = makeExtraction({
      draft: { stage2: { guardianRelationship: "parent" } },
    });
    const { formData: fd2 } = mergeExtractionDraft(initial, extraction2, { overwrite: true });
    expect(fd2.stage2.guardianRelationship).toBe("relative");
  });

  it("merges NJISP-style stage1 metadata and insurance rows (Alex-style fixture)", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage1: {
          planId: "PLAN-ISP-2025",
          planType: "DDD NJISP",
          program: "Community Care Waiver",
          waiverEnrollmentDate: "2019-03-15",
          dddStatus: "Active",
          medicaidType: "MCO",
          insuranceDetails: [
            { type: "MCO", name: "Horizon NJ Health", idGroup: "H123", caseManager: "Alex Case", contact: "201-555-0100" },
            { type: "ASO", name: "State ASO", idGroup: "ASO-9", caseManager: "", contact: "" },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage1.planId).toBe("PLAN-ISP-2025");
    expect(formData.stage1.program).toBe("Community Care Waiver");
    expect(formData.stage1.waiverEnrollmentDate).toBeInstanceOf(Date);
    expect(formData.stage1.insuranceDetails).toHaveLength(2);
    expect(formData.stage1.insuranceDetails?.[0].name).toBe("Horizon NJ Health");
  });

  it("merges guardians[], careTeam[], and clinical ADL rows", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          guardians: [
            { name: "Pat Smith", relationship: "mother", primaryPhone: "555-0001", priority: "1" },
            { name: "Chris Jones", relationship: "father", primaryPhone: "555-0002", priority: "2" },
          ],
          careTeam: [
            { role: "Primary Care Physician", name: "Dr. Lee", agency: "Valley Clinic", phone: "555-1111" },
          ],
        },
        stage3: {
          diagnosis: "F84.0\nR56.9",
          selfCareNeeds: [
            { domain: "Bathing", levelOfSupport: "Full physical assist", notes: "Tub transfer" },
          ],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage2.guardians).toHaveLength(2);
    expect(formData.stage2.guardians?.[0].relationship).toBe("mother");
    expect(formData.stage2.careTeam?.[0].role).toBe("Primary Care Physician");
    expect(formData.stage3.diagnosis).toBe("F84.0\nR56.9");
    expect(formData.stage3.selfCareNeeds).toHaveLength(1);
    expect(formData.stage3.selfCareNeeds?.[0].domain).toBe("Bathing");
  });

  it("merges legacy per-service outcomes into outcome-owned rows; medications, emergency backup, and ranked emergencyContacts", () => {
    const initial = createInitialAddClientFormData();
    const extraction = makeExtraction({
      draft: {
        stage2: {
          services: [
            {
              name: "Community Inclusion",
              code: "CI01",
              hours: "10",
              clientRate: "45",
              outcomes: ["Increase community participation"],
            },
          ],
        },
        stage6: {
          medications: [
            { name: "Med A", dosage: "5mg", frequency: "daily", selfAdminister: "no", notes: "with food" },
          ],
          emergencyBackupPlan: {
            pers: "yes",
            providerManagedSetting: "no",
            advanceDirective: "yes",
            proxyDecisionMaker: "yes",
            narrative: "Call 911 first; backup DSP list in binder.",
          },
          emergencyContacts: [
            { name: "Pat Smith", relationship: "guardian", primaryPhone: "555-0001", priority: "2" },
            { name: "On-call Agency", relationship: "other", primaryPhone: "555-9999", priority: "1" },
          ],
          employmentStatus: "Not employed",
          votingPlan: "Will request mail-in ballot",
        },
        stage7: {
          teamMembers: [{ name: "Jamie Helper", relationship: "DSP", contact: "555-4444" }],
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    const og = formData.stage2.outcomes.find((o) =>
      o.services.some((s) => s.code === "CI01"),
    );
    expect(og?.statement).toBe("Increase community participation");
    expect(formData.stage6.medications?.[0].selfAdminister).toBe(false);
    expect(formData.stage6.emergencyBackupPlan?.pers).toBe("yes");
    expect(formData.stage6.emergencyContacts?.[0].name).toBe("On-call Agency");
    expect(formData.stage6.emergencyContacts?.[1].name).toBe("Pat Smith");
    expect(formData.stage6.emergencyName).toBe("On-call Agency");
    expect(formData.stage6.employmentStatus).toBe("Not employed");
    expect(formData.stage7.teamMembers?.[0].name).toBe("Jamie Helper");
  });

  it("normalizes uppercase HHA yes/no fields from extraction", () => {
    const initial = createInitialAddClientFormData();
    initial.type = "hha";
    const extraction = makeExtraction({
      draft: {
        type: "hha",
        stage2: {
          insuranceInfo: [
            {
              type: "primary",
              company: "UHC",
              authorizationRequired: "Yes",
            },
          ],
        },
        stage3: {
          fallRisk: "YES",
        },
      },
    });
    const { formData } = mergeExtractionDraft(initial, extraction, { overwrite: true });
    expect(formData.stage2.insuranceInfo?.[0].authorizationRequired).toBe("yes");
    expect(formData.stage3.fallRisk).toBe("yes");
  });

  describe("HHA authorization catalog matching", () => {
    it("matches by serviceId, applies catalog identity, and keeps document auth-specifics", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              {
                serviceId: "T1019",
                serviceName: "PCA (as printed)",
                serviceCode: "T1019",
                approvedHours: "20",
                rate: "10.00",
                unitType: "hourly",
                payerSource: "Medicaid",
                startDate: "2026-01-01",
              },
            ],
          },
        },
      });
      const { formData, localWarnings } = mergeExtractionDraft(initial, extraction, {
        hhaServices: HHA_CATALOG,
      });
      const rows = formData.stage2.hhaAuthorizations ?? [];
      expect(rows).toHaveLength(1);
      const auth = rows[0];
      // Catalog is canonical for identity.
      expect(auth.serviceId).toBe("T1019");
      expect(auth.serviceName).toBe("Personal Care Assistant (Individual Services)");
      expect(auth.unitType).toBe("15-min");
      expect(auth.clientPayType).toBe("15-min");
      // Document wins for auth-specifics; doc rate kept over catalog defaultRate.
      expect(auth.rate).toBe("10.00");
      expect(auth.approvedHours).toBe("20");
      expect(auth.payerSource).toBe("Medicaid");
      expect(localWarnings.some((w) => w.includes("Dropped"))).toBe(false);
    });

    it("falls back to an exact HCPCS code match when serviceId is empty and fills a blank rate from the catalog", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              {
                serviceId: "",
                serviceName: "PDN",
                serviceCode: "t1002 ep",
                approvedHours: "40",
                rate: "",
              },
            ],
          },
        },
      });
      const { formData } = mergeExtractionDraft(initial, extraction, {
        hhaServices: HHA_CATALOG,
      });
      const rows = formData.stage2.hhaAuthorizations ?? [];
      expect(rows).toHaveLength(1);
      expect(rows[0].serviceId).toBe("T1002 EP");
      expect(rows[0].rate).toBe("15.50");
      expect(rows[0].approvedHours).toBe("40");
    });

    it("warns when an id match canonicalizes the row to a different code", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              { serviceId: "T1019", serviceName: "PCA", serviceCode: "T1018-misprint" },
            ],
          },
        },
      });
      const { formData, localWarnings } = mergeExtractionDraft(initial, extraction, {
        hhaServices: HHA_CATALOG,
      });
      const rows = formData.stage2.hhaAuthorizations ?? [];
      expect(rows).toHaveLength(1);
      expect(rows[0].serviceCode).toBe("T1019"); // canonicalized from catalog
      expect(localWarnings.some((w) => w.includes("different code"))).toBe(true);
    });

    it("falls back to an exact service-name match when serviceId and code are absent", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              // Inferred row: name only, no serviceId, no serviceCode.
              { serviceName: "Personal Care Assistant (Individual Services)", approvedHours: "20 hours/week" },
            ],
          },
        },
      });
      const { formData } = mergeExtractionDraft(initial, extraction, {
        hhaServices: HHA_CATALOG,
      });
      const rows = formData.stage2.hhaAuthorizations ?? [];
      expect(rows).toHaveLength(1);
      expect(rows[0].serviceId).toBe("T1019");
      expect(rows[0].serviceCode).toBe("T1019"); // canonicalized from catalog
      expect(rows[0].approvedHours).toBe("20 hours/week"); // doc value preserved
    });

    it("drops authorizations that match no catalog service and warns", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              { serviceId: "", serviceCode: "Z9999", serviceName: "Unknown" },
            ],
          },
        },
      });
      const { formData, localWarnings } = mergeExtractionDraft(initial, extraction, {
        hhaServices: HHA_CATALOG,
      });
      expect(formData.stage2.hhaAuthorizations ?? []).toHaveLength(0);
      expect(localWarnings.some((w) => w.startsWith("Dropped 1 authorization"))).toBe(true);
    });

    it("keeps rows as-is when no catalog is provided (pass-through guard)", () => {
      const initial = createInitialAddClientFormData();
      const extraction = makeExtraction({
        draft: {
          stage2: {
            hhaAuthorizations: [
              { serviceId: "", serviceCode: "Z9999", serviceName: "Unknown", rate: "5" },
            ],
          },
        },
      });
      const { formData, localWarnings } = mergeExtractionDraft(initial, extraction);
      const rows = formData.stage2.hhaAuthorizations ?? [];
      expect(rows).toHaveLength(1);
      expect(rows[0].serviceCode).toBe("Z9999");
      expect(localWarnings.some((w) => w.includes("Dropped"))).toBe(false);
      expect(
        localWarnings.some((w) => w.includes("Review imported HHA authorizations")),
      ).toBe(true);
    });
  });
});

describe("mergeExtractionDraft ISP procedure flags", () => {
  it("turns on the Acuity requirement and keeps chosen types", () => {
    const initial = { ...createInitialAddClientFormData(), acuityRequirements: { enabled: false, types: ["behavioral" as const] } };
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage3: { acuityRequired: true } } }));
    expect(formData.acuityRequirements).toEqual({ enabled: true, types: ["behavioral"] });
  });

  it("never turns the Acuity requirement off", () => {
    const initial = { ...createInitialAddClientFormData(), acuityRequirements: { enabled: true, types: [] } };
    const { formData } = mergeExtractionDraft(initial, makeExtraction({ draft: { stage3: { acuityRequired: false } } }));
    expect(formData.acuityRequirements?.enabled).toBe(true);
  });

  it("maps an extracted tier like 'Tier E' to the tier letter", () => {
    const { formData } = mergeExtractionDraft(createInitialAddClientFormData(), makeExtraction({ draft: { stage1: { tier: "Tier E" } } }));
    expect(formData.stage1.tier).toBe("E");
  });

  it("ignores tiers that are not A to E, and tiers on HHA clients", () => {
    const bad = mergeExtractionDraft(createInitialAddClientFormData(), makeExtraction({ draft: { stage1: { tier: "Tier 3" } } }));
    expect(bad.formData.stage1.tier).toBeUndefined();
    const hha = mergeExtractionDraft(createInitialAddClientFormData(), makeExtraction({ draft: { type: "hha", stage1: { tier: "E" } } }));
    expect(hha.formData.stage1.tier).toBeUndefined();
  });
});

describe("mergeExtractionDraft Stage 3 document dates", () => {
  it("populates ISP issuedOnDate and expiryDate from service auth dates when ISP file is attached, and skips when unattached", () => {
    const file = new File(["%PDF"], "ISP.pdf", { type: "application/pdf" });
    const ext = makeExtraction({
      detectedDocumentType: "isp",
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Goal",
              services: [
                { code: "H2021HI", name: "CBS", startAuthDate: "10/01/2026", endAuthDate: "09/30/2027" },
                { code: "T2021", name: "Day Hab", startAuthDate: "11/01/2026", endAuthDate: "10/31/2027" },
              ],
            },
          ],
        },
      },
    });

    const withFile = mergeExtractionDraft(createInitialAddClientFormData(), ext, { overwrite: true, importFile: file }).formData;
    const ispDoc = withFile.stage3.docs.find((d) => d.key === "isp");
    expect(ispDoc?.issuedOnDate?.getFullYear()).toBe(2026);
    expect(ispDoc?.issuedOnDate?.getMonth()).toBe(9);
    expect(ispDoc?.issuedOnDate?.getDate()).toBe(1);
    expect(ispDoc?.expiryDate?.getFullYear()).toBe(2027);
    expect(ispDoc?.expiryDate?.getMonth()).toBe(9);
    expect(ispDoc?.expiryDate?.getDate()).toBe(31);

    const withoutFile = mergeExtractionDraft(createInitialAddClientFormData(), ext, { overwrite: true }).formData;
    const unattachedIsp = withoutFile.stage3.docs.find((d) => d.key === "isp");
    expect(unattachedIsp?.issuedOnDate).toBeUndefined();
    expect(unattachedIsp?.expiryDate).toBeUndefined();
  });

  it("populates HHA POC issuedOnDate and expiryDate from hhaAuthorizations even when catalog drops unmatched rows", () => {
    const base = createInitialAddClientFormData();
    base.type = "hha";
    const pocFile = new File(["%PDF"], "POC.pdf", { type: "application/pdf" });
    base.stage3.docs = base.stage3.docs.map((d) =>
      d.key === "poc" ? { ...d, file: pocFile, fileName: pocFile.name } : d,
    );
    const ext = makeExtraction({
      detectedDocumentType: "poc",
      draft: {
        type: "hha",
        stage2: {
          hhaAuthorizations: [
            { serviceCode: "T1019", serviceName: "Personal Care", startDate: "12/01/2026", endDate: "05/31/2027" },
          ],
        },
      },
    });

    const merged = mergeExtractionDraft(base, ext, {
      overwrite: true,
      hhaServices: [{ id: "svc-other", code: "S5102", name: "Other", type: "hha", program: "hha" }],
    }).formData;
    const pocDoc = merged.stage3.docs.find((d) => d.key === "poc");
    expect(pocDoc?.issuedOnDate?.getFullYear()).toBe(2026);
    expect(pocDoc?.issuedOnDate?.getMonth()).toBe(11);
    expect(pocDoc?.issuedOnDate?.getDate()).toBe(1);
    expect(pocDoc?.expiryDate?.getFullYear()).toBe(2027);
    expect(pocDoc?.expiryDate?.getMonth()).toBe(4);
    expect(pocDoc?.expiryDate?.getDate()).toBe(31);
  });

  it.each(["pcpt", "bsp", "medicalDocs", "consents"] as const)(
    "does not overwrite or populate ISP document dates when importing %s",
    (docType) => {
      const ispFile = new File(["%PDF"], "ISP.pdf", { type: "application/pdf" });
      const otherFile = new File(["%PDF"], `${docType}.pdf`, { type: "application/pdf" });
      const base = createInitialAddClientFormData();
      base.stage3.docs = base.stage3.docs.map((d) =>
        d.key === "isp"
          ? {
              ...d,
              file: ispFile,
              fileName: ispFile.name,
              issuedOnDate: new Date(2025, 0, 1),
              expiryDate: new Date(2025, 11, 31),
            }
          : d,
      );
      const ext = makeExtraction({
        detectedDocumentType: docType,
        draft: {
          stage2: {
            outcomes: [
              {
                statement: "Community",
                services: [
                  { code: "H2021", name: "CBS", startAuthDate: "2026-10-01", endAuthDate: "2027-09-30" },
                ],
              },
            ],
          },
        },
      });

      const merged = mergeExtractionDraft(base, ext, { overwrite: true, importFile: otherFile }).formData;
      const ispDoc = merged.stage3.docs.find((d) => d.key === "isp");
      expect(ispDoc?.issuedOnDate?.getFullYear()).toBe(2025);
      expect(ispDoc?.expiryDate?.getFullYear()).toBe(2025);
    },
  );

  it("targets the sdr slot (not isp) when detectedDocumentType is sdr", () => {
    const ispFile = new File(["%PDF"], "ISP.pdf", { type: "application/pdf" });
    const sdrFile = new File(["%PDF"], "SDR.pdf", { type: "application/pdf" });
    const base = createInitialAddClientFormData();
    base.stage3.docs = base.stage3.docs.map((d) =>
      d.key === "isp" ? { ...d, file: ispFile, fileName: ispFile.name } : d,
    );
    const ext = makeExtraction({
      detectedDocumentType: "sdr",
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Community",
              services: [
                { code: "H2021", name: "CBS", sdrStartDate: "2026-10-01", sdrEndDate: "2027-09-30" },
              ],
            },
          ],
        },
      },
    });

    const merged = mergeExtractionDraft(base, ext, { overwrite: true, importFile: sdrFile }).formData;
    const ispDoc = merged.stage3.docs.find((d) => d.key === "isp");
    const sdrDoc = merged.stage3.docs.find((d) => d.key === "sdr");
    expect(ispDoc?.issuedOnDate).toBeUndefined();
    expect(ispDoc?.expiryDate).toBeUndefined();
    expect(sdrDoc?.issuedOnDate?.getFullYear()).toBe(2026);
    expect(sdrDoc?.issuedOnDate?.getMonth()).toBe(9);
    expect(sdrDoc?.expiryDate?.getFullYear()).toBe(2027);
    expect(sdrDoc?.expiryDate?.getMonth()).toBe(8);
  });

  it("preserves existing Stage 3 doc dates when overwrite is false", () => {
    const ispFile = new File(["%PDF"], "ISP.pdf", { type: "application/pdf" });
    const base = createInitialAddClientFormData();
    base.stage3.docs = base.stage3.docs.map((d) =>
      d.key === "isp"
        ? {
            ...d,
            file: ispFile,
            fileName: ispFile.name,
            issuedOnDate: new Date(2025, 0, 15),
            expiryDate: new Date(2025, 11, 15),
          }
        : d,
    );
    const ext = makeExtraction({
      detectedDocumentType: "isp",
      draft: {
        stage2: {
          outcomes: [
            {
              statement: "Community",
              services: [
                { code: "H2021", name: "CBS", startAuthDate: "2026-10-01", endAuthDate: "2027-09-30" },
              ],
            },
          ],
        },
      },
    });

    const merged = mergeExtractionDraft(base, ext, { overwrite: false, importFile: ispFile }).formData;
    const ispDoc = merged.stage3.docs.find((d) => d.key === "isp");
    expect(ispDoc?.issuedOnDate?.getFullYear()).toBe(2025);
    expect(ispDoc?.issuedOnDate?.getMonth()).toBe(0);
    expect(ispDoc?.issuedOnDate?.getDate()).toBe(15);
    expect(ispDoc?.expiryDate?.getFullYear()).toBe(2025);
    expect(ispDoc?.expiryDate?.getMonth()).toBe(11);
    expect(ispDoc?.expiryDate?.getDate()).toBe(15);
  });
});
