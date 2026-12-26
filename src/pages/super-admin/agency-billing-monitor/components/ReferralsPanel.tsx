import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
	AgencyPagination,
	AgencySearchField,
	agencyField,
	agencyOutlineButton,
	agencyPrimaryButton,
} from "@/components/agency/AgencyListKit";
import { adminDangerOutlineButton } from "@/pages/super-admin/components/adminStyles";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	useGetAgencyReferralWalletQuery,
	useQualifyReferralMutation,
	useReleaseReferralMutation,
	useVoidReferralMutation,
	useTogglePilotAccessMutation,
	useUpdateReferralConfigMutation,
	type BillingMonitorAgency,
	type ReferralQueueItem,
	type ReferralConfig,
	type ReferralSummary,
	type ReferralProgramMode,
} from "@/pages/super-admin/agency-billing-monitor/api";
import { formatShortDate } from "@/pages/super-admin/agency-billing-monitor/utils/dateFormat";
import { InlineLoader } from "@/components/ui/loader";
import { cn } from "@/lib/utils";

type Props = {
	agencies: BillingMonitorAgency[];
	items: ReferralQueueItem[];
	config?: ReferralConfig;
	summary?: ReferralSummary;
	isLoading: boolean;
	isFetching: boolean;
	error?: unknown;
	referralStatusFilter: string;
	onReferralStatusFilterChange: (value: string) => void;
	search: string;
	onSearchChange: (value: string) => void;
	page: number;
	totalPages: number;
	onPrevPage: () => void;
	onNextPage: () => void;
	onApplyCredit: (referringAgencyId: string, referringAgencyName?: string) => void;
	openingBillingAgencyId?: string | null;
	pilotAgencySearch?: string;
	onPilotAgencySearchChange?: (value: string) => void;
	canManageProgramMode?: boolean;
};

type RowActionKind = "qualify" | "release" | "void";

type ModalState =
	| { type: "programMode"; nextMode: ReferralProgramMode }
	| { type: "qualify"; item: ReferralQueueItem }
	| { type: "release"; item: ReferralQueueItem }
	| { type: "void"; item: ReferralQueueItem }
	| null;

function getApiErrorMessage(err: unknown, fallback: string): string {
	const apiErr = err as { data?: { error?: string; message?: string }; message?: string } | null | undefined;
	return apiErr?.data?.error || apiErr?.data?.message || fallback;
}

function StatusPill({ status }: { status: string }) {
	const styles: Record<string, string> = {
		attributed: "bg-[#e0f3f3] text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]",
		pending_hold: "bg-[#fff4e6] text-[#b25800] dark:bg-[#b25800]/20 dark:text-[#ffb368]",
		qualified: "bg-[#e8f5e9] text-[#2e7d32] dark:bg-[#2e7d32]/20 dark:text-[#81c784]",
		rewarded: "bg-[#e8f5e9] text-[#1b5e20] dark:bg-[#1b5e20]/20 dark:text-[#a5d6a7]",
		voided: "bg-[#fdecea] text-[#b42318] dark:bg-[#b42318]/20 dark:text-[#f8a1a1]",
		flagged: "bg-[#fdecea] text-[#b42318] dark:bg-[#b42318]/20 dark:text-[#f8a1a1]",
	};
	const cls = styles[status] ?? "bg-[#e4e7ea] text-[#5b636b] dark:bg-white/10 dark:text-[#9aa4a8]";
	const label = status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	return (
		<span className={`inline-flex h-6 items-center rounded-[6px] px-2 text-[12px] font-medium ${cls}`}>
			{label}
		</span>
	);
}

function SummaryCounter({ label, value }: { label: string; value: number }) {
	return (
		<div className="rounded-[10px] border border-[#e4e7ea] px-4 py-3 dark:border-white/10">
			<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">{label}</p>
			<p className="text-[20px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{value}</p>
		</div>
	);
}

