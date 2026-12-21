import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientExtractionResponse } from "../types/clientExtraction";
import { groupFolderFiles } from "./folderImport";
import { cleanNotes, createClientFromFolder, FolderCreateError, nameFromFolder } from "./folderAutoCreate";

const api = vi.hoisted(() => ({
  createClientWithReview: vi.fn(),
  updateClient: vi.fn(),
  uploadClientDocument: vi.fn(),
  extractClientIspViaApi: vi.fn(),
  extractSdrDocumentViaApi: vi.fn(),
  extractClientHhaPocClinicalViaApi: vi.fn(),
  extractScClientOnboardingViaApi: vi.fn(),
  fetchFirstPlaceDetailsForQuery: vi.fn(),
  handleDocumentUploads: vi.fn(),
}));
vi.mock("@/lib/api/clients", () => ({ createClientWithReview: api.createClientWithReview, updateClient: api.updateClient, uploadClientDocument: api.uploadClientDocument }));
vi.mock("@/lib/api/gemini", () => ({ extractClientIspViaApi: api.extractClientIspViaApi, extractSdrDocumentViaApi: api.extractSdrDocumentViaApi, extractClientHhaPocClinicalViaApi: api.extractClientHhaPocClinicalViaApi, EXTRACT_DOCUMENT_TIMEOUT_MS: 1 }));
vi.mock("@/lib/api/sc-client-extraction", () => ({ extractScClientOnboardingViaApi: api.extractScClientOnboardingViaApi }));
vi.mock("@/hooks/useGooglePlacesAutocomplete", () => ({ fetchFirstPlaceDetailsForQuery: api.fetchFirstPlaceDetailsForQuery }));
vi.mock("./documentUploadHandler", () => ({ handleDocumentUploads: api.handleDocumentUploads }));

function fileAt(path: string) {
  const file = new File(["%PDF"], path.split("/").pop()!, { type: "application/pdf" });
  Object.defineProperty(file, "webkitRelativePath", { value: path });
  return file;
}

const extraction = (draft: ClientExtractionResponse["draft"], warnings: string[] = []): ClientExtractionResponse => ({
  detectedDocumentType: "isp", draft, fieldConfidences: [], warnings: warnings.map(message => ({ message })),
});

const place = { formattedAddress: "12 Maple Ave, Trenton, NJ 08608, USA", street: "12 Maple Ave", line1: "12 Maple Ave", line2: null, city: "Trenton", county: "Mercer County", state: "New Jersey", stateLong: "New Jersey", stateCode: "NJ", zipCode: "08608", country: "United States", countryCode: "US", lat: 40.2, lng: -74.7 };

beforeEach(() => {
  vi.clearAllMocks();
  api.createClientWithReview.mockResolvedValue({ success: true, data: { id: "new-1" } });
  api.handleDocumentUploads.mockResolvedValue([{ key: "isp", url: "https://x" }]);
  api.updateClient.mockResolvedValue({});
  api.fetchFirstPlaceDetailsForQuery.mockResolvedValue(place);
});

