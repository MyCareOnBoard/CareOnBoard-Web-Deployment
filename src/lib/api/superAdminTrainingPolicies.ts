import { createApi } from "@reduxjs/toolkit/query/react";
import { customBaseQuery } from "@/lib/baseQuery";

export type CourseSource = "CDS" | "BC" | "PDT";
export type ApplicabilityMode = "always" | "cpr_service";
export type TrainingProgramKey = "ddd" | "hha";
export type AgencyHealthStatus = "healthy" | "syncing" | "attention" | "error";

export interface TrainingDeadline {
  type: "before_work" | "days_from_hire";
  days?: number;
}

export interface ProgramRequirementConfig {
  enabled: boolean;
  label?: string;
  policySource?: string;
  evidenceCriteria?: string;
  deadline?: TrainingDeadline;
  renewalMonths?: number | null;
  renewalWindowDays?: number;
}

export interface CatalogRequirement {
  id: string;
  label: string;
  courseSource: CourseSource;
  applicabilityMode: ApplicabilityMode;
  systemLocked?: boolean;
  retired: boolean;
  minAcceptedPolicyVersion: number;
  requireRecertification?: boolean;
  programs: {
    ddd: ProgramRequirementConfig;
    hha: ProgramRequirementConfig;
  };
}

export interface CatalogDiffFieldChange {
  field?: string;
  path?: string;
  before?: unknown;
  after?: unknown;
}

export interface CatalogDiffModifiedObject {
  id: string;
  label?: string;
  fields?:
    | CatalogDiffFieldChange[]
    | string[]
    | Record<string, { before?: unknown; after?: unknown }>;
  changes?: CatalogDiffFieldChange[] | string[];
}

export type CatalogDiffModifiedEntry = string | CatalogDiffModifiedObject;

export interface CatalogProgramChange {
  id: string;
  program: TrainingProgramKey;
  change: string;
}

export interface CatalogDiffSummary {
  added: string[];
  modified: CatalogDiffModifiedEntry[];
  retired: string[];
  reactivated?: string[];
  recertificationRequired?: string[];
}

export interface CatalogDiff extends CatalogDiffSummary {
  hasChanges: boolean;
  programChanges?: CatalogProgramChange[];
}

export interface CatalogSnapshot {
  version: number;
  requirements: Record<string, CatalogRequirement>;
  programBundles: {
    ddd: string[];
    hha: string[];
  };
  protectedRequirementIds: string[];
  changeSummary: string;
  diffSummary?: CatalogDiffSummary;
  checksum?: string;
  publishedAt: string | null;
  publishedBy: string | null;
  isFallback?: boolean;
}

