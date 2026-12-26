import { createApi } from "@reduxjs/toolkit/query/react";
import { customBaseQuery } from "@/lib/baseQuery";

export type AgencyReferralProgramMode = "pilot" | "open";

export type AgencyReferralStatus = "attributed" | "pending_hold" | "qualified" | "rewarded" | "voided";

export type AgencyReferralConfig = {
  referrerMonths: number;
  referredMonths: number;
  holdDays: number;
  annualCapMonths: number;
};

export type AgencyReferralWallet = {
  agencyId: string;
  pilotEnabled: boolean;
  activeCode: string | null;
  pendingMonths: number;
  availableMonths: number;
  appliedMonths: number;
  lifetimeEarnedMonths: number;
  ytdYear: number;
  ytdEarnedMonths: number;
  ytdCreditValueCents: number;
  annualCapMonths: number;
  annualCapRemainingMonths: number;
  referralsCount: {
    total: number;
    pending: number;
    qualified: number;
    voided: number;
  };
};

export type AgencyReferralRow = {
  referredAgencyId: string;
  referredAgencyName: string;
  status: AgencyReferralStatus;
  rewardMonths: number;
  createdAt: string;
  paidConfirmedAt?: string | null;
  releaseAt?: string | null;
  qualifiedAt?: string | null;
};

export type AgencyReferralSummary = {
  success: boolean;
  enabled: boolean;
  programMode: AgencyReferralProgramMode;
  code: string | null;
  shareUrl: string | null;
  config: AgencyReferralConfig;
  wallet: AgencyReferralWallet | null;
  referrals: AgencyReferralRow[];
};

export type RotateAgencyReferralCodeResponse = {
  success: boolean;
  code: string;
  shareUrl: string;
};

export const agencyReferralsApi = createApi({
  reducerPath: "agencyReferralsApi",
  baseQuery: customBaseQuery,
  tagTypes: ["AgencyReferrals"],
  endpoints: (builder) => ({
    getAgencyReferralSummary: builder.query<AgencyReferralSummary, void>({
      query: () => ({
        url: "/agencyReferrals/summary",
        method: "GET",
        requiresAuth: true,
      }),
      providesTags: ["AgencyReferrals"],
    }),
    rotateAgencyReferralCode: builder.mutation<RotateAgencyReferralCodeResponse, void>({
      query: () => ({
        url: "/agencyReferrals/code/rotate",
        method: "POST",
        requiresAuth: true,
      }),
      invalidatesTags: ["AgencyReferrals"],
    }),
  }),
});

export const {
  useGetAgencyReferralSummaryQuery,
  useRotateAgencyReferralCodeMutation,
} = agencyReferralsApi;