describe("createClientFromFolder (DDD)", () => {
  it("creates a pending client from the ISP with tier, Acuity, address and a review marker", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Jane Doe/ISP.pdf")], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Jane", lastName: "Doe", dob: "2001-04-05", medicaidId: "123", dddId: "D1", tier: "Tier C", address: "12 Maple Ave" },
      stage3: { acuityRequired: true },
    } as ClientExtractionResponse["draft"], ["Tier C set from the ISP procedure."]));
    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result).toMatchObject({ clientId: "new-1", name: "Jane Doe" });
    const payload = api.createClientWithReview.mock.calls[0][0];
    expect(payload).toMatchObject({ firstName: "Jane", lastName: "Doe", tier: "C", type: "ddd", acuityRequirements: { enabled: true, types: [] } });
    expect(payload.status).toBeUndefined();
    expect(payload.importReview).toMatchObject({ source: "folder_upload", folderName: "Intake" });
    expect(payload.importReview.notes).toEqual(expect.arrayContaining([
      "Tier C set from the ISP procedure.",
      expect.stringMatching(/^Acuity was found in the ISP/),
    ]));
    expect(payload.importReview.notes.join(" ")).not.toMatch(/address could not be matched/);
    expect(api.handleDocumentUploads).toHaveBeenCalledWith("new-1", expect.anything());
    expect(api.updateClient).toHaveBeenCalledWith("new-1", { documents: [{ key: "isp", url: "https://x" }] });
  });

  it("uses the folder name when the documents have no name, and flags missing details", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Doe, Jane/scan.pdf")], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({}));
    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(api.createClientWithReview.mock.calls[0][0]).toMatchObject({ firstName: "Jane", lastName: "Doe" });
    expect(result.notes[0]).toMatch(/folder name "Doe, Jane" was used/);
    expect(result.notes).toEqual(expect.arrayContaining(["Date of birth was not found in the documents.", "No DDD tier was found."]));
  });

  it("does not create a client when the document cannot be read", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Jane Doe/ISP.pdf")], "ddd");
    api.extractClientIspViaApi.mockRejectedValue(new Error("boom"));
    await expect(createClientFromFolder(client, "ddd", { folderName: "Intake" })).rejects.toBeInstanceOf(FolderCreateError);
    expect(api.createClientWithReview).not.toHaveBeenCalled();
  });

  it("keeps the client when document upload fails, and says so", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Jane Doe/ISP.pdf")], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({ stage1: { firstName: "Jane", lastName: "Doe" } } as ClientExtractionResponse["draft"]));
    api.handleDocumentUploads.mockRejectedValue(new Error("upload"));
    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result.clientId).toBe("new-1");
    expect(result.documentError).toMatch(/did not upload/);
  });

  it("reads both ISP and SDR in a DDD folder, merges PA numbers, and populates Stage 3 ISP/SDR dates", async () => {
    const [client] = groupFolderFiles([
      fileAt("Intake/Marcus Whitfield/ISP - Marcus Whitfield.pdf"),
      fileAt("Intake/Marcus Whitfield/SDR - Marcus Whitfield.pdf"),
    ], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Marcus", lastName: "Whitfield", dob: "1996-05-12", medicaidId: "M123", dddId: "D4318", tier: "Tier C", address: "12 Maple Ave" },
      stage2: {
        outcomes: [{
          statement: "Community participation",
          services: [{
            code: "H2021HI",
            name: "Community Based Supports",
            startAuthDate: "10/01/2026",
            endAuthDate: "09/30/2027",
          }],
        }],
      },
    } as unknown as ClientExtractionResponse["draft"]));
    api.extractSdrDocumentViaApi.mockResolvedValue({
      detectedDocumentType: "sdr",
      draft: {
        stage2: {
          outcomes: [{
            statement: "Community participation",
            services: [{
              code: "H2021 HI",
              name: "Community Based Supports",
              sdrStartDate: "10/01/2026",
              sdrEndDate: "09/30/2027",
              priorAuthorization: {
                paNumber: "PA43180126",
                startDate: "10/01/2026",
                endDate: "09/30/2027",
                approvedUnitsTillDate: "2,080",
              },
            }],
          }],
        },
      },
      fieldConfidences: [],
      warnings: [],
    });

    await createClientFromFolder(client, "ddd", { folderName: "Intake" });

    expect(api.extractClientIspViaApi).toHaveBeenCalledTimes(1);
    expect(api.extractSdrDocumentViaApi).toHaveBeenCalledTimes(1);
    const sdrCallOpts = api.extractSdrDocumentViaApi.mock.calls[0][1];
    expect(sdrCallOpts.availableServicesJson).toContain("H2021HI");
    expect(sdrCallOpts.expectedClientIdentityJson).toContain("D4318");

    const uploadForm = api.handleDocumentUploads.mock.calls[0][1];
    const svc = uploadForm.stage2.outcomes[0].services[0];
    expect(svc.sdrPriorAuthorization?.paNumber).toBe("PA43180126");
    expect(svc.sdrPriorAuthorization?.approvedUnitsTillDate).toBe("2,080");
    const ispDoc = uploadForm.stage3.docs.find((d: { key: string }) => d.key === "isp");
    const sdrDoc = uploadForm.stage3.docs.find((d: { key: string }) => d.key === "sdr");
    expect(ispDoc?.issuedOnDate).toBeInstanceOf(Date);
    expect(ispDoc?.expiryDate).toBeInstanceOf(Date);
    expect(sdrDoc?.issuedOnDate).toBeInstanceOf(Date);
    expect(sdrDoc?.expiryDate).toBeInstanceOf(Date);
  });

  it("still creates the client from ISP when SDR extraction fails, keeping SDR attached with a review note", async () => {
    const [client] = groupFolderFiles([
      fileAt("Intake/Jane Doe/ISP.pdf"),
      fileAt("Intake/Jane Doe/SDR.pdf"),
    ], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Jane", lastName: "Doe" },
    } as ClientExtractionResponse["draft"]));
    api.extractSdrDocumentViaApi.mockRejectedValue(new Error("sdr timeout"));

    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result.clientId).toBe("new-1");
    expect(result.notes.join(" ")).toMatch(/Could not read SDR\.pdf/i);
    const uploadForm = api.handleDocumentUploads.mock.calls[0][1];
    expect(uploadForm.stage3.docs.find((d: { key: string }) => d.key === "sdr")?.file?.name).toBe("SDR.pdf");
  });

  it("bootstraps a DDD client from SDR-only folder without calling ISP extraction", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Alyssa Delgado/SDR.pdf")], "ddd");
    api.extractSdrDocumentViaApi.mockResolvedValue({
      detectedDocumentType: "sdr",
      draft: {
        stage2: {
          outcomes: [{
            statement: "Daily living",
            services: [{ code: "H2021 HI", name: "Community Based Supports", sdrStartDate: "12/01/2026", sdrEndDate: "11/30/2027" }],
          }],
        },
      },
      fieldConfidences: [],
      warnings: [],
    });

    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result.clientId).toBe("new-1");
    expect(api.extractClientIspViaApi).not.toHaveBeenCalled();
    expect(api.extractSdrDocumentViaApi).toHaveBeenCalledTimes(1);
    const uploadForm = api.handleDocumentUploads.mock.calls[0][1];
    expect(uploadForm.stage3.docs.find((d: { key: string }) => d.key === "sdr")?.issuedOnDate).toBeInstanceOf(Date);
  });

  it("detaches a mismatched SDR from Stage 3 so it is never uploaded, and adds a review note", async () => {
    const [client] = groupFolderFiles([
      fileAt("Intake/Marcus Whitfield/ISP - Marcus Whitfield.pdf"),
      fileAt("Intake/Marcus Whitfield/SDR - Wrong Person.pdf"),
    ], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Marcus", lastName: "Whitfield", dob: "1996-05-12", medicaidId: "M123", dddId: "D4318", tier: "Tier C", address: "12 Maple Ave" },
    } as ClientExtractionResponse["draft"]));
    api.extractSdrDocumentViaApi.mockResolvedValue({
      detectedDocumentType: "sdr",
      draft: {
        stage2: {
          outcomes: [{
            statement: "Community",
            services: [{ code: "H2021 HI", name: "Community Based Supports", sdrStartDate: "10/01/2026", sdrEndDate: "09/30/2027" }],
          }],
        },
      },
      fieldConfidences: [],
      warnings: [{ code: "SDR_CLIENT_IDENTITY_MISMATCH", message: "This SDR belongs to another client." }],
      clientIdentityCheck: {
        status: "mismatch",
        mismatches: [{ field: "dddId", expected: "D4318", extracted: "D9999" }],
      },
    });

    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result.clientId).toBe("new-1");
    expect(result.notes).toEqual(expect.arrayContaining([
      "SDR - Wrong Person.pdf was not attached due to a client mismatch.",
    ]));
    const uploadForm = api.handleDocumentUploads.mock.calls[0][1];
    const sdrDoc = uploadForm.stage3.docs.find((d: { key: string }) => d.key === "sdr");
    expect(sdrDoc?.file).toBeUndefined();
    expect(sdrDoc?.files).toBeUndefined();
    expect(sdrDoc?.fileName).toBeUndefined();
    expect(sdrDoc?.issuedOnDate).toBeUndefined();
    expect(sdrDoc?.expiryDate).toBeUndefined();
    expect(uploadForm.stage3.docs.find((d: { key: string }) => d.key === "isp")?.file?.name).toBe("ISP - Marcus Whitfield.pdf");
  });

  it("backfills blank Stage 1 identity from SDR clientIdentity on an SDR-only folder without overwriting populated ISP values", async () => {
    const [sdrOnlyClient] = groupFolderFiles([fileAt("Intake/Folder Label Only/SDR.pdf")], "ddd");
    api.extractSdrDocumentViaApi.mockResolvedValue({
      detectedDocumentType: "sdr",
      clientIdentity: {
        firstName: "Alyssa",
        lastName: "Delgado",
        medicaidId: "99887766",
        dddId: "D5544",
      },
      draft: {
        stage2: {
          outcomes: [{
            statement: "Daily living",
            services: [{ code: "H2021 HI", name: "Community Based Supports", sdrStartDate: "12/01/2026", sdrEndDate: "11/30/2027" }],
          }],
        },
      },
      fieldConfidences: [],
      warnings: [],
    });

    const sdrOnlyResult = await createClientFromFolder(sdrOnlyClient, "ddd", { folderName: "Intake" });
    expect(sdrOnlyResult.name).toBe("Alyssa Delgado");
    const sdrOnlyPayload = api.createClientWithReview.mock.calls[0][0];
    expect(sdrOnlyPayload).toMatchObject({
      firstName: "Alyssa",
      lastName: "Delgado",
      medicaidId: "99887766",
      dddId: "D5544",
    });
    expect(sdrOnlyResult.notes.join(" ")).not.toMatch(/folder name "Folder Label Only" was used/);
    expect(sdrOnlyResult.notes).not.toContain("Medicaid ID was not found in the documents.");
    expect(sdrOnlyResult.notes).not.toContain("DDD client ID was not found in the documents.");

    vi.clearAllMocks();
    api.createClientWithReview.mockResolvedValue({ success: true, data: { id: "new-2" } });
    api.handleDocumentUploads.mockResolvedValue([{ key: "isp", url: "https://x" }]);
    api.updateClient.mockResolvedValue({});
    api.fetchFirstPlaceDetailsForQuery.mockResolvedValue(place);

    const [ispAndSdrClient] = groupFolderFiles([
      fileAt("Intake/Jane Doe/ISP.pdf"),
      fileAt("Intake/Jane Doe/SDR.pdf"),
    ], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Jane", lastName: "Doe", medicaidId: "ISP-MED-1" },
    } as ClientExtractionResponse["draft"]));
    api.extractSdrDocumentViaApi.mockResolvedValue({
      detectedDocumentType: "sdr",
      clientIdentity: {
        firstName: "Janet",
        lastName: "Different",
        medicaidId: "SDR-MED-9",
        dddId: "D7788",
      },
      draft: { stage2: { outcomes: [] } },
      fieldConfidences: [],
      warnings: [],
    });

    await createClientFromFolder(ispAndSdrClient, "ddd", { folderName: "Intake" });
    expect(api.createClientWithReview.mock.calls[0][0]).toMatchObject({
      firstName: "Jane",
      lastName: "Doe",
      medicaidId: "ISP-MED-1",
      dddId: "D7788",
    });
  });
});