export function ReferralsPanel({
	agencies,
	items,
	config,
	summary,
	isLoading,
	isFetching,
	error,
	referralStatusFilter,
	onReferralStatusFilterChange,
	search,
	onSearchChange,
	page,
	totalPages,
	onPrevPage,
	onNextPage,
	onApplyCredit,
	openingBillingAgencyId = null,
	pilotAgencySearch,
	onPilotAgencySearchChange,
	canManageProgramMode = true,
}: Props) {
	const [qualifyReferral] = useQualifyReferralMutation();
	const [releaseReferral] = useReleaseReferralMutation();
	const [voidReferral] = useVoidReferralMutation();
	const [togglePilot] = useTogglePilotAccessMutation();
	const [updateConfig, { isLoading: isUpdatingConfig }] = useUpdateReferralConfigMutation();

	const [pilotAgencyId, setPilotAgencyId] = useState<string>("");
	const [selectedPilotAgency, setSelectedPilotAgency] = useState<BillingMonitorAgency | null>(null);
	const [localPilotAgencySearch, setLocalPilotAgencySearch] = useState("");
	const [isTogglingPilot, setIsTogglingPilot] = useState(false);
	const [rowLoading, setRowLoading] = useState<Record<string, RowActionKind>>({});
	const [modalState, setModalState] = useState<ModalState>(null);
	const [reasonInput, setReasonInput] = useState("");
	const [noteInput, setNoteInput] = useState("");

	const resolvedPilotAgencySearch = pilotAgencySearch ?? localPilotAgencySearch;
	const handlePilotAgencySearchChange = (value: string) => {
		if (onPilotAgencySearchChange) {
			onPilotAgencySearchChange(value);
		} else {
			setLocalPilotAgencySearch(value);
		}
	};

	const selectedPilotWalletQuery = useGetAgencyReferralWalletQuery(
		{ agencyId: pilotAgencyId },
		{ skip: !pilotAgencyId },
	);
	const selectedPilotEnabled = Boolean(selectedPilotWalletQuery.currentData?.pilotEnabled);

	const holdDays = config?.defaultHoldDays ?? 30;
	const safeTotalPages = Math.max(1, totalPages);

	const statusOptions = useMemo(
		() => [
			{ value: "all", label: "All statuses" },
			{ value: "attributed", label: "Attributed" },
			{ value: "pending_hold", label: `In ${holdDays}-Day Hold` },
			{ value: "qualified", label: "Ready to Apply" },
			{ value: "rewarded", label: "Rewarded" },
			{ value: "voided", label: "Voided" },
			{ value: "flagged", label: "Flagged" },
		],
		[holdDays],
	);

	const pilotAgencies = useMemo(() => {
		const map = new Map<string, BillingMonitorAgency>();
		if (pilotAgencyId && selectedPilotAgency && selectedPilotAgency.agencyId === pilotAgencyId) {
			map.set(selectedPilotAgency.agencyId, selectedPilotAgency);
		}
		for (const agency of agencies) {
			if (agency.agencyId) {
				map.set(agency.agencyId, agency);
			}
		}
		for (const item of items) {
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
		if (pilotAgencyId && !map.has(pilotAgencyId)) {
			map.set(pilotAgencyId, {
				agencyId: pilotAgencyId,
				agencyName: selectedPilotAgency?.agencyName || pilotAgencyId,
			});
		}
		return Array.from(map.values());
	}, [agencies, items, pilotAgencyId, selectedPilotAgency]);

	const handlePilotAgencyChange = (nextAgencyId: string) => {
		setPilotAgencyId(nextAgencyId);
		if (!nextAgencyId) {
			setSelectedPilotAgency(null);
			return;
		}
		const found = pilotAgencies.find((a) => a.agencyId === nextAgencyId);
		setSelectedPilotAgency(found ?? { agencyId: nextAgencyId, agencyName: nextAgencyId });
	};

	useEffect(() => {
		if (!modalState) {
			setReasonInput("");
			setNoteInput("");
		}
	}, [modalState]);

	const closeModal = () => {
		setModalState(null);
		setReasonInput("");
		setNoteInput("");
	};

	const closeModalForAction = (type: RowActionKind, itemId: string) => {
		setModalState((prev) =>
			prev && prev.type === type && prev.item.id === itemId ? null : prev,
		);
	};

	const setRowBusy = (itemId: string, action: RowActionKind | null) => {
		setRowLoading((prev) => {
			if (!action) {
				const next = { ...prev };
				delete next[itemId];
				return next;
			}
			return { ...prev, [itemId]: action };
		});
	};

	const handleOpenProgramModeModal = () => {
		if (!canManageProgramMode || !config || isUpdatingConfig) return;
		const nextMode: ReferralProgramMode = config.programMode === "pilot" ? "open" : "pilot";
		setModalState({ type: "programMode", nextMode });
	};

	const handleConfirmProgramMode = async () => {
		if (!canManageProgramMode || modalState?.type !== "programMode" || isUpdatingConfig) return;
		const { nextMode } = modalState;
		try {
			await updateConfig({ programMode: nextMode }).unwrap();
			toast.success(
				`Referral program set to ${nextMode === "pilot" ? "Pilot Mode" : "Open to All"}`,
			);
			closeModal();
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Failed to update program mode."));
		}
	};

	const handleTogglePilotAccess = async () => {
		if (!pilotAgencyId || selectedPilotWalletQuery.isFetching || selectedPilotWalletQuery.isError || isTogglingPilot) {
			return;
		}
		const enabled = !selectedPilotEnabled;
		setIsTogglingPilot(true);
		try {
			await togglePilot({ agencyId: pilotAgencyId, data: { enabled } }).unwrap();
			toast.success(enabled ? "Pilot access enabled" : "Pilot access disabled");
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Failed to toggle pilot access."));
		} finally {
			setIsTogglingPilot(false);
		}
	};

	const executeQualify = async (item: ReferralQueueItem, fraudOverrideReason?: string, note?: string) => {
		if (rowLoading[item.id]) return;
		setRowBusy(item.id, "qualify");
		try {
			await qualifyReferral({
				referredAgencyId: item.referredAgencyId,
				data: {
					...(fraudOverrideReason ? { fraudOverrideReason } : {}),
					...(note ? { note } : {}),
				},
			}).unwrap();
			toast.success("Referral confirmed as paid.");
			closeModalForAction("qualify", item.id);
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Failed to confirm paid."));
		} finally {
			setRowBusy(item.id, null);
		}
	};

	const handleConfirmPaidClick = (item: ReferralQueueItem) => {
		if (rowLoading[item.id]) return;
		if (item.flagged) {
			setReasonInput("");
			setNoteInput("");
			setModalState({ type: "qualify", item });
			return;
		}
		void executeQualify(item);
	};

	const executeRelease = async (item: ReferralQueueItem, force: boolean, note?: string) => {
		if (rowLoading[item.id]) return;
		setRowBusy(item.id, "release");
		try {
			const result = await releaseReferral({
				referredAgencyId: item.referredAgencyId,
				data: { force, ...(note ? { note } : {}) },
			}).unwrap();
			if ((result?.released ?? 0) > 0) {
				toast.success("Referral credit released.");
			} else {
				toast.info(
					`Referral is still in the ${holdDays}-day hold period. No credit was released yet.`,
				);
			}
			closeModalForAction("release", item.id);
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Failed to release credit."));
		} finally {
			setRowBusy(item.id, null);
		}
	};

	const handleReleaseClick = (item: ReferralQueueItem) => {
		if (rowLoading[item.id]) return;
		const now = new Date();
		const releaseAt = item.releaseAt ? new Date(item.releaseAt) : null;
		const force = releaseAt ? now < releaseAt : false;
		if (force) {
			setNoteInput("");
			setModalState({ type: "release", item });
			return;
		}
		void executeRelease(item, false);
	};

	const handleVoidClick = (item: ReferralQueueItem) => {
		if (rowLoading[item.id]) return;
		setReasonInput("");
		setNoteInput("");
		setModalState({ type: "void", item });
	};

	const executeVoid = async (item: ReferralQueueItem, reason: string) => {
		if (rowLoading[item.id]) return;
		setRowBusy(item.id, "void");
		try {
			await voidReferral({
				referredAgencyId: item.referredAgencyId,
				data: { reason },
			}).unwrap();
			toast.success("Referral voided.");
			closeModalForAction("void", item.id);
		} catch (err) {
			toast.error(getApiErrorMessage(err, "Failed to void referral."));
		} finally {
			setRowBusy(item.id, null);
		}
	};

	const handleModalSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!modalState) return;
		if (modalState.type === "programMode") {
			await handleConfirmProgramMode();
			return;
		}
		if (modalState.type === "qualify") {
			const trimmedReason = reasonInput.trim();
			if (!trimmedReason) return;
			await executeQualify(modalState.item, trimmedReason, noteInput.trim() || undefined);
			return;
		}
		if (modalState.type === "release") {
			await executeRelease(modalState.item, true, noteInput.trim() || undefined);
			return;
		}
		if (modalState.type === "void") {
			const trimmedReason = reasonInput.trim();
			if (!trimmedReason) return;
			await executeVoid(modalState.item, trimmedReason);
		}
	};

	const isModalSubmitting =
		modalState?.type === "programMode"
			? isUpdatingConfig
			: modalState
				? Boolean(rowLoading[modalState.item.id])
				: false;

	if (isLoading) {
		return <InlineLoader text="Loading referrals..." />;
	}
	if (error) {
		return (
			<div className="py-20 text-center text-[#b42318] dark:text-[#f8a1a1]">
				Failed to load referrals.
			</div>
		);
	}

	return (
		<div className="space-y-5">
			{/* Program mode + pilot controls */}
			{config && (
				<div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10">
					<div className="flex items-center gap-3">
						<span
							className={`inline-flex h-7 items-center rounded-[6px] px-3 text-[13px] font-medium ${
								config.programMode === "pilot"
									? "bg-[#e0f3f3] text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]"
									: "bg-[#e8f5e9] text-[#2e7d32] dark:bg-[#2e7d32]/20 dark:text-[#81c784]"
							}`}
						>
							{config.programMode === "pilot" ? "Pilot Mode" : "Open to All"}
						</span>
						{canManageProgramMode && (
							<button
								type="button"
								className={agencyOutlineButton}
								onClick={handleOpenProgramModeModal}
								disabled={isUpdatingConfig}
							>
								Switch to {config.programMode === "pilot" ? "Open to All" : "Pilot Mode"}
							</button>
						)}
					</div>
					{config.programMode === "pilot" && (
						<div className="flex flex-col items-end gap-1.5">
							<div className="flex flex-wrap items-center gap-2">
								<AgencySearchField
									label="Search pilot agencies"
									placeholder="Search agencies..."
									value={resolvedPilotAgencySearch}
									onChange={handlePilotAgencySearchChange}
									className="w-[180px]"
								/>
								<Select value={pilotAgencyId} onValueChange={handlePilotAgencyChange}>
									<SelectTrigger aria-label="Pilot agency" className="h-10 w-[200px] rounded-[10px] border border-[#dcdfe2] bg-white px-3.5 text-[14px] dark:border-white/15 dark:bg-[#151c22]">
										<SelectValue placeholder="Select agency" />
									</SelectTrigger>
									<SelectContent>
										{pilotAgencies.map((a) => (
											<SelectItem key={a.agencyId} value={a.agencyId}>
												{a.agencyName}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<button
									type="button"
									className={agencyPrimaryButton}
									onClick={handleTogglePilotAccess}
									disabled={
										!pilotAgencyId ||
										selectedPilotWalletQuery.isFetching ||
										selectedPilotWalletQuery.isError ||
										isTogglingPilot
									}
								>
									{isTogglingPilot
										? "..."
										: pilotAgencyId && selectedPilotEnabled
											? "Disable Pilot"
											: "Enable Pilot"}
								</button>
							</div>
							{pilotAgencyId && selectedPilotWalletQuery.isError && (
								<p role="alert" className="text-[12px] text-[#b42318] dark:text-[#f8a1a1]">
									Failed to load pilot status for this agency.
								</p>
							)}
						</div>
					)}
				</div>
			)}

			{/* Summary counters */}
			{summary && (
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
					<SummaryCounter label="Total" value={summary.total} />
					<SummaryCounter label="Attributed" value={summary.attributed} />
					<SummaryCounter label={`In ${holdDays}-Day Hold`} value={summary.pendingHold} />
					<SummaryCounter label="Ready to Apply" value={summary.qualified} />
					<SummaryCounter label="Rewarded" value={summary.rewarded} />
					<SummaryCounter label="Flagged" value={summary.flagged} />
				</div>
			)}

			{/* Status filter + search */}
			<div className="flex flex-wrap items-center gap-2.5">
				<Select value={referralStatusFilter} onValueChange={onReferralStatusFilterChange}>
					<SelectTrigger aria-label="Status" className="h-10 w-[180px] rounded-[10px] border border-[#dcdfe2] bg-white px-3.5 text-[14px] dark:border-white/15 dark:bg-[#151c22]">
						<SelectValue placeholder="All statuses" />
					</SelectTrigger>
					<SelectContent>
						{statusOptions.map((s) => (
							<SelectItem key={s.value} value={s.value}>
								{s.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<AgencySearchField
					label="Search referrals"
					placeholder="Search referrals..."
					value={search}
					onChange={onSearchChange}
					className="w-full sm:w-[260px]"
				/>
			</div>

			{/* Table */}
			{items.length === 0 ? (
				<div className="py-20 text-center text-[#5b636b] dark:text-[#9aa4a8]">No referrals found.</div>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full border-collapse">
						<thead>
							<tr className="border-y border-[#eceef0] bg-[#f8f9fa] dark:border-white/10 dark:bg-white/5">
								<th className="px-4 py-2.5 text-left text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Referring Agency</th>
								<th className="px-4 py-2.5 text-left text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Referred Agency</th>
								<th className="px-4 py-2.5 text-left text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Code</th>
								<th className="px-4 py-2.5 text-left text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Status</th>
								<th className="px-4 py-2.5 text-left text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Dates</th>
								<th className="px-4 py-2.5 text-right text-[13px] font-normal text-[#4b535b] dark:text-[#9aa4a8]">Actions</th>
							</tr>
						</thead>
						<tbody>
							{items.map((item) => {
								const busyAction = rowLoading[item.id];
								const isRowBusy = Boolean(busyAction);
								return (
									<tr key={item.id} className="border-b border-[#eceef0] align-middle transition-colors last:border-b-0 hover:bg-[#f8f9fa] dark:border-white/10 dark:hover:bg-white/5">
										<td className="px-4 py-3 text-[14px] text-[#10141a] dark:text-[#e6eaec]">
											{item.referringAgencyName}
										</td>
										<td className="px-4 py-3 text-[14px] text-[#10141a] dark:text-[#e6eaec]">
											{item.referredAgencyName}
										</td>
										<td className="px-4 py-3 text-[14px] text-[#10141a] dark:text-[#e6eaec]">
											{item.code}
										</td>
										<td className="px-4 py-3">
											<div className="flex flex-wrap items-center gap-1.5">
												<StatusPill status={item.status} />
												{item.flagged && (
													<span className="inline-flex h-6 items-center rounded-[6px] bg-[#fdecea] px-2 text-[12px] font-medium text-[#b42318] dark:bg-[#b42318]/20 dark:text-[#f8a1a1]">
														Flagged
													</span>
												)}
												{item.ytdTaxAlert && (
													<span className="inline-flex h-6 items-center rounded-[6px] bg-[#fff4e6] px-2 text-[12px] font-medium text-[#b25800] dark:bg-[#b25800]/20 dark:text-[#ffb368]">
														$2k YTD
													</span>
												)}
											</div>
										</td>
										<td className="px-4 py-3 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
											{item.attributedAt && <div>Attributed: {formatShortDate(new Date(item.attributedAt))}</div>}
											{item.releaseAt && <div>Release: {formatShortDate(new Date(item.releaseAt))}</div>}
											{item.rewardedAt && <div>Rewarded: {formatShortDate(new Date(item.rewardedAt))}</div>}
										</td>
										<td className="px-4 py-3">
											<div className="flex items-center justify-end gap-2">
												{item.status === "attributed" && (
													<>
														<button
															type="button"
															className={agencyPrimaryButton}
															onClick={() => handleConfirmPaidClick(item)}
															disabled={isRowBusy}
														>
															{busyAction === "qualify" ? "..." : "Confirm Paid"}
														</button>
														<button
															type="button"
															className={adminDangerOutlineButton}
															onClick={() => handleVoidClick(item)}
															disabled={isRowBusy}
														>
															{busyAction === "void" ? "..." : "Void"}
														</button>
													</>
												)}
												{item.status === "pending_hold" && (
													<>
														<button
															type="button"
															className={agencyPrimaryButton}
															onClick={() => handleReleaseClick(item)}
															disabled={isRowBusy}
														>
															{busyAction === "release" ? "..." : "Release Credit"}
														</button>
														<button
															type="button"
															className={adminDangerOutlineButton}
															onClick={() => handleVoidClick(item)}
															disabled={isRowBusy}
														>
															{busyAction === "void" ? "..." : "Void"}
														</button>
													</>
												)}
												{item.status === "qualified" && (
													<>
														<button
															type="button"
															className={agencyPrimaryButton}
															onClick={() => onApplyCredit(item.referringAgencyId, item.referringAgencyName)}
															disabled={isRowBusy || Boolean(openingBillingAgencyId)}
														>
															{openingBillingAgencyId === item.referringAgencyId ? "Opening..." : "Apply Credit"}
														</button>
														<button
															type="button"
															className={adminDangerOutlineButton}
															onClick={() => handleVoidClick(item)}
															disabled={isRowBusy}
														>
															{busyAction === "void" ? "..." : "Void"}
														</button>
													</>
												)}
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}

			<AgencyPagination
				summary={`Page ${page} of ${safeTotalPages}${isFetching ? " (updating…)" : ""}`}
				page={page}
				hasNext={page < safeTotalPages}
				onPage={(next) => (next > page ? onNextPage() : onPrevPage())}
			/>

			{/* Controlled action dialogs */}
			<Dialog
				open={Boolean(modalState)}
				onOpenChange={(open) => {
					if (!open && !isModalSubmitting) {
						closeModal();
					}
				}}
			>
				<DialogContent
					showCloseButton={false}
					className="w-[460px] max-w-[92vw] border border-[#e4e7ea] bg-white p-6 dark:border-white/10 dark:bg-[#1b232b]"
				>
					<form onSubmit={(e) => void handleModalSubmit(e)} className="space-y-4">
						{modalState?.type === "programMode" && (
							<>
								<DialogHeader className="items-start gap-2 text-left">
									<DialogTitle className="text-[18px] leading-snug">
										Switch referral program to{" "}
										{modalState.nextMode === "open" ? "Open to All" : "Pilot Mode"}?
									</DialogTitle>
									<DialogDescription className="text-[14px]">
										{modalState.nextMode === "open"
											? "This globally enables the referral program for all eligible agencies."
											: "This restricts the referral program to explicitly pilot-enabled agencies."}
									</DialogDescription>
								</DialogHeader>
								<DialogFooter className="flex flex-row justify-end gap-2 pt-2">
									<button
										type="button"
										className={agencyOutlineButton}
										onClick={closeModal}
										disabled={isModalSubmitting}
									>
										Cancel
									</button>
									<button
										type="submit"
										className={agencyPrimaryButton}
										disabled={isModalSubmitting}
									>
										{isModalSubmitting ? "Updating..." : "Confirm Switch"}
									</button>
								</DialogFooter>
							</>
						)}

						{modalState?.type === "qualify" && (
							<>
								<DialogHeader className="items-start gap-2 text-left">
									<DialogTitle className="text-[18px] leading-snug">
										Override flagged referral
									</DialogTitle>
									<DialogDescription className="text-[14px]">
										This referral for {modalState.item.referredAgencyName} is flagged for review. Enter a fraud override reason to confirm payment.
									</DialogDescription>
								</DialogHeader>
								<div className="space-y-3">
									<div>
										<label
											htmlFor="referral-override-reason"
											className="mb-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
										>
											Fraud override reason
										</label>
										<textarea
											id="referral-override-reason"
											rows={3}
											maxLength={500}
											required
											value={reasonInput}
											onChange={(e) => setReasonInput(e.target.value)}
											placeholder="Explain why this flagged referral is approved..."
											className={cn(agencyField, "py-2.5")}
										/>
										<p className="mt-1 text-right text-[11px] text-[#6b737a] dark:text-[#9aa4a8]">
											{reasonInput.length}/500
										</p>
									</div>
									<div>
										<label
											htmlFor="referral-override-note"
											className="mb-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
										>
											Internal note (optional)
										</label>
										<textarea
											id="referral-override-note"
											rows={2}
											maxLength={1000}
											value={noteInput}
											onChange={(e) => setNoteInput(e.target.value)}
											placeholder="Optional internal note..."
											className={cn(agencyField, "py-2.5")}
										/>
									</div>
								</div>
								<DialogFooter className="flex flex-row justify-end gap-2 pt-2">
									<button
										type="button"
										className={agencyOutlineButton}
										onClick={closeModal}
										disabled={isModalSubmitting}
									>
										Cancel
									</button>
									<button
										type="submit"
										className={agencyPrimaryButton}
										disabled={isModalSubmitting || !reasonInput.trim()}
									>
										{isModalSubmitting ? "Confirming..." : "Confirm Paid"}
									</button>
								</DialogFooter>
							</>
						)}

						{modalState?.type === "release" && (
							<>
								<DialogHeader className="items-start gap-2 text-left">
									<DialogTitle className="text-[18px] leading-snug">
										Force release referral credit?
									</DialogTitle>
									<DialogDescription className="text-[14px]">
										This referral for {modalState.item.referredAgencyName} is still in the {holdDays}-day hold period. Force releasing makes credits immediately available.
									</DialogDescription>
								</DialogHeader>
								<div>
									<label
										htmlFor="referral-release-note"
										className="mb-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
									>
										Note (optional)
									</label>
									<textarea
										id="referral-release-note"
										rows={2}
										maxLength={1000}
										value={noteInput}
										onChange={(e) => setNoteInput(e.target.value)}
										placeholder="Optional reason for early release..."
										className={cn(agencyField, "py-2.5")}
									/>
								</div>
								<DialogFooter className="flex flex-row justify-end gap-2 pt-2">
									<button
										type="button"
										className={agencyOutlineButton}
										onClick={closeModal}
										disabled={isModalSubmitting}
									>
										Cancel
									</button>
									<button
										type="submit"
										className={agencyPrimaryButton}
										disabled={isModalSubmitting}
									>
										{isModalSubmitting ? "Releasing..." : "Force Release"}
									</button>
								</DialogFooter>
							</>
						)}

						{modalState?.type === "void" && (
							<>
								<DialogHeader className="items-start gap-2 text-left">
									<DialogTitle className="text-[18px] leading-snug">
										Void referral
									</DialogTitle>
									<DialogDescription className="text-[14px]">
										Enter a reason for voiding the referral for {modalState.item.referredAgencyName}. This reverses unapplied credits.
									</DialogDescription>
								</DialogHeader>
								<div>
									<label
										htmlFor="referral-void-reason"
										className="mb-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
									>
										Void reason
									</label>
									<textarea
										id="referral-void-reason"
										rows={3}
										maxLength={500}
										required
										value={reasonInput}
										onChange={(e) => setReasonInput(e.target.value)}
										placeholder="Explain why this referral is being voided..."
										className={cn(agencyField, "py-2.5")}
									/>
									<p className="mt-1 text-right text-[11px] text-[#6b737a] dark:text-[#9aa4a8]">
										{reasonInput.length}/500
									</p>
								</div>
								<DialogFooter className="flex flex-row justify-end gap-2 pt-2">
									<button
										type="button"
										className={agencyOutlineButton}
										onClick={closeModal}
										disabled={isModalSubmitting}
									>
										Cancel
									</button>
									<button
										type="submit"
										className={adminDangerOutlineButton}
										disabled={isModalSubmitting || !reasonInput.trim()}
									>
										{isModalSubmitting ? "Voiding..." : "Void Referral"}
									</button>
								</DialogFooter>
							</>
						)}
					</form>
				</DialogContent>
			</Dialog>
		</div>
	);
}
