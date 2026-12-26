import {createApi} from '@reduxjs/toolkit/query/react';
import {customBaseQuery} from '@/lib/baseQuery';

interface GetEmployeesNonPaginatedResponseItem { fullName: string; email: string; id: string; }
export interface TrainingCertificateSummary {
    id: string;
    fileName: string;
    completedOnDate: string;
    printedExpiryDate: string | null;
}

export type TrainingQueueBucket = 'awaiting_review' | 'overdue' | 'expired' | 'due_soon' | 'changes_requested';
export type TrainingPolicyScopeFilter = 'all' | 'platform' | 'agency';
export type StaffStatusFilter = 'all' | 'needs_attention' | 'missing_hire_date';
export type AgencyTrainingProgramScope = 'ddd' | 'hha' | 'all';
export type AgencyTrainingRuleStatus = 'active' | 'paused' | 'archived';
export type EvidenceOptionKind = 'training_certificate' | 'employee_document';

export type TrainingDeadlineConfig =
    | { type: 'before_work' }
    | { type: 'days_from_hire'; days: number };

export interface TrainingData {
    policyProgram?: 'ddd' | 'hha' | null;
    policyContextState?: 'current' | 'updating' | 'unsupported';
    policyScope?: 'platform' | 'agency';
    agencyRuleId?: string | null;
    agencyRuleRevision?: number | null;
    courseSource?: 'CDS' | 'BC' | 'PDT' | null;
    applicabilityMode?: string | null;
    renewalMonths?: number | null;
    deadlineType?: 'before_work' | 'days_from_hire' | null;
    deadlineDays?: number | null;
    policySource?: string | null;
    evidenceCriteria?: string | null;
    policyVersion?: number;
    requirementId?: string;
    reviewRevision?: number;
    reviewState?: string;
    reviewReason?: string | null;
    validityState?: string;
    deadlineState?: string;
    applicabilityState?: string;
    reasonCode?: string;
    dueDateKey?: string | null;
    effectiveExpiryDateKey?: string | null;
    renewalOpensDateKey?: string | null;
    acceptedCertificate?: TrainingCertificateSummary | null;
    latestCertificate?: TrainingCertificateSummary | null;
    evidenceStatus?: 'accepted' | 'legacy' | 'needs_review' | 'not_applicable';
    id?: string;
    name: string;
    timeFrame: string;
    assignedDsp: string;
    trainingType: string;
    completedAt: string | null;
    status: string;
    approved: boolean;
    source?: 'manual' | 'policy';
    requiresCertificate?: boolean;
    certificateId?: string | null;
    certificateName?: string | null;
    /** ISO time the training was assigned. */
    createdAt?: string | null;
}

export interface TrainingStaff {
    id: string;
    fullName: string;
    profilePictureUrl: string;
    status: string;
    assignedCount: number;
    requiredCount?: number;
    completedCount?: number;
    awaitingReviewCount?: number;
    overdueCount?: number;
    expiredCount?: number;
    missingHireDate?: boolean;
}
export interface TrainingStaffPage { items: TrainingStaff[]; nextCursor: string | null; }
export interface TrainingSummary {
    assigned: number;
    manualCompleted: number;
    policyAwaitingReview: number;
    policyAccepted: number;
    policyAssessmentComplete?: boolean;
    policyPendingAssignmentCount?: number;
}
export interface TrainingPage {
    evaluatedAt?: string;
    items: TrainingData[];
    nextCursor: string | null;
    summary: TrainingSummary | null;
    localDate: string | null;
}
export interface TrainingStaffQuery {
    scopeKey?: string;
    workspace?: boolean;
    agencyId: string;
    search?: string;
    statusFilter?: StaffStatusFilter;
    limit?: number;
    cursor?: string;
    mode?: string;
}
export interface EmployeeTrainingQuery {
    scopeKey?: string;
    workspace?: boolean;
    employeeId?: string;
    agencyId?: string;
    limit?: number;
    cursor?: string;
    mode?: string;
}

