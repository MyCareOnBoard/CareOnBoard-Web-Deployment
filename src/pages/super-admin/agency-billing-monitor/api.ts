import { createApi } from "@reduxjs/toolkit/query/react";
import { customBaseQuery } from "@/lib/baseQuery";

export type BillingPlanCode = "basic" | "pro" | "enterprise" | (string & {});

export type BillingSubscriptionStatus =
  | "active"
  | "cancelled"
  | "expired"
  | "expiring_soon"
  | (string & {});

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BillingMonitorAgency {
  agencyId: string;
  agencyName: string;
  logo?: string;
  plan?: BillingPlanCode;
  dspCount?: number;
  clientsCount?: number;
  subscriptionStart?: string; // ISO
  subscriptionEnd?: string; // ISO
  // Some backends return `expiryDate`/`dsp`/`clients`.
  expiryDate?: string; // ISO
  dsp?: number;
  clients?: number;
  status?: BillingSubscriptionStatus;
  sendNotification?: boolean;
}

export interface BillingMonitorAgencyRaw {
  agencyId: string;
  agencyName: string;
  logo?: string;
  plan?: BillingPlanCode;
  subscriptionStart?: string;
  startDate?: string;
  subscriptionStartDate?: string;
  subscriptionEnd?: string;
  sendNotification?: boolean;
  dspCount?: number;
  clientsCount?: number;
  expiryDate?: string;
  dsp?: number;
  clients?: number;
  status?: BillingSubscriptionStatus;
}

export interface BillingMonitorAgenciesResponse {
  success: boolean;
  data: BillingMonitorAgency[];
  pagination: Pagination;
}

export interface BillingMonitorAgenciesResponseRaw {
  success: boolean;
  data: BillingMonitorAgencyRaw[];
  pagination: Pagination;
}

export interface BillingMonitorHistoryItem {
  id: string;
  agencyId?: string;
  agencyName: string;
  before?: BillingPlanCode;
  after?: BillingPlanCode;
  activityDate?: string; // ISO
  createdAt?: string; // ISO
  action?: string;
}

export interface BillingMonitorHistoryResponse {
  success: boolean;
  data: BillingMonitorHistoryItem[];
  pagination: Pagination;
}

export interface BillingMonitorStatsResponse {
  success: boolean;
  data: unknown;
}

export interface AgencyBillingInfo {
  agencyId?: string;
  agencyName?: string;
  plan?: BillingPlanCode;
  subscriptionStart?: string; // ISO
  subscriptionEnd?: string; // ISO
  expiryDate?: string; // ISO
  status?: BillingSubscriptionStatus;
  sendNotification?: boolean;
}

export interface AgencyBillingInfoResponse {
  success: boolean;
  data?: AgencyBillingInfo;
  billing?: AgencyBillingInfo;
}