describe("createClientFromFolder (review notes)", () => {
  it("drops the stale geocode warning and the repeated Acuity sentence", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Jane Doe/ISP.pdf")], "ddd");
    api.extractClientIspViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Jane", lastName: "Doe", address: "12 Maple Ave" },
      stage3: { acuityRequired: true },
    } as ClientExtractionResponse["draft"], ["Address present without verified geocode.", "Acuity requirement turned on from the ISP procedure."]));
    const result = await createClientFromFolder(client, "ddd", { folderName: "Intake" });
    expect(result.notes.join(" ")).not.toMatch(/without verified geocode|Acuity was found in the ISP/);
    expect(result.notes).toEqual(expect.arrayContaining(["Acuity requirement turned on from the ISP procedure.", expect.stringMatching(/^Choose Medication, Behavioral, or Both for Acuity/)]));
  });
});

describe("createClientFromFolder (HHA)", () => {
  it("lists authorizations that could not be saved without a staff rate", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Ann Bell/plan of care.pdf")], "hha");
    api.extractClientHhaPocClinicalViaApi.mockResolvedValue(extraction({
      stage1: { firstName: "Ann", lastName: "Bell" },
      stage2: { hhaAuthorizations: [{ serviceCode: "T1019", serviceName: "Personal care", authorizationNumber: "A-7", approvedHours: "20" }] },
    } as unknown as ClientExtractionResponse["draft"]));
    const result = await createClientFromFolder(client, "hha", { folderName: "Intake", hhaServices: [{ id: "svc-1", code: "T1019", name: "Personal care", type: "hha", program: "hha" }] });
    expect(api.createClientWithReview.mock.calls[0][0].type).toBe("hha");
    expect(result.notes.join(" ")).toMatch(/Not saved, add a staff rate and pay type and re-enter: T1019 auth A-7 20 hrs/);
    expect(result.notes).toEqual(expect.arrayContaining(["Upload the signed Form 485 before activating the client."]));
  });

  it("attaches Form 485 fallback to the poc slot before merging so POC document dates are populated", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/Ann Bell/CMS 485.pdf")], "hha");
    api.extractClientHhaPocClinicalViaApi.mockResolvedValue({
      detectedDocumentType: "poc",
      draft: {
        type: "hha",
        stage1: { firstName: "Ann", lastName: "Bell" },
        stage2: {
          hhaAuthorizations: [
            {
              serviceCode: "T1019",
              serviceName: "Personal care",
              startDate: "2026-12-01",
              endDate: "2027-05-31",
            },
          ],
        },
      },
      fieldConfidences: [],
      warnings: [],
    });

    await createClientFromFolder(client, "hha", {
      folderName: "Intake",
      hhaServices: [{ id: "svc-1", code: "T1019", name: "Personal care", type: "hha", program: "hha" }],
    });

    const uploadForm = api.handleDocumentUploads.mock.calls[0][1];
    const pocDoc = uploadForm.stage3.docs.find((d: { key: string }) => d.key === "poc");
    expect(pocDoc?.file?.name).toBe("CMS 485.pdf");
    expect(pocDoc?.issuedOnDate?.getFullYear()).toBe(2026);
    expect(pocDoc?.issuedOnDate?.getMonth()).toBe(11);
    expect(pocDoc?.issuedOnDate?.getDate()).toBe(1);
    expect(pocDoc?.expiryDate?.getFullYear()).toBe(2027);
    expect(pocDoc?.expiryDate?.getMonth()).toBe(4);
    expect(pocDoc?.expiryDate?.getDate()).toBe(31);
  });
});