export interface TrainingReviewQueueCounts {
    awaitingReview: number;
    overdue: number;
    expired: number;
    dueSoon: number;
    changesRequested: number;
}
export interface TrainingReviewQueueItem extends TrainingData {
    id: string;
    trainingId: string;
    agencyId: string;
    employeeId: string;
    employeeName: string;
    employeeRole: string;
    employeeStatus: string;
    employeeProfilePictureUrl: string;
    latestCertificateId?: string | null;
    updatedAt?: string | null;
}
export interface TrainingReviewQueueResponse {
    bucket: TrainingQueueBucket;
    items: TrainingReviewQueueItem[];
    nextCursor: string | null;
    counts: TrainingReviewQueueCounts | null;
    countsApproximate?: boolean;
    localDate: string | null;
    timezoneInvalid?: boolean;
}
export interface TrainingReviewQueueQuery {
    scopeKey?: string;
    agencyId?: string;
    bucket?: TrainingQueueBucket;
    policyScope?: TrainingPolicyScopeFilter;
    mode?: string;
    requirementId?: string;
    employeeId?: string;
    limit?: number;
    cursor?: string;
    includeCounts?: boolean;
}

export interface TrainingReadinessResponse {
    agencyId: string;
    timezone: { value: string | null; valid: boolean };
    monitoring: { state: 'active' | 'baselining' | 'paused' | 'disabled'; enabled: boolean; canEnable: boolean };
    automation: {
        inventoryComplete: boolean;
        appliedCatalogVersion: number;
        activeCatalogVersion: number;
        pendingWorkCount: number;
        erroredWorkCount: number;
    };
    blockers: {
        missingHireDateCount: number;
        missingHireDateSample: { id: string; fullName: string }[];
        unansweredCprServiceRowCount: number;
        unansweredCprClientSample: { clientId: string; clientName: string; unansweredRows: number }[];
        scanTruncated: boolean;
    };
}
export interface TrainingReadinessQuery {
    scopeKey?: string;
    agencyId?: string;
    mode?: string;
}

export interface PlatformCatalogProgramConfig {
    enabled: boolean;
    label: string;
    policySource?: string | null;
    evidenceCriteria?: string | null;
    deadline: TrainingDeadlineConfig;
    renewalMonths: number | null;
    renewalWindowDays: number;
}
export interface PlatformCatalogRequirement {
    id: string;
    label: string;
    courseSource: 'CDS' | 'BC' | 'PDT' | string;
    applicabilityMode: 'always' | 'cpr_service' | string;
    systemLocked: boolean;
    minAcceptedPolicyVersion: number;
    programs: Partial<Record<'ddd' | 'hha', PlatformCatalogProgramConfig>>;
}
export interface PlatformCatalogView {
    version: number;
    publishedAt: string | null;
    locked: true;
    requirements: PlatformCatalogRequirement[];
}
export interface AgencyTrainingRule {
    ruleId: string;
    agencyId: string;
    requirementId: string;
    policyScope: 'agency';
    label: string;
    description: string;
    evidenceCriteria: string;
    programScope: AgencyTrainingProgramScope;
    deadline: TrainingDeadlineConfig;
    renewalMonths: number | null;
    renewalWindowDays: number;
    enforceInAssignmentChecks: boolean;
    status: AgencyTrainingRuleStatus;
    revision: number;
    minAcceptedRevision: number;
    canEdit: boolean;
    createdAt: string | null;
    createdBy: string | null;
    updatedAt: string | null;
    updatedBy: string | null;
}
export interface AgencyTrainingPoliciesResponse {
    agencyId: string;
    platformCatalog: PlatformCatalogView;
    agencyRules: AgencyTrainingRule[];
    summaryRevision: number;
    activeRuleCount: number;
    ruleCount: number;
    maxRules: number;
    supportedClientTypes: ('ddd' | 'hha')[];
    allowedModes: ('ddd' | 'hha')[];
    canEdit: boolean;
    editableProgramScopes: AgencyTrainingProgramScope[];
}
export interface AgencyTrainingPoliciesQuery {
    scopeKey?: string;
    agencyId?: string;
    includeArchived?: boolean;
}
export interface CreateAgencyTrainingRuleRequest {
    agencyId?: string;
    expectedSummaryRevision: number;
    ruleId?: string;
    label: string;
    description?: string;
    evidenceCriteria?: string;
    programScope: AgencyTrainingProgramScope;
    deadline: TrainingDeadlineConfig;
    renewalMonths?: number | null;
    renewalWindowDays?: number;
    enforceInAssignmentChecks?: boolean;
}
export interface UpdateAgencyTrainingRuleRequest {
    ruleId: string;
    agencyId?: string;
    expectedRevision: number;
    label?: string;
    description?: string;
    evidenceCriteria?: string;
    programScope?: AgencyTrainingProgramScope;
    deadline?: TrainingDeadlineConfig;
    renewalMonths?: number | null;
    renewalWindowDays?: number;
    enforceInAssignmentChecks?: boolean;
    requireRecertification?: boolean;
}
export interface SetAgencyTrainingRuleStatusRequest {
    ruleId: string;
    agencyId?: string;
    expectedRevision: number;
    status: AgencyTrainingRuleStatus;
}
export interface AgencyTrainingRuleMutationResponse {
    rule: AgencyTrainingRule;
    summaryRevision: number;
    ruleCount: number;
}

