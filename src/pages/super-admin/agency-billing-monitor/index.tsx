import React, { useMemo, useState } from "react";
import {
	SuccessDialog,
	SuccessDialogContent,
} from "@/components/ui/success-dialog";
import { DeleteConfirmationModal } from "@/components/modals/DeleteConfirmationModal";
import {
	AgencyBillingPageHeader,
	AgencyBillingToolbar,
} from "@/pages/super-admin/agency-billing-monitor/components/AgencyBillingToolbar";
import { BillingPlanDialog } from "@/pages/super-admin/agency-billing-monitor/components/BillingPlanDialog";
import { HistoryList } from "@/pages/super-admin/agency-billing-monitor/components/HistoryList";
import { MonitorList } from "@/pages/super-admin/agency-billing-monitor/components/MonitorList";
import { ReferralsPanel } from "@/pages/super-admin/agency-billing-monitor/components/ReferralsPanel";
import { useAgencyBillingActions } from "@/pages/super-admin/agency-billing-monitor/hooks/useAgencyBillingActions";
import { useBillingMonitorData } from "@/pages/super-admin/agency-billing-monitor/hooks/useBillingMonitorData";
import type { BillingMonitorAgency } from "@/pages/super-admin/agency-billing-monitor/api";
import type { BillingStatusTab } from "@/pages/super-admin/agency-billing-monitor/types";
import { useAuth } from "@/utils/auth";