export interface CatalogDraft {
  revision: number;
  baseVersion: number;
  changeSummary: string;
  requirements: Record<string, CatalogRequirement>;
  programBundles?: {
    ddd: string[];
    hha: string[];
  };
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface CatalogVersionSummary {
  version: number;
  changeSummary: string;
  diffSummary?: CatalogDiffSummary;
  checksum?: string;
  programCounts: {
    ddd: number;
    hha: number;
  };
  publishedAt: string | null;
  publishedBy: string | null;
}

export interface PlatformCatalogData {
  seeded: boolean;
  active: CatalogSnapshot;
  draft: CatalogDraft;
  versions: CatalogVersionSummary[];
  protectedRequirementIds: string[];
  maxRequirementsPerProgram: number;
  canEditCatalog: boolean;
}

export interface PlatformCatalogResponse {
  success: boolean;
  data: PlatformCatalogData;
}

export interface CatalogVersionResponse {
  success: boolean;
  data: CatalogSnapshot;
}

export interface SaveCatalogDraftRequest {
  expectedRevision: number;
  changeSummary?: string;
  requirements: Record<string, CatalogRequirement>;
}

export interface SaveCatalogDraftResponse {
  success: boolean;
  data: CatalogDraft & {
    programBundles: {
      ddd: string[];
      hha: string[];
    };
  };
}

export interface CatalogPreviewWarning {
  code: string;
  severity?: "info" | "warning" | "error";
  message: string;
  requirementIds?: string[];
}

export interface CatalogDraftPreviewData {
  activeVersion: number;
  nextVersion: number;
  draftRevision: number;
  diff: CatalogDiff;
  impact: {
    activeAgencies: number;
    dddEmployees: number;
    hhaEmployees: number;
    totalActiveDddEmployees: number;
    totalActiveHhaEmployees: number;
    totalAffectedEmployees: number;
  };
  warnings: CatalogPreviewWarning[];
}

export interface CatalogDraftPreviewResponse {
  success: boolean;
  data: CatalogDraftPreviewData;
}

export interface PublishCatalogRequest {
  expectedRevision: number;
  changeSummary?: string;
}

export interface PublishCatalogData {
  version: number;
  beforeVersion: number;
  draftRevision: number;
  changeSummary: string;
  diffSummary?: CatalogDiffSummary;
  programBundles: {
    ddd: string[];
    hha: string[];
  };
  checksum?: string;
  snapshot: CatalogSnapshot;
}

export interface PublishCatalogResponse {
  success: boolean;
  data: PublishCatalogData;
}

export interface AgencyTimezoneInfo {
  value: string | null;
  valid: boolean;
}

export interface AgencyMonitoringInfo {
  state: string;
  enabled: boolean;
}

export interface AgencyAutomationInfo {
  inventory: Record<string, unknown> | null;
  inventoryComplete: boolean;
  appliedCatalogVersion: number;
  activeCatalogVersion: number;
  catalogUpToDate: boolean;
  leaseUntil: string | null;
  leaseActive: boolean;
  pendingWorkCount: number;
  erroredWorkCount: number;
}

export interface AgencyHealthItem {
  agencyId: string;
  agencyName: string;
  status: string;
  isActive: boolean;
  supportedClientTypes: string[];
  timezone: AgencyTimezoneInfo;
  monitoring: AgencyMonitoringInfo;
  automation: AgencyAutomationInfo;
  healthStatus: AgencyHealthStatus;
}

export interface OversightAgenciesQueryParams {
  limit?: number;
  cursor?: string | null;
  search?: string;
  agencyId?: string;
}

export interface OversightAgenciesData {
  activeCatalogVersion: number;
  items: AgencyHealthItem[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export interface OversightAgenciesResponse {
  success: boolean;
  data: OversightAgenciesData;
}

export interface MissingHireDateSampleItem {
  id: string;
  fullName: string;
  role: string | null;
  program: string | null;
}

export interface UnansweredCprClientSampleItem {
  clientId: string;
  clientName: string;
  unansweredServiceRows: number;
}

export interface ErroredWorkItem {
  workId: string;
  kind: string | null;
  targetId: string | null;
  error: string | null;
  inventory: boolean;
  retryAt: string | null;
  cursor: unknown;
}

export interface AgencyDiagnosticsData {
  agencyId: string;
  catalogVersion: number;
  agency: {
    id: string;
    name: string;
    status: string;
    isActive: boolean;
    supportedClientTypes: string[];
    timezone: AgencyTimezoneInfo;
  };
  monitoring: AgencyMonitoringInfo;
  automation: AgencyAutomationInfo;
  healthStatus: AgencyHealthStatus;
  employees: {
    scanned: number;
    eligible: number;
    missingHireDates: number;
    missingHireDateSample: MissingHireDateSampleItem[];
    programs: {
      ddd: { employees: number; expectedRequirements: number };
      hha: { employees: number; expectedRequirements: number };
    };
    expectedBaselineRequirements: number;
    truncated: boolean;
    done: boolean;
  };
  clients: {
    scanned: number;
    dddClients: number;
    cpr: {
      requiredServiceRows: number;
      notRequiredServiceRows: number;
      unansweredServiceRows: number;
    };
    unansweredCprClientSample: UnansweredCprClientSampleItem[];
    truncated: boolean;
    done: boolean;
  };
  work: {
    pendingCount: number;
    erroredCount: number;
    erroredItems: ErroredWorkItem[];
  };
  truncated: boolean;
  nextCursor: string | null;
  note: string;
}

export interface AgencyDiagnosticsQueryParams {
  agencyId: string;
  cursor?: string | null;
  employeeLimit?: number;
  clientLimit?: number;
}

export interface AgencyDiagnosticsResponse {
  success: boolean;
  data: AgencyDiagnosticsData;
}

export interface ReconcileAgencyRequest {
  agencyId: string;
  mode?: "step" | "reset_inventory";
  dryRun?: boolean;
  reason?: string;
}

export interface ReconcileAgencyData {
  agencyId: string;
  mode: "step" | "reset_inventory";
  dryRun: boolean;
  executed: boolean;
  leaseActive?: boolean;
  leaseUntil?: string | null;
  leaseSkipped?: boolean;
  inventory?: Record<string, unknown> | null;
  inventoryComplete?: boolean;
  inventoryReset?: boolean;
  previousInventory?: Record<string, unknown> | null;
  previousInventoryComplete?: boolean;
  appliedCatalogVersion?: number | null;
  pendingWorkCount?: number;
  erroredWorkCount?: number;
  budget?: { reads: number; writes: number } | null;
  result?: {
    processed: number;
    reads: number;
    writes: number;
    hasMore: boolean;
  };
  auditLogId?: string;
}

export interface ReconcileAgencyResponse {
  success: boolean;
  data: ReconcileAgencyData;
}

export interface ParsedTrainingPolicyApiError {
  status?: number;
  code?: string;
  message: string;
  currentRevision?: number;
  leaseUntil?: string | null;
}

export function parseTrainingPolicyApiError(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): ParsedTrainingPolicyApiError {
  if (typeof error === "object" && error !== null) {
    const errObj = error as {
      status?: number;
      data?: {
        code?: string;
        error?: string;
        message?: string;
        currentRevision?: number;
        leaseUntil?: string | null;
      } | string;
      message?: string;
    };
    const data = errObj.data;
    if (typeof data === "object" && data !== null) {
      return {
        status: errObj.status,
        code: data.code,
        message: data.error || data.message || errObj.message || fallback,
        currentRevision:
          typeof data.currentRevision === "number"
            ? data.currentRevision
            : undefined,
        leaseUntil: data.leaseUntil ?? null,
      };
    }
    if (typeof data === "string" && data.trim()) {
      return { status: errObj.status, message: data };
    }
    if (typeof errObj.message === "string" && errObj.message.trim()) {
      return { status: errObj.status, message: errObj.message };
    }
  }
  return { message: fallback };
}

export const superAdminTrainingPoliciesApi = createApi({
  reducerPath: "superAdminTrainingPoliciesApi",
  baseQuery: customBaseQuery,
  tagTypes: [
    "TrainingPolicyCatalog",
    "TrainingPolicyVersion",
    "TrainingOversightAgencies",
    "TrainingAgencyDiagnostics",
  ],
  keepUnusedDataFor: 300,
  endpoints: (builder) => ({
    getPlatformCatalog: builder.query<
      PlatformCatalogResponse,
      { historyLimit?: number } | void
    >({
      query: (params) => ({
        url: "/superAdminCompliance/training-policies/catalog",
        method: "GET",
        params:
          params && params.historyLimit
            ? { historyLimit: params.historyLimit }
            : undefined,
        requiresAuth: true,
      }),
      providesTags: ["TrainingPolicyCatalog"],
    }),
    getCatalogVersion: builder.query<CatalogVersionResponse, number>({
      query: (version) => ({
        url: `/superAdminCompliance/training-policies/versions/${version}`,
        method: "GET",
        requiresAuth: true,
      }),
      providesTags: (_result, _error, version) => [
        { type: "TrainingPolicyVersion", id: version },
      ],
    }),
    saveCatalogDraft: builder.mutation<
      SaveCatalogDraftResponse,
      SaveCatalogDraftRequest
    >({
      query: (data) => ({
        url: "/superAdminCompliance/training-policies/draft",
        method: "PUT",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["TrainingPolicyCatalog"],
    }),
    previewCatalogDraft: builder.mutation<CatalogDraftPreviewResponse, void>({
      query: () => ({
        url: "/superAdminCompliance/training-policies/draft/preview",
        method: "POST",
        data: {},
        requiresAuth: true,
      }),
    }),
    publishCatalog: builder.mutation<
      PublishCatalogResponse,
      PublishCatalogRequest
    >({
      query: (data) => ({
        url: "/superAdminCompliance/training-policies/publish",
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: [
        "TrainingPolicyCatalog",
        "TrainingPolicyVersion",
        "TrainingOversightAgencies",
      ],
    }),
    getOversightAgencies: builder.query<
      OversightAgenciesResponse,
      OversightAgenciesQueryParams | void
    >({
      query: (params) => {
        const cleanParams: Record<string, string | number> = {};
        if (params?.limit) cleanParams.limit = params.limit;
        if (params?.cursor) cleanParams.cursor = params.cursor;
        if (params?.search?.trim()) cleanParams.search = params.search.trim();
        if (params?.agencyId?.trim()) cleanParams.agencyId = params.agencyId.trim();
        return {
          url: "/superAdminCompliance/training-policies/oversight/agencies",
          method: "GET",
          params: Object.keys(cleanParams).length ? cleanParams : undefined,
          requiresAuth: true,
        };
      },
      providesTags: ["TrainingOversightAgencies"],
    }),
    getAgencyDiagnostics: builder.query<
      AgencyDiagnosticsResponse,
      AgencyDiagnosticsQueryParams
    >({
      query: ({ agencyId, cursor, employeeLimit, clientLimit }) => {
        const params: Record<string, string | number> = {};
        if (cursor) params.cursor = cursor;
        if (employeeLimit) params.employeeLimit = employeeLimit;
        if (clientLimit) params.clientLimit = clientLimit;
        return {
          url: `/superAdminCompliance/training-policies/oversight/agencies/${encodeURIComponent(agencyId)}/diagnostics`,
          method: "GET",
          params: Object.keys(params).length ? params : undefined,
          requiresAuth: true,
        };
      },
      providesTags: (_result, _error, { agencyId }) => [
        { type: "TrainingAgencyDiagnostics", id: agencyId },
      ],
    }),
    triggerAgencyReconcile: builder.mutation<
      ReconcileAgencyResponse,
      ReconcileAgencyRequest
    >({
      query: ({ agencyId, mode = "step", dryRun = false, reason }) => ({
        url: `/superAdminCompliance/training-policies/oversight/agencies/${encodeURIComponent(agencyId)}/reconcile`,
        method: "POST",
        data: {
          mode,
          dryRun,
          ...(reason?.trim() ? { reason: reason.trim() } : {}),
        },
        requiresAuth: true,
      }),
      invalidatesTags: (_result, _error, { agencyId, dryRun }) =>
        dryRun
          ? []
          : [
              "TrainingOversightAgencies",
              { type: "TrainingAgencyDiagnostics", id: agencyId },
            ],
    }),
  }),
});

export const {
  useGetPlatformCatalogQuery,
  useGetCatalogVersionQuery,
  useSaveCatalogDraftMutation,
  usePreviewCatalogDraftMutation,
  usePublishCatalogMutation,
  useGetOversightAgenciesQuery,
  useGetAgencyDiagnosticsQuery,
  useTriggerAgencyReconcileMutation,
} = superAdminTrainingPoliciesApi;