export interface EvidenceOptionItem {
    id: string;
    trainingId?: string;
    fileName: string | null;
    completedOnDate?: string | null;
    printedExpiryDate?: string | null;
    certificateId?: string | null;
    decision?: string | null;
    reason?: string | null;
    submittedAt?: string | null;
    reviewedAt?: string | null;
}
export interface EvidenceOptionsResponse {
    items: EvidenceOptionItem[];
    nextCursor: string | null;
}
export interface EvidenceOptionsQuery {
    trainingId: string;
    kind: EvidenceOptionKind;
    limit?: number;
    cursor?: string;
}

export type SourceEvidenceRef =
    | { kind: 'training_certificate'; trainingId: string; certificateId: string }
    | { kind: 'employee_document'; documentId: string };

export interface PolicyEvidenceLinkResponse {
    certificateId?: string;
    reviewRevision?: number;
}

export interface BatchCdsTranscriptItem {
    trainingId: string;
    completedOnDate: string;
    expectedReviewRevision: number;
}
export interface BatchCdsTranscriptRequest {
    agencyId?: string;
    employeeId: string;
    sourceEvidence: SourceEvidenceRef;
    items: BatchCdsTranscriptItem[];
    decision: 'accept' | 'link_only';
    requestId: string;
}
export interface BatchCdsTranscriptResultItem {
    trainingId: string;
    certificateId: string;
    reviewId: string | null;
    reviewRevision: number;
    decision: 'accept' | 'link_only';
    status: string;
}
export interface BatchCdsTranscriptResponse {
    batchCreditId: string;
    results: BatchCdsTranscriptResultItem[];
    alreadyProcessed: boolean;
}

export interface ParsedTrainingApiError {
    status?: number;
    code?: string;
    message?: string;
    staleTrainingIds?: string[];
}

export function parseTrainingApiError(cause: unknown): ParsedTrainingApiError {
    const err = cause as {
        status?: number;
        data?: { code?: string; error?: string; message?: string; staleTrainingIds?: string[] } | string;
    } | null;
    const data = typeof err?.data === 'object' && err?.data !== null ? err.data : undefined;
    return {
        status: err?.status,
        code: typeof data?.code === 'string' ? data.code : undefined,
        message: typeof data?.message === 'string'
            ? data.message
            : typeof data?.error === 'string'
                ? data.error
                : typeof err?.data === 'string'
                    ? err.data
                    : undefined,
        staleTrainingIds: Array.isArray(data?.staleTrainingIds) ? data.staleTrainingIds : undefined,
    };
}