export default function AgencyBillingMonitorPage() {
	const { user } = useAuth();
	const [view, setView] = useState<"monitor" | "history" | "referrals">("monitor");
	const [search, setSearch] = useState("");
	const [referralSearch, setReferralSearch] = useState("");
	const [pilotAgencySearch, setPilotAgencySearch] = useState("");
	const [statusTab, setStatusTab] = useState<BillingStatusTab>("active");
	const [planFilter, setPlanFilter] = useState<string>("all");

	const rawAgencyScope =
		typeof user?.profile?.agencyScope === "string"
			? user.profile.agencyScope.trim().toLowerCase()
			: "";
	const hasScopedAgencyIds =
		Array.isArray(user?.profile?.agencyIds) && user.profile.agencyIds.length > 0;
	const isGlobalSuperAdmin = Boolean(
		user && (rawAgencyScope === "all" || (!rawAgencyScope && !hasScopedAgencyIds)),
	);

	const sortBy = "updatedAt";
	const sortOrder: "asc" | "desc" = "desc";
	const limit = 10;

	const [monitorPage, setMonitorPage] = useState(1);
	const [historyPage, setHistoryPage] = useState(1);
	const [referralPage, setReferralPage] = useState(1);
	const [referralStatusFilter, setReferralStatusFilter] = useState<string>("all");

	const {
		agencies,
		pilotAgencies,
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
		referralLoading,
		referralFetching,
		referralError,
	} = useBillingMonitorData({
		view,
		statusTab,
		search,
		referralSearch,
		pilotAgencySearch,
		planFilter,
		monitorPage,
		historyPage,
		referralPage,
		referralStatusFilter,
		limit,
		sortBy,
		sortOrder,
	});

	const {
		billingOverrides,
		filteredBillings,
		fallbackAgency,
		isBillingDialogOpen,
		setIsBillingDialogOpen,
		editingBillingId,
		openingBillingAgencyId,
		openAdd,
		openEdit,
		formAgencyId,
		setFormAgencyId,
		formPlan,
		setFormPlan,
		formStart,
		setFormStart,
		formEnds,
		setFormEnds,
		formNotify,
		setFormNotify,
		isSavingBilling,
		handleSaveBilling,
		handleCancelPlan,
		handleCreditApplied,
		isCancelling,
		isSuccessOpen,
		setIsSuccessOpen,
		successCopy,
		isDeleteOpen,
		setIsDeleteOpen,
		openDelete,
		handleConfirmDelete,
		isDeleting,
	} = useAgencyBillingActions({ agencies, statusTab, refetchAgencies });

	const dialogAgencies = useMemo(() => {
		const map = new Map<string, BillingMonitorAgency>();
		for (const agency of agencies) {
			if (agency.agencyId) map.set(agency.agencyId, agency);
		}
		for (const agency of pilotAgencies) {
			if (agency.agencyId && !map.has(agency.agencyId)) {
				map.set(agency.agencyId, agency);
			}
		}
		if (fallbackAgency?.agencyId && !map.has(fallbackAgency.agencyId)) {
			map.set(fallbackAgency.agencyId, fallbackAgency);
		}
		return Array.from(map.values());
	}, [agencies, pilotAgencies, fallbackAgency]);

	const monitorTotalPages = Math.max(1, agenciesPagination?.totalPages ?? 1);
	const monitorResolvedPage = agenciesPagination?.page ?? monitorPage;

	const historyTotalPages = Math.max(1, historyPagination?.totalPages ?? 1);
	const historyResolvedPage = historyPagination?.page ?? historyPage;

	const referralTotalPages = Math.max(1, referralPagination?.totalPages ?? 1);
	const referralResolvedPage = referralPagination?.page ?? referralPage;

	const handleReferralStatusFilterChange = (value: string) => {
		setReferralStatusFilter(value);
		setReferralPage(1);
	};

	const handleReferralSearchChange = (value: string) => {
		setReferralSearch(value);
		setReferralPage(1);
	};

	const handleApplyCredit = (referringAgencyId: string, referringAgencyName?: string) => {
		void openEdit(referringAgencyId, referringAgencyName);
	};

	return (
		<div className="min-h-[calc(100vh-200px)]">
			<AgencyBillingPageHeader view={view} onViewChange={setView} />

			<div className="min-h-[480px] rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b] sm:p-5">
				{view !== "referrals" && (
					<AgencyBillingToolbar
						view={view}
						search={search}
						onSearchChange={setSearch}
						planFilter={planFilter}
						onPlanFilterChange={setPlanFilter}
						statusTab={statusTab}
						onStatusTabChange={setStatusTab}
						onAddPlan={openAdd}
					/>
				)}

				{view === "monitor" ? (
					<MonitorList
						items={filteredBillings}
						billingOverrides={billingOverrides}
						isLoading={agenciesLoading}
						isFetching={agenciesFetching}
						error={agenciesError}
						page={monitorResolvedPage}
						totalPages={monitorTotalPages}
						statusTab={statusTab}
						onPrevPage={() => setMonitorPage((p) => Math.max(1, p - 1))}
						onNextPage={() =>
							setMonitorPage((p) => Math.min(monitorTotalPages, p + 1))
						}
						onEdit={openEdit}
						onRemove={openDelete}
					/>
				) : view === "history" ? (
					<HistoryList
						items={historyItems}
						isLoading={historyLoading}
						isFetching={historyFetching}
						error={historyError}
						page={historyResolvedPage}
						totalPages={historyTotalPages}
						onPrevPage={() => setHistoryPage((p) => Math.max(1, p - 1))}
						onNextPage={() =>
							setHistoryPage((p) => Math.min(historyTotalPages, p + 1))
						}
					/>
				) : (
					<ReferralsPanel
						agencies={pilotAgencies}
						items={referralItems}
						config={referralConfig}
						summary={referralSummary}
						isLoading={referralLoading}
						isFetching={referralFetching}
						error={referralError}
						referralStatusFilter={referralStatusFilter}
						onReferralStatusFilterChange={handleReferralStatusFilterChange}
						search={referralSearch}
						onSearchChange={handleReferralSearchChange}
						page={referralResolvedPage}
						totalPages={referralTotalPages}
						onPrevPage={() => setReferralPage((p) => Math.max(1, p - 1))}
						onNextPage={() =>
							setReferralPage((p) => Math.min(referralTotalPages, p + 1))
						}
						onApplyCredit={handleApplyCredit}
						openingBillingAgencyId={openingBillingAgencyId}
						pilotAgencySearch={pilotAgencySearch}
						onPilotAgencySearchChange={setPilotAgencySearch}
						canManageProgramMode={isGlobalSuperAdmin}
					/>
				)}
			</div>

			<BillingPlanDialog
				open={isBillingDialogOpen}
				onOpenChange={setIsBillingDialogOpen}
				agencies={dialogAgencies}
				editingBillingId={editingBillingId}
				formAgencyId={formAgencyId}
				setFormAgencyId={setFormAgencyId}
				formPlan={formPlan}
				setFormPlan={setFormPlan}
				formStart={formStart}
				setFormStart={setFormStart}
				formEnds={formEnds}
				setFormEnds={setFormEnds}
				formNotify={formNotify}
				setFormNotify={setFormNotify}
				isSaving={isSavingBilling}
				onSave={handleSaveBilling}
				onCancelPlan={handleCancelPlan}
				isCancelling={isCancelling}
				onCreditApplied={handleCreditApplied}
			/>

			<SuccessDialog open={isSuccessOpen} onOpenChange={setIsSuccessOpen}>
				<SuccessDialogContent
					title={successCopy.title}
					description={successCopy.description}
					buttonText="Okay"
					onButtonClick={() => setIsSuccessOpen(false)}
				/>
			</SuccessDialog>

			<DeleteConfirmationModal
				isOpen={isDeleteOpen}
				onClose={() => setIsDeleteOpen(false)}
				onConfirm={handleConfirmDelete}
				isDeleting={isDeleting}
				title="Remove plan?"
				message="Are you sure you want to remove this agency plan?"
				confirmText="Remove"
				cancelText="Cancel"
			/>
		</div>
	);
}