describe("createClientFromFolder (SC)", () => {
  it("creates a pending SC client and attaches every file", async () => {
    const [client] = groupFolderFiles([fileAt("Intake/John Smith/ISP.pdf"), fileAt("Intake/John Smith/letter.pdf")], "sc");
    api.extractScClientOnboardingViaApi.mockResolvedValue({
      detectedDocumentType: "isp", draft: { firstName: "John", lastName: "Smith", dob: "1990-01-02", periodStartDate: "2026-01-01", periodEndDate: "2026-12-31" },
      fieldConfidences: [], warnings: [], sourceDocument: { fileName: "ISP.pdf", mimeType: "application/pdf", fileSize: 4 },
    });
    api.uploadClientDocument.mockResolvedValue({ url: "https://doc", fileName: "f.pdf" });
    const result = await createClientFromFolder(client, "sc", { folderName: "Intake" });
    const payload = api.createClientWithReview.mock.calls[0][0];
    expect(payload).toMatchObject({ type: "ddd", servicePrograms: ["sc"], status: "pending", firstName: "John", lastName: "Smith", dateOfBirth: "1990-01-02", ispPeriod: { startDate: "2026-01-01", endDate: "2026-12-31" } });
    expect(payload.scEnrollment).toBeUndefined();
    expect(api.uploadClientDocument).toHaveBeenCalledTimes(2);
    expect(result.notes.join(" ")).toMatch(/signatures still need to be completed/);
  });
});

describe("helpers", () => {
  it("splits folder names into first and last names", () => {
    expect(nameFromFolder("Jane Ann Doe")).toEqual({ firstName: "Jane", lastName: "Ann Doe" });
    expect(nameFromFolder("Doe, Jane")).toEqual({ firstName: "Jane", lastName: "Doe" });
    expect(nameFromFolder("Jane")).toEqual({ firstName: "Jane", lastName: "" });
  });

  it("dedupes, trims and caps review notes", () => {
    expect(cleanNotes([" a ", "A", "", "b"])).toEqual(["a", "b"]);
    expect(cleanNotes(Array.from({ length: 40 }, (_, i) => `n${i}`))).toHaveLength(30);
    expect(cleanNotes(["x".repeat(400)])[0]).toHaveLength(300);
  });
});