export const employeeTrainingsApi = createApi({
    reducerPath: 'employeeTrainingsApi',
    baseQuery: customBaseQuery,
    tagTypes: ['TrainingStaff', 'EmployeeTrainings', 'TrainingQueue', 'TrainingReadiness', 'TrainingPolicies'],
    keepUnusedDataFor: 300,
    endpoints: builder => ({
        getEmployeesNonPaginated: builder.query<GetEmployeesNonPaginatedResponseItem[], string>({
            query: agencyId => ({url: `/employees/all?agencyId=${agencyId}`, method: 'GET', requiresAuth: true}),
        }),
        saveTraining: builder.mutation<void, {agencyId: string; trainingData: Pick<TrainingData, 'name' | 'timeFrame' | 'assignedDsp' | 'trainingType'>}>({
            query: ({trainingData, agencyId}) => ({url: '/agencies/trainings', method: 'POST', data: {...trainingData, agencyId}, requiresAuth: true}),
            invalidatesTags: (_result, _error, {trainingData}) => [
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'EmployeeTrainings', id: trainingData.assignedDsp},
                {type: 'TrainingQueue', id: 'LIST'},
            ],
        }),
        getTrainings: builder.query<TrainingStaffPage, TrainingStaffQuery>({
            query: ({scopeKey: _scopeKey, agencyId, statusFilter, ...params}) => ({
                url: '/agencies/trainings',
                method: 'GET',
                params: {
                    ...params,
                    agencyId,
                    ...(statusFilter && statusFilter !== 'all' ? {statusFilter} : {}),
                },
                requiresAuth: true,
            }),
            providesTags: [{type: 'TrainingStaff', id: 'LIST'}],
        }),
        getEmployeeTrainings: builder.query<TrainingPage, EmployeeTrainingQuery>({
            query: ({scopeKey: _scopeKey, ...params}) => ({url: '/employees/trainings', method: 'GET', params, requiresAuth: true}),
            providesTags: (_result, _error, {employeeId}) => [{type: 'EmployeeTrainings', id: employeeId ?? 'SELF'}],
        }),
        getTrainingReviewQueue: builder.query<TrainingReviewQueueResponse, TrainingReviewQueueQuery>({
            query: ({scopeKey: _scopeKey, includeCounts, ...params}) => ({
                url: '/agencies/trainings/review-queue',
                method: 'GET',
                params: {
                    ...params,
                    ...(typeof includeCounts === 'boolean' ? {includeCounts: String(includeCounts)} : {}),
                },
                requiresAuth: true,
            }),
            providesTags: [{type: 'TrainingQueue', id: 'LIST'}],
        }),
        getTrainingReadiness: builder.query<TrainingReadinessResponse, TrainingReadinessQuery>({
            query: ({scopeKey: _scopeKey, ...params}) => ({
                url: '/agencies/trainings/readiness',
                method: 'GET',
                params,
                requiresAuth: true,
            }),
            providesTags: [{type: 'TrainingReadiness', id: 'CURRENT'}],
        }),
        getAgencyTrainingPolicies: builder.query<AgencyTrainingPoliciesResponse, AgencyTrainingPoliciesQuery>({
            query: ({scopeKey: _scopeKey, includeArchived, ...params}) => ({
                url: '/agencies/training-policies',
                method: 'GET',
                params: {
                    ...params,
                    ...(typeof includeArchived === 'boolean' ? {includeArchived: String(includeArchived)} : {}),
                },
                requiresAuth: true,
            }),
            providesTags: [{type: 'TrainingPolicies', id: 'LIST'}],
        }),
        createAgencyTrainingRule: builder.mutation<AgencyTrainingRuleMutationResponse, CreateAgencyTrainingRuleRequest>({
            query: body => ({
                url: '/agencies/training-policies/rules',
                method: 'POST',
                data: body,
                requiresAuth: true,
            }),
            invalidatesTags: [
                {type: 'TrainingPolicies', id: 'LIST'},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingReadiness', id: 'CURRENT'},
            ],
        }),
        updateAgencyTrainingRule: builder.mutation<AgencyTrainingRuleMutationResponse, UpdateAgencyTrainingRuleRequest>({
            query: ({ruleId, ...body}) => ({
                url: `/agencies/training-policies/rules/${encodeURIComponent(ruleId)}`,
                method: 'PATCH',
                data: body,
                requiresAuth: true,
            }),
            invalidatesTags: [
                {type: 'TrainingPolicies', id: 'LIST'},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
                {type: 'TrainingReadiness', id: 'CURRENT'},
            ],
        }),
        setAgencyTrainingRuleStatus: builder.mutation<AgencyTrainingRuleMutationResponse, SetAgencyTrainingRuleStatusRequest>({
            query: ({ruleId, ...body}) => ({
                url: `/agencies/training-policies/rules/${encodeURIComponent(ruleId)}/status`,
                method: 'POST',
                data: body,
                requiresAuth: true,
            }),
            invalidatesTags: [
                {type: 'TrainingPolicies', id: 'LIST'},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
                {type: 'TrainingReadiness', id: 'CURRENT'},
            ],
        }),
        getEvidenceOptions: builder.query<EvidenceOptionsResponse, EvidenceOptionsQuery>({
            query: ({trainingId, kind, limit = 25, cursor}) => ({
                url: `/agencies/trainings/${encodeURIComponent(trainingId)}/evidence-options`,
                method: 'GET',
                params: {
                    kind,
                    limit,
                    ...(cursor ? {cursor} : {}),
                },
                requiresAuth: true,
            }),
        }),
        batchCreditCdsTranscript: builder.mutation<BatchCdsTranscriptResponse, BatchCdsTranscriptRequest>({
            query: body => ({
                url: '/agencies/trainings/batch-credit-transcript',
                method: 'POST',
                data: body,
                requiresAuth: true,
            }),
            invalidatesTags: (_result, _error, {employeeId}) => [
                {type: 'EmployeeTrainings', id: employeeId},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
            ],
        }),
        policyEvidence: builder.mutation<
            PolicyEvidenceLinkResponse | unknown,
            {trainingId: string; employeeId: string; action: 'review' | 'revoke-evidence' | 'link-evidence'; data: Record<string, unknown>}
        >({
            query: ({trainingId, action, data}) => ({
                url: '/agencies/trainings/' + encodeURIComponent(trainingId) + '/' + action,
                method: 'POST',
                data,
                requiresAuth: true,
            }),
            invalidatesTags: (_result, _error, {employeeId}) => [
                {type: 'EmployeeTrainings', id: employeeId},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
            ],
        }),
        approveTraining: builder.mutation<void, {agencyId: string; employeeId: string; trainingId: string; approved: boolean; certificateId?: string}>({
            query: ({trainingId, approved, certificateId}) => ({
                url: `/agencies/trainings/${encodeURIComponent(trainingId)}/approve`,
                method: 'PATCH',
                data: {approved, ...(certificateId ? {certificateId} : {})},
                requiresAuth: true,
            }),
            invalidatesTags: (_result, _error, {employeeId}) => [
                {type: 'EmployeeTrainings', id: employeeId},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
            ],
        }),
        deleteTraining: builder.mutation<void, {employeeId: string; trainingId: string}>({
            query: ({trainingId}) => ({
                url: `/agencies/trainings/${encodeURIComponent(trainingId)}`,
                method: 'DELETE',
                requiresAuth: true,
            }),
            invalidatesTags: (_result, _error, {employeeId}) => [
                {type: 'EmployeeTrainings', id: employeeId},
                {type: 'TrainingStaff', id: 'LIST'},
                {type: 'TrainingQueue', id: 'LIST'},
            ],
        }),
    }),
});

export const {
    useDeleteTrainingMutation,
    useGetEmployeesNonPaginatedQuery,
    useSaveTrainingMutation,
    useGetTrainingsQuery,
    useLazyGetEmployeeTrainingsQuery,
    useGetEmployeeTrainingsQuery,
    useGetTrainingReviewQueueQuery,
    useGetTrainingReadinessQuery,
    useGetAgencyTrainingPoliciesQuery,
    useCreateAgencyTrainingRuleMutation,
    useUpdateAgencyTrainingRuleMutation,
    useSetAgencyTrainingRuleStatusMutation,
    useLazyGetEvidenceOptionsQuery,
    useBatchCreditCdsTranscriptMutation,
    useApproveTrainingMutation,
    usePolicyEvidenceMutation,
} = employeeTrainingsApi;
