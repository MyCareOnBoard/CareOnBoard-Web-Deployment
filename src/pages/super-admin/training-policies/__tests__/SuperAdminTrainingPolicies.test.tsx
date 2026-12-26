import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import {
  useGetAgencyDiagnosticsQuery,
  useGetCatalogVersionQuery,
  useGetOversightAgenciesQuery,
  useGetPlatformCatalogQuery,
  usePreviewCatalogDraftMutation,
  usePublishCatalogMutation,
  useSaveCatalogDraftMutation,
  useTriggerAgencyReconcileMutation,
  type AgencyDiagnosticsData,
  type CatalogDraftPreviewData,
  type CatalogSnapshot,
  type OversightAgenciesData,
  type PlatformCatalogData,
} from "@/lib/api/superAdminTrainingPolicies";
import {
  getRequirementDraftStatus,
  normalizeModifiedDiffEntry,
} from "../catalogDiffUtils";
import { AgencyDiagnosticsDrawer } from "../AgencyDiagnosticsDrawer";
import { PublishCatalogDialog } from "../PublishCatalogDialog";
import { VersionHistoryTab } from "../VersionHistoryTab";
import SuperAdminTrainingPoliciesPage from "../index";

vi.mock("@/lib/api/superAdminTrainingPolicies", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/superAdminTrainingPolicies")
  >("@/lib/api/superAdminTrainingPolicies");
  return {
    ...actual,
    useGetPlatformCatalogQuery: vi.fn(),
    useGetCatalogVersionQuery: vi.fn(),
    useSaveCatalogDraftMutation: vi.fn(),
    usePreviewCatalogDraftMutation: vi.fn(),
    usePublishCatalogMutation: vi.fn(),
    useGetOversightAgenciesQuery: vi.fn(),
    useGetAgencyDiagnosticsQuery: vi.fn(),
    useTriggerAgencyReconcileMutation: vi.fn(),
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const BASE_REQUIREMENTS: CatalogSnapshot["requirements"] = {
  "ddd-life-threatening-emergencies": {
    id: "ddd-life-threatening-emergencies",
    label: "DDD Life Threatening Emergencies",
    courseSource: "CDS",
    applicabilityMode: "always",
    systemLocked: true,
    retired: false,
    minAcceptedPolicyVersion: 1,
    programs: {
      ddd: {
        enabled: true,
        label: "DDD Life Threatening Emergencies",
        policySource: "DDD training standard",
        evidenceCriteria: "CDS completion certificate.",
        deadline: { type: "before_work" },
        renewalMonths: null,
        renewalWindowDays: 30,
      },
      hha: { enabled: false },
    },
  },
  "cpr-certification": {
    id: "cpr-certification",
    label: "CPR Certification",
    courseSource: "PDT",
    applicabilityMode: "cpr_service",
    systemLocked: true,
    retired: false,
    minAcceptedPolicyVersion: 1,
    programs: {
      ddd: {
        enabled: true,
        label: "CPR Certification",
        policySource: "Agency CPR policy",
        evidenceCriteria: "CPR card or transcript.",
        deadline: { type: "days_from_hire", days: 30 },
        renewalMonths: 24,
        renewalWindowDays: 30,
      },
      hha: {
        enabled: true,
        label: "CPR Certification",
        policySource: "Agency CPR policy",
        evidenceCriteria: "CPR card or transcript.",
        deadline: { type: "before_work" },
        renewalMonths: 24,
        renewalWindowDays: 30,
      },
    },
  },
  "ddd-shifting-expectations": {
    id: "ddd-shifting-expectations",
    label: "Shifting Expectations: Philosophy & Practice",
    courseSource: "CDS",
    applicabilityMode: "always",
    retired: false,
    minAcceptedPolicyVersion: 1,
    programs: {
      ddd: {
        enabled: true,
        label: "Shifting Expectations: Philosophy & Practice",
        policySource: "DDD training standard",
        evidenceCriteria: "CDS transcript.",
        deadline: { type: "days_from_hire", days: 60 },
        renewalMonths: null,
        renewalWindowDays: 30,
      },
      hha: { enabled: false },
    },
  },
};

function makeCatalog(overrides: Partial<PlatformCatalogData> = {}): PlatformCatalogData {
  const activeSnapshot: CatalogSnapshot = {
    version: 1,
    requirements: structuredClone(BASE_REQUIREMENTS),
    programBundles: {
      ddd: [
        "ddd-life-threatening-emergencies",
        "cpr-certification",
        "ddd-shifting-expectations",
      ],
      hha: ["cpr-certification"],
    },
    protectedRequirementIds: [
      "ddd-life-threatening-emergencies",
      "ddd-stephen-komninos-law",
      "abuse-neglect-prevention",
      "cpr-certification",
    ],
    changeSummary: "Initial v1 baseline",
    diffSummary: { added: [], modified: [], retired: [], recertificationRequired: [] },
    checksum: "abcdef1234567890",
    publishedAt: "2026-08-01T12:00:00.000Z",
    publishedBy: "system",
  };

  const draftRequirements = structuredClone(BASE_REQUIREMENTS);
  // Give Shifting Expectations a draft modification (60 -> 90 days)
  draftRequirements["ddd-shifting-expectations"].programs.ddd.deadline = {
    type: "days_from_hire",
    days: 90,
  };

  return {
    seeded: true,
    active: activeSnapshot,
    draft: {
      revision: 2,
      baseVersion: 1,
      changeSummary: "Update DDD Shifting Expectations deadline",
      requirements: draftRequirements,
      updatedAt: "2026-12-20T10:00:00.000Z",
      updatedBy: "super-1",
    },
    versions: [
      {
        version: 1,
        changeSummary: "Initial v1 baseline",
        diffSummary: { added: [], modified: [], retired: [], recertificationRequired: [] },
        checksum: "abcdef1234567890",
        programCounts: { ddd: 3, hha: 1 },
        publishedAt: "2026-08-01T12:00:00.000Z",
        publishedBy: "system",
      },
    ],
    protectedRequirementIds: [...activeSnapshot.protectedRequirementIds],
    maxRequirementsPerProgram: 60,
    canEditCatalog: true,
    ...overrides,
  };
}

const SAMPLE_PREVIEW: CatalogDraftPreviewData = {
  activeVersion: 1,
  nextVersion: 2,
  draftRevision: 2,
  diff: {
    hasChanges: true,
    added: [],
    modified: [{ id: "ddd-shifting-expectations", fields: ["programs.ddd"] }],
    retired: [],
    reactivated: [],
    recertificationRequired: [],
  },
  impact: {
    activeAgencies: 14,
    dddEmployees: 42,
    hhaEmployees: 0,
    totalActiveDddEmployees: 42,
    totalActiveHhaEmployees: 18,
    totalAffectedEmployees: 42,
  },
  warnings: [
    {
      code: "DEADLINE_UPDATED",
      severity: "info",
      message: "1 requirement deadline changed without forcing recertification.",
      requirementIds: ["ddd-shifting-expectations"],
    },
  ],
};

const SAMPLE_OVERSIGHT: OversightAgenciesData = {
  activeCatalogVersion: 1,
  items: [
    {
      agencyId: "agency-alpha",
      agencyName: "Horizon Community Care",
      status: "active",
      isActive: true,
      supportedClientTypes: ["ddd", "hha"],
      timezone: { value: "America/New_York", valid: true },
      monitoring: { state: "active", enabled: true },
      automation: {
        inventory: { phase: 2, complete: true },
        inventoryComplete: true,
        appliedCatalogVersion: 1,
        activeCatalogVersion: 1,
        catalogUpToDate: true,
        leaseUntil: null,
        leaseActive: false,
        pendingWorkCount: 0,
        erroredWorkCount: 0,
      },
      healthStatus: "healthy",
    },
    {
      agencyId: "agency-beta",
      agencyName: "Shoreline Living Supports",
      status: "active",
      isActive: true,
      supportedClientTypes: ["ddd"],
      timezone: { value: "Invalid/Zone", valid: false },
      monitoring: { state: "paused", enabled: false },
      automation: {
        inventory: { phase: 1, complete: false },
        inventoryComplete: false,
        appliedCatalogVersion: 0,
        activeCatalogVersion: 1,
        catalogUpToDate: false,
        leaseUntil: null,
        leaseActive: false,
        pendingWorkCount: 12,
        erroredWorkCount: 3,
      },
      healthStatus: "error",
    },
  ],
  pagination: {
    limit: 20,
    hasMore: false,
    nextCursor: null,
  },
};

const SAMPLE_DIAGNOSTICS: AgencyDiagnosticsData = {
  agencyId: "agency-beta",
  catalogVersion: 1,
  agency: {
    id: "agency-beta",
    name: "Shoreline Living Supports",
    status: "active",
    isActive: true,
    supportedClientTypes: ["ddd"],
    timezone: { value: "Invalid/Zone", valid: false },
  },
  monitoring: { state: "paused", enabled: false },
  automation: SAMPLE_OVERSIGHT.items[1].automation,
  healthStatus: "error",
  employees: {
    scanned: 500,
    eligible: 480,
    missingHireDates: 2,
    missingHireDateSample: [
      { id: "emp-1", fullName: "Devon Brooks", role: "dsp", program: "ddd" },
    ],
    programs: {
      ddd: { employees: 480, expectedRequirements: 13920 },
      hha: { employees: 0, expectedRequirements: 0 },
    },
    expectedBaselineRequirements: 13920,
    truncated: true,
    done: false,
  },
  clients: {
    scanned: 120,
    dddClients: 120,
    cpr: {
      requiredServiceRows: 40,
      notRequiredServiceRows: 75,
      unansweredServiceRows: 5,
    },
    unansweredCprClientSample: [
      { clientId: "cli-1", clientName: "Daniel Ortiz", unansweredServiceRows: 2 },
    ],
    truncated: false,
    done: true,
  },
  work: {
    pendingCount: 12,
    erroredCount: 3,
    erroredItems: [
      {
        workId: "work-err-1",
        kind: "employee",
        targetId: "emp-44",
        error: "source_needs_review",
        inventory: false,
        retryAt: "2026-12-26T14:00:00.000Z",
        cursor: null,
      },
    ],
  },
  truncated: true,
  nextCursor: "cursor-batch-2",
  note: "HHA includes employment-based CPR. DDD CPR counts describe saved service answers.",
};

describe("SuperAdminTrainingPoliciesPage", () => {
  const refetchCatalog = vi.fn();
  const saveDraft = vi.fn();
  const previewDraft = vi.fn();
  const publishCatalog = vi.fn();
  const triggerReconcile = vi.fn();
  const refetchDiagnostics = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    const defaultCatalog = makeCatalog();

    vi.mocked(useGetPlatformCatalogQuery).mockReturnValue({
      data: { success: true, data: defaultCatalog },
      isLoading: false,
      isError: false,
      error: undefined,
      refetch: refetchCatalog,
    } as never);

    vi.mocked(useGetCatalogVersionQuery).mockReturnValue({
      data: { success: true, data: defaultCatalog.active },
      currentData: { success: true, data: defaultCatalog.active },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useGetOversightAgenciesQuery).mockReturnValue({
      data: { success: true, data: SAMPLE_OVERSIGHT },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: vi.fn(),
    } as never);

    vi.mocked(useGetAgencyDiagnosticsQuery).mockReturnValue({
      data: { success: true, data: SAMPLE_DIAGNOSTICS },
      currentData: { success: true, data: SAMPLE_DIAGNOSTICS },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: refetchDiagnostics,
    } as never);

    saveDraft.mockReturnValue({
      unwrap: () => Promise.resolve({ success: true, data: { revision: 3 } }),
    });
    vi.mocked(useSaveCatalogDraftMutation).mockReturnValue([
      saveDraft,
      { isLoading: false },
    ] as never);

    previewDraft.mockReturnValue({
      unwrap: () => Promise.resolve({ success: true, data: SAMPLE_PREVIEW }),
    });
    vi.mocked(usePreviewCatalogDraftMutation).mockReturnValue([
      previewDraft,
      { isLoading: false },
    ] as never);

    publishCatalog.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          success: true,
          data: { version: 2, beforeVersion: 1, draftRevision: 3 },
        }),
    });
    vi.mocked(usePublishCatalogMutation).mockReturnValue([
      publishCatalog,
      { isLoading: false },
    ] as never);

    triggerReconcile.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          success: true,
          data: {
            agencyId: "agency-beta",
            mode: "step",
            dryRun: false,
            executed: true,
            leaseSkipped: false,
            result: { processed: 4, reads: 88, writes: 24, hasMore: true },
          },
        }),
    });
    vi.mocked(useTriggerAgencyReconcileMutation).mockReturnValue([
      triggerReconcile,
      { isLoading: false },
    ] as never);
  });

  function renderPage() {
    return render(
      <MemoryRouter>
        <SuperAdminTrainingPoliciesPage />
      </MemoryRouter>,
    );
  }

  it("renders Regulatory Catalog with protected lock badges, draft status, and program/source filters", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Training Policies" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Draft v2 · 1 change")).toBeInTheDocument();
    expect(screen.getByText("Protected NJ DDD Gate")).toBeInTheDocument();
    expect(screen.getByText("Protected CPR Rule")).toBeInTheDocument();
    expect(screen.getByText("Edited in Draft v2")).toBeInTheDocument();
    expect(screen.getByText(/Shoreline Living Supports/)).toBeInTheDocument();

    // Filter to HHA only -> only CPR Certification remains visible
    fireEvent.click(screen.getByRole("button", { name: "HHA (1)" }));
    expect(screen.getByText("CPR Certification")).toBeInTheDocument();
    expect(
      screen.queryByText("DDD Life Threatening Emergencies"),
    ).not.toBeInTheDocument();
  });

  it("enforces read-only catalog experience for agency-scoped Super Admins", () => {
    vi.mocked(useGetPlatformCatalogQuery).mockReturnValue({
      data: {
        success: true,
        data: makeCatalog({ canEditCatalog: false }),
      },
      isLoading: false,
      isError: false,
      error: undefined,
      refetch: refetchCatalog,
    } as never);

    renderPage();

    expect(
      screen.getByText("Read-only catalog (Agency-scoped)"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Add requirement/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Publish policy/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "View CPR Certification" }),
    );
    expect(screen.getByText("Requirement Details")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save draft" }),
    ).not.toBeInTheDocument();
  });

  it("recovers cleanly from 409 TRAINING_POLICY_DRAFT_CONFLICT when saving a draft edit", async () => {
    saveDraft.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          status: 409,
          data: {
            code: "TRAINING_POLICY_DRAFT_CONFLICT",
            error: "Training policy draft changed since you loaded it.",
            currentRevision: 5,
          },
        }),
    });

    renderPage();

    fireEvent.click(
      screen.getByLabelText("Edit Shifting Expectations: Philosophy & Practice"),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Display label"), {
      target: { value: "Shifting Expectations Updated" },
    });
    fireEvent.click(within(dialog).getByText("Save draft"));

    await waitFor(() =>
      expect(
        within(dialog).getByText(
          "Training policy draft changed since you loaded it.",
        ),
      ).toBeInTheDocument(),
    );

    expect(saveDraft).toHaveBeenCalledWith(
      expect.objectContaining({ expectedRevision: 2 }),
    );

    fireEvent.click(within(dialog).getByText(/Reload latest draft \(#5\)/i));
    expect(refetchCatalog).toHaveBeenCalled();
  }, 15000);

  it("loads draft preview diff and impact counts before publishing with a required change summary", async () => {
    renderPage();

    fireEvent.click(screen.getByText(/Publish policy v2/i));

    await waitFor(() => expect(previewDraft).toHaveBeenCalledOnce());
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByText("Catalog Diff Summary");

    expect(within(dialog).getByText("14")).toBeInTheDocument();
    expect(within(dialog).getByText("42")).toBeInTheDocument();
    expect(within(dialog).getByText("60 days from hire")).toBeInTheDocument();
    expect(within(dialog).getByText("90 days from hire")).toBeInTheDocument();
    expect(within(dialog).queryByText("Field:")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("None")).not.toBeInTheDocument();

    const summaryInput = within(dialog).getByLabelText(/Change summary/i);
    expect(summaryInput).toHaveAttribute("maxLength", "500");
    fireEvent.change(summaryInput, { target: { value: "   " } });
    const dialogPublishBtn = within(dialog).getByRole("button", {
      name: /Publish policy v2/i,
    });
    expect(dialogPublishBtn).toBeDisabled();

    fireEvent.change(summaryInput, {
      target: { value: "Extend DDD Shifting Expectations window to 90 days" },
    });
    expect(dialogPublishBtn).toBeEnabled();
    fireEvent.click(dialogPublishBtn);

    await waitFor(() =>
      expect(publishCatalog).toHaveBeenCalledWith({
        expectedRevision: 2,
        changeSummary: "Extend DDD Shifting Expectations window to 90 days",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Published Training Policy Catalog v2",
    );
  }, 15000);

  it("displays Agency Automation Health, opens bounded Diagnostics Drawer, and runs confirmed Step Reconcile", async () => {
    renderPage();

    fireEvent.click(screen.getByText("Agency Automation Health"));

    expect(screen.getByText("Horizon Community Care")).toBeInTheDocument();
    expect(screen.getByText("Shoreline Living Supports")).toBeInTheDocument();
    expect(screen.getByText("3 errors")).toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText(
        "Inspect diagnostics for Shoreline Living Supports",
      ),
    );

    await screen.findByText("Employees & Missing Hire Dates");
    expect(screen.getByText("Devon Brooks")).toBeInTheDocument();
    expect(screen.getByText("Daniel Ortiz")).toBeInTheDocument();
    expect(screen.getByText("source_needs_review")).toBeInTheDocument();
    expect(screen.getByText("Load next batch")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Step Reconcile"));
    expect(screen.getByText("Run Step Reconcile?")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Run Step"));

    await waitFor(() =>
      expect(triggerReconcile).toHaveBeenCalledWith({
        agencyId: "agency-beta",
        mode: "step",
        dryRun: false,
        reason: "",
      }),
    );
    await screen.findByTestId("reconcile-result");
    expect(screen.getByText(/Processed: 4/)).toBeInTheDocument();
    expect(refetchDiagnostics).not.toHaveBeenCalled();
  }, 15000);

  it("enforces CPR DDD/HHA locks, Joi bounds, synced per-program labels, and active minAcceptedPolicyVersion restoration", async () => {
    const customCatalog = makeCatalog();
    customCatalog.active.version = 3;
    customCatalog.draft.baseVersion = 3;
    customCatalog.active.requirements["ddd-shifting-expectations"].minAcceptedPolicyVersion = 2;
    customCatalog.draft.requirements["ddd-shifting-expectations"].minAcceptedPolicyVersion = 4;
    customCatalog.draft.requirements["ddd-shifting-expectations"].requireRecertification = true;

    vi.mocked(useGetPlatformCatalogQuery).mockReturnValue({
      data: { success: true, data: customCatalog },
      isLoading: false,
      isError: false,
      error: undefined,
      refetch: refetchCatalog,
    } as never);

    renderPage();

    // 1. CPR Certification locks BOTH DDD and HHA enabled toggles
    fireEvent.click(screen.getByLabelText("Edit CPR Certification"));
    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText("NJ DDD Program")).toBeDisabled();
    expect(within(dialog).getByLabelText("HHA Program")).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // 2. Joi bounds + synced labels + recertification uncheck restoration
    fireEvent.click(
      screen.getByLabelText("Edit Shifting Expectations: Philosophy & Practice"),
    );
    dialog = screen.getByRole("dialog");

    // Label < 2 chars rejected
    fireEvent.change(within(dialog).getByLabelText("Display label"), {
      target: { value: "X" },
    });
    fireEvent.click(within(dialog).getByText("Save draft"));
    expect(
      within(dialog).getByText("Requirement label must be between 2 and 200 characters."),
    ).toBeInTheDocument();
    expect(saveDraft).not.toHaveBeenCalled();

    // Policy source < 2 chars rejected
    fireEvent.change(within(dialog).getByLabelText("Display label"), {
      target: { value: "Shifting Expectations v2" },
    });
    fireEvent.change(within(dialog).getByLabelText("Policy citation / source"), {
      target: { value: "A" },
    });
    fireEvent.click(within(dialog).getByText("Save draft"));
    expect(
      within(dialog).getByText("DDD policy source must be between 2 and 120 characters."),
    ).toBeInTheDocument();

    // Evidence criteria > 1000 chars rejected
    fireEvent.change(within(dialog).getByLabelText("Policy citation / source"), {
      target: { value: "DDD training standard" },
    });
    fireEvent.change(within(dialog).getByLabelText("Evidence criteria"), {
      target: { value: "E".repeat(1001) },
    });
    fireEvent.click(within(dialog).getByText("Save draft"));
    expect(
      within(dialog).getByText("DDD evidence criteria must be between 2 and 1000 characters."),
    ).toBeInTheDocument();

    // Renewal window out of 1-180 rejected when hasRenewal checked, then reset to 30 when unchecked
    fireEvent.change(within(dialog).getByLabelText("Evidence criteria"), {
      target: { value: "Updated CDS transcript." },
    });
    const renewalCheckbox = within(dialog).getByLabelText(/Recurring renewal required/i);
    fireEvent.click(renewalCheckbox);
    fireEvent.change(within(dialog).getByLabelText(/Renewal window/i), {
      target: { value: "250" },
    });
    fireEvent.click(within(dialog).getByText("Save draft"));
    expect(
      within(dialog).getByText("DDD renewal window must be a whole number between 1 and 180 days."),
    ).toBeInTheDocument();

    // Uncheck renewal -> sends renewalWindowDays: 30; uncheck recert -> restores active version 2
    fireEvent.click(renewalCheckbox);
    const recertCheckbox = within(dialog).getByRole("checkbox", {
      name: /Require existing staff to re-certify/i,
    });
    expect(recertCheckbox).toBeChecked();
    fireEvent.click(recertCheckbox);

    fireEvent.click(within(dialog).getByText("Save draft"));

    await waitFor(() => expect(saveDraft).toHaveBeenCalledOnce());
    const savedPayload = saveDraft.mock.calls[0][0];
    const savedReq = savedPayload.requirements["ddd-shifting-expectations"];
    expect(savedReq.label).toBe("Shifting Expectations v2");
    expect(savedReq.programs.ddd.label).toBe("Shifting Expectations v2");
    expect(savedReq.programs.ddd.renewalWindowDays).toBe(30);
    expect(savedReq.minAcceptedPolicyVersion).toBe(2);
    expect(savedReq.requireRecertification).toBe(false);
  }, 15000);

  it("keeps 'First batch' visible on final diagnostics batch and handles 409 AGENCY_LEASE_ACTIVE", async () => {
    vi.mocked(useGetAgencyDiagnosticsQuery).mockImplementation((arg) => {
      const cursor =
        typeof arg === "object" && arg !== null ? arg.cursor : null;
      if (cursor === "cursor-batch-2") {
        const finalBatch = {
          success: true,
          data: {
            ...SAMPLE_DIAGNOSTICS,
            truncated: false,
            nextCursor: null,
          },
        };
        return {
          data: finalBatch,
          currentData: finalBatch,
          isLoading: false,
          isFetching: false,
          isError: false,
          error: undefined,
          refetch: refetchDiagnostics,
        } as never;
      }
      return {
        data: { success: true, data: SAMPLE_DIAGNOSTICS },
        currentData: { success: true, data: SAMPLE_DIAGNOSTICS },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: undefined,
        refetch: refetchDiagnostics,
      } as never;
    });

    triggerReconcile.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          status: 409,
          data: {
            code: "AGENCY_LEASE_ACTIVE",
            error: "Agency reconciliation lease is active.",
            leaseUntil: "2026-12-26T15:00:00.000Z",
          },
        }),
    });

    renderPage();

    fireEvent.click(screen.getByText("Agency Automation Health"));
    // Shares page-1 { limit: 20 } cache key with index.tsx
    expect(useGetOversightAgenciesQuery).toHaveBeenCalledWith({ limit: 20 });

    fireEvent.click(
      screen.getByLabelText("Inspect diagnostics for Shoreline Living Supports"),
    );

    await screen.findByText("Load next batch");
    expect(screen.getByLabelText("Audit reason (optional)")).toHaveAttribute(
      "maxLength",
      "500",
    );

    // Move to final batch (truncated: false, nextCursor: null)
    fireEvent.click(screen.getByText("Load next batch"));
    await screen.findByText(/Showing final batch/i);
    expect(screen.getByRole("button", { name: "First batch" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load next batch" })).not.toBeInTheDocument();

    // Return to Batch #1
    fireEvent.click(screen.getByRole("button", { name: "First batch" }));
    await screen.findByRole("button", { name: "Load next batch" });

    // Trigger 409 AGENCY_LEASE_ACTIVE
    fireEvent.click(screen.getByText("Step Reconcile"));
    fireEvent.click(screen.getByText("Run Step"));

    await waitFor(() =>
      expect(
        screen.getByText(/Reconciliation lease is currently active/i),
      ).toBeInTheDocument(),
    );
    expect(toast.error).toHaveBeenCalledWith("Agency reconciliation lease is active.");
  }, 15000);

  it("renders diff.reactivated summary and recovers from 409 conflict in PublishCatalogDialog", async () => {
    const reactivatedPreview: CatalogDraftPreviewData = {
      ...SAMPLE_PREVIEW,
      diff: {
        ...SAMPLE_PREVIEW.diff,
        reactivated: ["ddd-shifting-expectations"],
      },
    };
    previewDraft.mockReturnValue({
      unwrap: () => Promise.resolve({ success: true, data: reactivatedPreview }),
    });
    publishCatalog.mockReturnValue({
      unwrap: () =>
        Promise.reject({
          status: 409,
          data: {
            code: "TRAINING_POLICY_DRAFT_CONFLICT",
            error: "Draft changed before publish.",
            currentRevision: 7,
          },
        }),
    });

    renderPage();

    fireEvent.click(screen.getByText(/Publish policy v2/i));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByText("Catalog Diff Summary");

    expect(within(dialog).getByText("+1 reactivated")).toBeInTheDocument();
    expect(within(dialog).getByText("Reactivated requirements")).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Publish policy v2/i }),
    );

    await waitFor(() =>
      expect(
        within(dialog).getByText("Draft changed before publish."),
      ).toBeInTheDocument(),
    );

    const reloadBtn = within(dialog).getByRole("button", {
      name: /Reload latest draft \(#7\)/i,
    });
    expect(reloadBtn.className).toContain("dark:bg-[#1b232b]");
    expect(reloadBtn.className).toContain("dark:text-[#f8a1a1]");
    fireEvent.click(reloadBtn);
    expect(refetchCatalog).toHaveBeenCalled();
  }, 15000);

  it("normalizes backend string-array diff entries and detects omitted active requirements as retired", () => {
    const catalog = makeCatalog();
    const normalized = normalizeModifiedDiffEntry(
      { id: "ddd-shifting-expectations", fields: ["programs.ddd"] },
      catalog.active,
      catalog.draft.requirements,
    );
    expect(normalized.fields).toEqual([
      {
        field: "DDD deadline",
        before: "60 days from hire",
        after: "90 days from hire",
      },
    ]);

    const draftWithoutReq = { ...catalog.draft.requirements };
    delete draftWithoutReq["ddd-shifting-expectations"];
    expect(
      getRequirementDraftStatus(
        "ddd-shifting-expectations",
        catalog.active.requirements,
        draftWithoutReq,
      ),
    ).toBe("retired");
  });

  it("renders Version History and inspects immutable published snapshots", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Version History/i }));

    expect(screen.getByText("Immutable Published Versions")).toBeInTheDocument();
    expect(
      screen.getByText("Immutable Snapshot — Policy v1"),
    ).toBeInTheDocument();
    expect(useGetCatalogVersionQuery).toHaveBeenCalledWith(1, { skip: false });
    expect(
      screen.getByText("DDD Life Threatening Emergencies"),
    ).toBeInTheDocument();
  });

  it("blocks publish and triggers conflict alert when preview.draftRevision exceeds catalog.draft.revision", async () => {
    const catalog = makeCatalog();
    const onConflict = vi.fn();
    const onReloadCatalog = vi.fn();
    const onOpenChange = vi.fn();

    previewDraft.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          success: true,
          data: {
            ...SAMPLE_PREVIEW,
            draftRevision: 5,
          },
        }),
    });

    render(
      <PublishCatalogDialog
        open
        onOpenChange={onOpenChange}
        catalog={catalog}
        onConflict={onConflict}
        onReloadCatalog={onReloadCatalog}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Catalog Diff Summary");

    expect(onConflict).toHaveBeenCalledWith(5);
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /updated in another session.*#5.*#2/i,
    );
    const publishBtn = within(dialog).getByRole("button", {
      name: /Publish policy v2/i,
    });
    expect(publishBtn).toBeDisabled();
    expect(publishCatalog).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /Reload latest draft \(#5\)/i }),
    );
    expect(onReloadCatalog).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("prevents cross-agency diagnostics bleed, dual error+data render, stale reconcile updates, and closing while reconciling", async () => {
    const agencyADiag: AgencyDiagnosticsData = {
      ...SAMPLE_DIAGNOSTICS,
      agencyId: "agency-alpha",
      agency: {
        ...SAMPLE_DIAGNOSTICS.agency,
        id: "agency-alpha",
        name: "Horizon Community Care",
      },
      employees: {
        ...SAMPLE_DIAGNOSTICS.employees,
        missingHireDateSample: [
          { id: "emp-a", fullName: "Agency A Staff", role: "dsp", program: "ddd" },
        ],
      },
      truncated: true,
      nextCursor: "cursor-agency-a-2",
    };

    let queryState: Record<string, unknown> = {
      data: { success: true, data: agencyADiag },
      currentData: { success: true, data: agencyADiag },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: refetchDiagnostics,
    };
    vi.mocked(useGetAgencyDiagnosticsQuery).mockImplementation(
      () => queryState as never,
    );

    let resolveDryRun!: (val: unknown) => void;
    triggerReconcile.mockReturnValue({
      unwrap: () =>
        new Promise((resolve) => {
          resolveDryRun = resolve;
        }),
    });

    const onClose = vi.fn();
    const { rerender } = render(
      <AgencyDiagnosticsDrawer
        agencyId="agency-alpha"
        agencyName="Horizon Community Care"
        onClose={onClose}
      />,
    );

    expect(await screen.findByText("Agency A Staff")).toBeInTheDocument();

    // Advance Agency A to batch 2 and start an in-flight dry run for Agency A
    fireEvent.click(screen.getByRole("button", { name: "Load next batch" }));
    fireEvent.click(screen.getByRole("button", { name: "Dry Run Check" }));
    expect(triggerReconcile).toHaveBeenCalledWith(
      expect.objectContaining({ agencyId: "agency-alpha", dryRun: true }),
    );

    // Switch to Agency B while Agency B is fetching (RTK Query keeps previous `data`, clears `currentData`)
    queryState = {
      data: { success: true, data: agencyADiag },
      currentData: undefined,
      isLoading: false,
      isFetching: true,
      isError: false,
      error: undefined,
      refetch: refetchDiagnostics,
    };

    rerender(
      <AgencyDiagnosticsDrawer
        agencyId="agency-beta"
        agencyName="Shoreline Living Supports"
        onClose={onClose}
      />,
    );

    // Agency B query must immediately use cursor: null, never Agency A's cursor
    expect(useGetAgencyDiagnosticsQuery).toHaveBeenLastCalledWith(
      { agencyId: "agency-beta", cursor: null },
      { skip: false },
    );
    expect(screen.getByTestId("diagnostics-loading")).toBeInTheDocument();
    expect(screen.queryByText("Agency A Staff")).not.toBeInTheDocument();

    // Now resolve the stale Agency A dry-run promise: must be ignored
    resolveDryRun({
      success: true,
      data: {
        agencyId: "agency-alpha",
        mode: "step",
        dryRun: true,
        executed: false,
        pendingWorkCount: 99,
      },
    });
    await Promise.resolve();
    expect(screen.queryByTestId("reconcile-result")).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    // Agency B fails even with stale currentData present: error alert only, no dual data render
    queryState = {
      data: { success: true, data: SAMPLE_DIAGNOSTICS },
      currentData: { success: true, data: SAMPLE_DIAGNOSTICS },
      isLoading: false,
      isFetching: false,
      isError: true,
      error: { status: 500, data: { error: "Diagnostics service unavailable" } },
      refetch: refetchDiagnostics,
    };
    rerender(
      <AgencyDiagnosticsDrawer
        agencyId="agency-beta"
        agencyName="Shoreline Living Supports"
        onClose={onClose}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Diagnostics service unavailable",
    );
    expect(
      screen.queryByText("Employees & Missing Hire Dates"),
    ).not.toBeInTheDocument();

    // While reconciling is active, close button is disabled and closing is blocked
    queryState = {
      data: { success: true, data: SAMPLE_DIAGNOSTICS },
      currentData: { success: true, data: SAMPLE_DIAGNOSTICS },
      isLoading: false,
      isFetching: false,
      isError: false,
      error: undefined,
      refetch: refetchDiagnostics,
    };
    vi.mocked(useTriggerAgencyReconcileMutation).mockReturnValue([
      triggerReconcile,
      { isLoading: true },
    ] as never);
    rerender(
      <AgencyDiagnosticsDrawer
        agencyId="agency-beta"
        agencyName="Shoreline Living Supports"
        onClose={onClose}
      />,
    );

    const closeBtn = screen.getByLabelText("Close diagnostics");
    expect(closeBtn).toBeDisabled();
    fireEvent.click(closeBtn);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("never renders stale version requirements while switching versions or when snapshot fetch fails", () => {
    const catalog = makeCatalog({
      versions: [
        {
          version: 2,
          changeSummary: "Policy v2 update",
          diffSummary: { added: [], modified: [], retired: [], recertificationRequired: [] },
          checksum: "22222222222222",
          programCounts: { ddd: 3, hha: 1 },
          publishedAt: "2026-12-20T12:00:00.000Z",
          publishedBy: "super-1",
        },
        {
          version: 1,
          changeSummary: "Initial v1 baseline",
          diffSummary: { added: [], modified: [], retired: [], recertificationRequired: [] },
          checksum: "11111111111111",
          programCounts: { ddd: 3, hha: 1 },
          publishedAt: "2026-08-01T12:00:00.000Z",
          publishedBy: "system",
        },
      ],
    });
    const v1Snapshot: CatalogSnapshot = { ...catalog.active, version: 1 };

    let v2State: "loading" | "error" = "loading";
    vi.mocked(useGetCatalogVersionQuery).mockImplementation((version) => {
      if (version === 1) {
        return {
          data: { success: true, data: v1Snapshot },
          currentData: { success: true, data: v1Snapshot },
          isLoading: false,
          isFetching: false,
          isError: false,
          error: undefined,
          refetch: vi.fn(),
        } as never;
      }
      if (v2State === "loading") {
        // Simulate RTK Query keeping stale `data` (v1) while `currentData` is undefined during v2 fetch
        return {
          data: { success: true, data: v1Snapshot },
          currentData: undefined,
          isLoading: false,
          isFetching: true,
          isError: false,
          error: undefined,
          refetch: vi.fn(),
        } as never;
      }
      return {
        data: { success: true, data: v1Snapshot },
        currentData: { success: true, data: v1Snapshot },
        isLoading: false,
        isFetching: false,
        isError: true,
        error: { status: 500, data: { error: "Snapshot v2 failed to load." } },
        refetch: vi.fn(),
      } as never;
    });

    const { rerender } = render(<VersionHistoryTab catalog={catalog} />);
    expect(
      screen.getByText("DDD Life Threatening Emergencies"),
    ).toBeInTheDocument();

    // Switch to v2 while pending: must show loading skeleton and hide v1 requirements
    fireEvent.click(screen.getByRole("button", { name: "Inspect snapshot" }));
    expect(screen.getByText("Immutable Snapshot — Policy v2")).toBeInTheDocument();
    expect(screen.getByTestId("snapshot-loading")).toBeInTheDocument();
    expect(
      screen.queryByText("DDD Life Threatening Emergencies"),
    ).not.toBeInTheDocument();

    // v2 fetch fails: must show error alert only and hide v1 requirements
    v2State = "error";
    rerender(<VersionHistoryTab catalog={catalog} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Snapshot v2 failed to load.",
    );
    expect(
      screen.queryByText("DDD Life Threatening Emergencies"),
    ).not.toBeInTheDocument();
  });
});