export interface ListBillingMonitorAgenciesParams {
  page?: number;
  limit?: number;
  search?: string;
  plan?: string;
  status?: BillingSubscriptionStatus;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface ListBillingMonitorHistoryParams {
  page?: number;
  limit?: number;
  search?: string;
  plan?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface UpsertBillingPlanRequest {
  plan: BillingPlanCode;
  subscriptionStart: string; // ISO
  subscriptionEnd: string; // ISO
  sendNotification: boolean;
}

export interface CancelAgencySubscriptionResponse {
  success: boolean;
  message?: string;
  data?: UpsertBillingPlanResult;
}

export interface UpdateAgencyBillingStatusRequest {
	status: BillingSubscriptionStatus;
	sendNotification?: boolean;
}

export interface UpsertBillingPlanResponse {
  success: boolean;
  message?: string;
  data?: UpsertBillingPlanResult;
}

export interface UpsertBillingPlanResult {
  agencyId: string;
  agencyName?: string;
  plan?: BillingPlanCode;
  subscriptionStart?: string;
  subscriptionEnd?: string;
  expiryDate?: string;
  status?: BillingSubscriptionStatus;
}

export interface EmployeesListResponse {
  success: boolean;
  count: number;
  total: number;
  employees: unknown[];
}

export interface ClientsListResponse {
  success: boolean;
  count: number;
  total: number;
  clients: unknown[];
}

export type ReferralProgramMode = "pilot" | "open";

export interface ReferralConfig {
  programMode: ReferralProgramMode;
  defaultReferrerMonths: number;
  defaultReferredMonths: number;
  defaultHoldDays: number;
  annualCapMonths: number;
  ytdTaxThresholdCents: number;
  defaultMonthValueCents: number;
}

export interface ReferralSummary {
  total: number;
  attributed: number;
  pendingHold: number;
  qualified: number;
  rewarded: number;
  voided: number;
  flagged: number;
}

export type ReferralQueueStatus =
  | "attributed"
  | "pending_hold"
  | "qualified"
  | "rewarded"
  | "voided"
  | "flagged"
  | (string & {});

export interface ReferralQueueItem {
  id: string;
  referringAgencyId: string;
  referringAgencyName: string;
  referredAgencyId: string;
  referredAgencyName: string;
  code: string;
  status: ReferralQueueStatus;
  flagged?: boolean;
  ytdTaxAlert?: boolean;
  attributedAt?: string;
  releaseAt?: string;
  qualifiedAt?: string;
  rewardedAt?: string;
  voidedAt?: string;
  voidReason?: string;
}

export interface ReferralQueueResponse {
  success: boolean;
  config: ReferralConfig;
  summary: ReferralSummary;
  data: ReferralQueueItem[];
  pagination: Pagination;
}

export interface ReferralWallet {
  agencyId: string;
  pilotEnabled: boolean;
  programMode: ReferralProgramMode;
  enabled: boolean;
  activeCode: string | null;
  pendingMonths: number;
  availableMonths: number;
  appliedMonths: number;
  lifetimeEarnedMonths: number;
  ytdYear: number;
  ytdEarnedMonths: number;
  ytdCreditValueCents: number;
  annualCapMonths: number;
  ytdTaxThresholdCents: number;
  ytdTaxAlert: boolean;
  referralsCount: number;
}

export interface ReferralWalletResponse {
  success: boolean;
  data: ReferralWallet;
}

export interface ApplyReferralCreditResponse {
  success: boolean;
  message: string;
  data: {
    agencyId: string;
    monthsApplied: number;
    subscriptionStart?: string;
    subscriptionEnd?: string;
    availableMonthsRemaining: number;
    billingHistoryId?: string;
    ledgerEntryId?: string;
  };
}

export interface UpdateReferralConfigRequest {
  programMode?: ReferralProgramMode;
  defaultHoldDays?: number;
  annualCapMonths?: number;
}

export const billingMonitorApi = createApi({
  reducerPath: "billingMonitorApi",
  baseQuery: customBaseQuery,
  tagTypes: ["BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats", "BillingMonitorReferrals"],
  keepUnusedDataFor: 300,
  endpoints: (builder) => ({
    getBillingMonitorAgencies: builder.query<
      BillingMonitorAgenciesResponse,
      ListBillingMonitorAgenciesParams
    >({
      query: (params) => ({
        url: "/billingMonitor/agencies",
        method: "GET",
        params,
        requiresAuth: true,
      }),
      transformResponse: (response: BillingMonitorAgenciesResponseRaw): BillingMonitorAgenciesResponse => {
        const normalized = (response?.data ?? []).map((a) => {
          const subscriptionEnd = a.subscriptionEnd ?? a.expiryDate;
          const subscriptionStart = a.subscriptionStart ?? a.startDate ?? a.subscriptionStartDate;
          const dspCount = a.dspCount ?? a.dsp;
          const clientsCount = a.clientsCount ?? a.clients;

          return {
            ...a,
            subscriptionStart,
            subscriptionEnd,
            dspCount,
            clientsCount,
          } as BillingMonitorAgency;
        });

        return {
          ...response,
          data: normalized,
        };
      },
      providesTags: ["BillingMonitorAgencies"],
    }),

    getBillingMonitorHistory: builder.query<
      BillingMonitorHistoryResponse,
      ListBillingMonitorHistoryParams
    >({
      query: (params) => ({
        url: "/billingMonitor/history",
        method: "GET",
        params,
        requiresAuth: true,
      }),
      providesTags: ["BillingMonitorHistory"],
    }),

    getAgencyBillingMonitorHistory: builder.query<
      BillingMonitorHistoryResponse,
      { agencyId: string } & ListBillingMonitorHistoryParams
    >({
      query: ({ agencyId, ...params }) => ({
        url: `/billingMonitor/agencies/${agencyId}/history`,
        method: "GET",
        params,
        requiresAuth: true,
      }),
      providesTags: ["BillingMonitorHistory"],
    }),

    getBillingMonitorStats: builder.query<BillingMonitorStatsResponse, void>({
      query: () => ({
        url: "/billingMonitor/stats",
        method: "GET",
        requiresAuth: true,
      }),
      providesTags: ["BillingMonitorStats"],
    }),

    getAgencyBillingInfo: builder.query<AgencyBillingInfo, { agencyId: string }>({
      query: ({ agencyId }) => ({
        url: `/billingMonitor/agencies/${agencyId}/billing`,
        method: "GET",
        requiresAuth: true,
      }),
      transformResponse: (response: AgencyBillingInfoResponse) => {
        return response?.data ?? response?.billing ?? {};
      },
      providesTags: ["BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats"],
    }),

    upsertAgencyBillingPlan: builder.mutation<
      UpsertBillingPlanResponse,
      { agencyId: string; data: UpsertBillingPlanRequest }
    >({
      query: ({ agencyId, data }) => ({
        url: `/billingMonitor/agencies/${agencyId}/billing`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats"],
    }),

    updateAgencyBillingStatus: builder.mutation<
      UpsertBillingPlanResponse,
      { agencyId: string; data: UpdateAgencyBillingStatusRequest }
    >({
      query: ({ agencyId, data }) => ({
        url: `/billingMonitor/agencies/${agencyId}/billing`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats"],
    }),

    cancelAgencySubscription: builder.mutation<
      CancelAgencySubscriptionResponse,
      { agencyId: string }
    >({
      query: ({ agencyId }) => ({
        url: `/billingMonitor/agencies/${agencyId}/cancel-subscription`,
        method: "POST",
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats"],
    }),

    getAgencyDspCount: builder.query<number, { agencyId: string }>({
      query: ({ agencyId }) => ({
        url: "/employees/",
        method: "GET",
        params: {
          agencyId,
          limit: 1,
          page: 1,
        },
        requiresAuth: true,
      }),
      transformResponse: (response: EmployeesListResponse) => {
        return typeof response?.total === "number"
          ? response.total
          : typeof response?.count === "number"
            ? response.count
            : 0;
      },
    }),

    getAgencyClientCount: builder.query<number, { agencyId: string }>({
      query: ({ agencyId }) => ({
        url: "/clients",
        method: "GET",
        params: {
          agencyId,
          limit: 1,
        },
        requiresAuth: true,
      }),
      transformResponse: (response: ClientsListResponse) => {
        return typeof response?.total === "number"
          ? response.total
          : typeof response?.count === "number"
            ? response.count
            : 0;
      },
    }),

    getReferralQueue: builder.query<
      ReferralQueueResponse,
      { status?: string; search?: string; page?: number; limit?: number }
    >({
      query: (params) => ({
        url: "/billingMonitor/referrals",
        method: "GET",
        params,
        requiresAuth: true,
      }),
      providesTags: ["BillingMonitorReferrals"],
    }),

    getAgencyReferralWallet: builder.query<
      ReferralWallet,
      { agencyId: string }
    >({
      query: ({ agencyId }) => ({
        url: `/billingMonitor/agencies/${agencyId}/referral-wallet`,
        method: "GET",
        requiresAuth: true,
      }),
      transformResponse: (response: ReferralWalletResponse) => response?.data ?? ({} as ReferralWallet),
      providesTags: ["BillingMonitorReferrals"],
    }),

    qualifyReferral: builder.mutation<
      { success: boolean },
      { referredAgencyId: string; data: { paidAt?: string; estimatedValueCents?: number; fraudOverrideReason?: string; note?: string } }
    >({
      query: ({ referredAgencyId, data }) => ({
        url: `/billingMonitor/referrals/${referredAgencyId}/qualify`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals"],
    }),

    releaseReferral: builder.mutation<
      { success: boolean; released?: number; status?: string; referredAgencyId?: string },
      { referredAgencyId: string; data: { force?: boolean; note?: string } }
    >({
      query: ({ referredAgencyId, data }) => ({
        url: `/billingMonitor/referrals/${referredAgencyId}/release`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals"],
    }),

    voidReferral: builder.mutation<
      { success: boolean },
      { referredAgencyId: string; data: { reason: string } }
    >({
      query: ({ referredAgencyId, data }) => ({
        url: `/billingMonitor/referrals/${referredAgencyId}/void`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals"],
    }),

    applyReferralCredit: builder.mutation<
      ApplyReferralCreditResponse,
      { agencyId: string; data: { months?: number; sendNotification?: boolean; note?: string; idempotencyKey?: string } }
    >({
      query: ({ agencyId, data }) => ({
        url: `/billingMonitor/agencies/${agencyId}/apply-referral-credit`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals", "BillingMonitorAgencies", "BillingMonitorHistory", "BillingMonitorStats"],
    }),

    togglePilotAccess: builder.mutation<
      { success: boolean },
      { agencyId: string; data: { enabled: boolean } }
    >({
      query: ({ agencyId, data }) => ({
        url: `/billingMonitor/referrals/pilot/${agencyId}`,
        method: "POST",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals"],
    }),

    updateReferralConfig: builder.mutation<
      { success: boolean },
      UpdateReferralConfigRequest
    >({
      query: (data) => ({
        url: "/billingMonitor/referrals/config",
        method: "PATCH",
        data,
        requiresAuth: true,
      }),
      invalidatesTags: ["BillingMonitorReferrals"],
    }),
  }),
});

export const {
  useGetBillingMonitorAgenciesQuery,
  useGetBillingMonitorHistoryQuery,
  useGetAgencyBillingMonitorHistoryQuery,
  useGetBillingMonitorStatsQuery,
  useGetAgencyBillingInfoQuery,
  useLazyGetAgencyBillingInfoQuery,
  useUpsertAgencyBillingPlanMutation,
  useUpdateAgencyBillingStatusMutation,
  useCancelAgencySubscriptionMutation,
  useGetAgencyDspCountQuery,
  useGetAgencyClientCountQuery,
  useGetReferralQueueQuery,
  useGetAgencyReferralWalletQuery,
  useQualifyReferralMutation,
  useReleaseReferralMutation,
  useVoidReferralMutation,
  useApplyReferralCreditMutation,
  useTogglePilotAccessMutation,
  useUpdateReferralConfigMutation,
} = billingMonitorApi;
