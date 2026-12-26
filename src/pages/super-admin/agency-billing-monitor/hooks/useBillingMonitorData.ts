import { useMemo } from "react";
import { useDebounce } from "@/hooks/useDebounce";
import {
	useGetBillingMonitorAgenciesQuery,
	useGetBillingMonitorHistoryQuery,
	useGetReferralQueueQuery,
	type BillingMonitorAgency,
	type ReferralQueueItem,
	type ReferralConfig,
	type ReferralSummary,
	type Pagination,
} from "@/pages/super-admin/agency-billing-monitor/api";
import type { BillingStatusTab } from "@/pages/super-admin/agency-billing-monitor/types";

type Params = {
	view: "monitor" | "history" | "referrals";
	statusTab: BillingStatusTab;
	search: string;
	referralSearch: string;
	pilotAgencySearch?: string;
	planFilter: string;
	monitorPage: number;
	historyPage: number;
	referralPage: number;
	referralStatusFilter: string;
	limit: number;
	sortBy: string;
	sortOrder: "asc" | "desc";
};

export function useBillingMonitorData({
	view,
	statusTab,
	search,
	referralSearch,
	pilotAgencySearch = "",
	planFilter,
	monitorPage,
	historyPage,
	referralPage,
	referralStatusFilter,
	limit,
	sortBy,
	sortOrder,
}: Params) {
	const debouncedReferralSearch = useDebounce(referralSearch, 300);
	const debouncedPilotAgencySearch = useDebounce(pilotAgencySearch, 300).trim();
	const normalizedSearch = search.trim() ? search : undefined;
	const normalizedReferralSearch = debouncedReferralSearch.trim()
		? debouncedReferralSearch.trim()
		: undefined;

	const baseAgencyParams = useMemo(
		() => ({
			page: monitorPage,
			limit,
			search: normalizedSearch,
			plan: planFilter === "all" ? undefined : planFilter,
			sortBy,
			sortOrder,
		}),
		[limit, monitorPage, planFilter, normalizedSearch, sortBy, sortOrder]
	);

	const agenciesQuery = useGetBillingMonitorAgenciesQuery(baseAgencyParams, {
		skip: view !== "monitor",
	});

	const agenciesLoading = agenciesQuery.isLoading;
	const agenciesFetching = agenciesQuery.isFetching;
	const agenciesError = agenciesQuery.error;

	const agenciesResponse = useMemo(() => {
		const response = agenciesQuery.data;
		const all = response?.data ?? [];
		const filtered = all.filter((agency) => {
			const status = agency.status;
			if (!status) return true;
			if (statusTab === "active") {
				return status === "active" || status === "expiring_soon";
			}
			return status === "cancelled" || status === "expired";
		});

		return {
			data: filtered,
			pagination: response?.pagination,
		};
	}, [agenciesQuery.data, statusTab]);

	const refetchAgencies = () => {
		if (view === "monitor") {
			agenciesQuery.refetch();
		}
	};

	const {
		data: historyResponse,
		isLoading: historyLoading,
		isFetching: historyFetching,
		error: historyError,
	} = useGetBillingMonitorHistoryQuery(
		{
			page: historyPage,
			limit,
			search: normalizedSearch,
			plan: planFilter === "all" ? undefined : planFilter,
			sortBy,
			sortOrder,
		},
		{ skip: view !== "history" },
	);

	const pilotAgenciesQuery = useGetBillingMonitorAgenciesQuery(
		{
			page: 1,
			limit: 100,
			...(debouncedPilotAgencySearch ? { search: debouncedPilotAgencySearch } : {}),
		},
		{ skip: view !== "referrals" },
	);

	const agencies: BillingMonitorAgency[] = agenciesResponse?.data ?? [];
	const agenciesPagination = agenciesResponse?.pagination;
	const historyItems = historyResponse?.data ?? [];
	const historyPagination = historyResponse?.pagination;

	const referralQuery = useGetReferralQueueQuery(
		{
			status: referralStatusFilter === "all" ? undefined : referralStatusFilter,
			search: normalizedReferralSearch,
			page: referralPage,
			limit,
		},
		{ skip: view !== "referrals" },
	);

	const referralItems: ReferralQueueItem[] = referralQuery.data?.data ?? [];
	const referralConfig: ReferralConfig | undefined = referralQuery.data?.config;
	const referralSummary: ReferralSummary | undefined = referralQuery.data?.summary;
	const referralPagination: Pagination | undefined = referralQuery.data?.pagination;

	const pilotAgencies = useMemo(() => {
		const map = new Map<string, BillingMonitorAgency>();
		for (const agency of pilotAgenciesQuery.data?.data ?? []) {
			if (agency.agencyId) {
				map.set(agency.agencyId, agency);
			}
		}
		for (const item of referralItems) {
			if (item.referringAgencyId && !map.has(item.referringAgencyId)) {
				map.set(item.referringAgencyId, {
					agencyId: item.referringAgencyId,
					agencyName: item.referringAgencyName || item.referringAgencyId,
				});
			}
			if (item.referredAgencyId && !map.has(item.referredAgencyId)) {
				map.set(item.referredAgencyId, {
					agencyId: item.referredAgencyId,
					agencyName: item.referredAgencyName || item.referredAgencyId,
				});
			}
		}
		return Array.from(map.values());
	}, [pilotAgenciesQuery.data?.data, referralItems]);

	return {
		agencies,
		pilotAgencies,
		agenciesResponse,
		agenciesPagination,
		agenciesLoading,
		agenciesFetching,
		agenciesError,
		refetchAgencies,
		historyItems,
		historyPagination,
		historyLoading,
		historyFetching,
		historyError,
		referralItems,
		referralConfig,
		referralSummary,
		referralPagination,
		referralLoading: referralQuery.isLoading,
		referralFetching: referralQuery.isFetching,
		referralError: referralQuery.error,
		refetchReferrals: () => referralQuery.refetch(),
	};
}
