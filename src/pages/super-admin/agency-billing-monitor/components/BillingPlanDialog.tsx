import React, { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ButtonLoader } from "@/components/ui/loader";
import {
	Dialog,
	DialogContent,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import CustomDatePicker from "@/components/ui/datePicker";
import { toast } from "sonner";
import type { BillingMonitorAgency } from "@/pages/super-admin/agency-billing-monitor/api";
import {
	useGetAgencyReferralWalletQuery,
	useApplyReferralCreditMutation,
} from "@/pages/super-admin/agency-billing-monitor/api";
import {
	PLAN_OPTIONS,
	type PlanName,
} from "@/pages/super-admin/agency-billing-monitor/utils/billingPlan";

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	agencies: BillingMonitorAgency[];
	editingBillingId: string | null;
	formAgencyId: string;
	setFormAgencyId: (value: string) => void;
	formPlan: PlanName | "";
	setFormPlan: (value: PlanName) => void;
	formStart: Date | null;
	setFormStart: (value: Date | null) => void;
	formEnds: Date | null;
	setFormEnds: (value: Date | null) => void;
	formNotify: boolean;
	setFormNotify: (value: boolean) => void;
	isSaving: boolean;
	onSave: () => void;
	onCancelPlan: () => void;
	isCancelling: boolean;
	onCreditApplied?: (agencyId: string, updatedEnd?: string) => void;
};

function createIdempotencyKey(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `ref-credit-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function BillingPlanDialog({
	open,
	onOpenChange,
	agencies,
	editingBillingId,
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
	isSaving,
	onSave,
	onCancelPlan,
	isCancelling,
	onCreditApplied,
}: Props) {
	const { currentData: wallet, isFetching: isWalletFetching } = useGetAgencyReferralWalletQuery(
		{ agencyId: formAgencyId },
		{ skip: !open || !formAgencyId },
	);
	const [applyReferralCredit, { isLoading: isApplyingCredit }] = useApplyReferralCreditMutation();
	const pendingKeyRef = useRef<{ agencyId: string; key: string } | null>(null);
	const activeAgencyIdRef = useRef<string>(open ? formAgencyId : "");
	activeAgencyIdRef.current = open ? formAgencyId : "";

	useEffect(() => {
		if (!open || pendingKeyRef.current?.agencyId !== formAgencyId) {
			pendingKeyRef.current = null;
		}
	}, [open, formAgencyId]);

	const isBusy = isApplyingCredit || isSaving || isCancelling;

	const handleDialogOpenChange = (nextOpen: boolean) => {
		if (!nextOpen && isBusy) return;
		onOpenChange(nextOpen);
	};

	const handleApplyCredit = async () => {
		if (!formAgencyId || isBusy) return;
		const targetAgencyId = formAgencyId;
		let idempotencyKey: string;
		if (pendingKeyRef.current?.agencyId === targetAgencyId) {
			idempotencyKey = pendingKeyRef.current.key;
		} else {
			idempotencyKey = createIdempotencyKey();
			pendingKeyRef.current = { agencyId: targetAgencyId, key: idempotencyKey };
		}
		try {
			const result = await applyReferralCredit({
				agencyId: targetAgencyId,
				data: { months: 1, sendNotification: formNotify, idempotencyKey },
			}).unwrap();
			if (pendingKeyRef.current?.key === idempotencyKey) {
				pendingKeyRef.current = null;
			}
			const updatedEnd = result?.data?.subscriptionEnd;
			if (updatedEnd && activeAgencyIdRef.current === targetAgencyId) {
				setFormEnds(new Date(updatedEnd));
			}
			onCreditApplied?.(targetAgencyId, updatedEnd);
			toast.success(result?.message ?? "Referral credit applied.");
		} catch (err: unknown) {
			const apiErr = err as { data?: { error?: string; message?: string }; message?: string } | null | undefined;
			toast.error(apiErr?.data?.error || apiErr?.data?.message || "Failed to apply referral credit.");
		}
	};

	return (
		<Dialog open={open} onOpenChange={handleDialogOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="top-4 right-4 left-auto h-[calc(100vh-2rem)] w-[520px] max-w-[92vw] translate-x-0 translate-y-0 rounded-[16px] p-0 overflow-hidden shadow-2xl"
			>
				<div className="h-full flex flex-col">
					<div className="px-6 pt-6 pb-4 border-b border-[#e4e7ea] dark:border-white/10">
						<div className="flex items-center justify-between">
							<DialogTitle className="text-[20px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
								{editingBillingId ? "Edit billing" : "Add new billing"}
							</DialogTitle>
							<button
								type="button"
								onClick={() => handleDialogOpenChange(false)}
								disabled={isBusy}
								className="h-10 w-10 rounded-full grid place-items-center hover:bg-black/5 disabled:opacity-50 disabled:cursor-not-allowed"
								aria-label="Close"
							>
								<span className="text-[#5b636b] dark:text-[#9aa4a8] text-[18px]">×</span>
							</button>
						</div>
					</div>

					<div className="flex-1 overflow-auto px-6 py-6">
						<div className="space-y-5">
							<div>
								<p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-2">
									Agency
								</p>
								<Select
									value={formAgencyId}
									onValueChange={setFormAgencyId}
									disabled={Boolean(editingBillingId) || isApplyingCredit}
								>
									<SelectTrigger className="h-11 rounded-xl border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-4">
										<SelectValue placeholder="Select agency" />
									</SelectTrigger>
									<SelectContent>
										{agencies.map((a) => (
											<SelectItem key={a.agencyId} value={a.agencyId}>
												{a.agencyName}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>

						{!isWalletFetching && wallet && wallet.availableMonths > 0 && (
							<div className="rounded-[10px] border border-[#7fd3d3]/40 bg-[#e0f3f3] p-3 dark:border-[#7fd3d3]/20 dark:bg-[#0f7e7d]/10">
								<div className="flex items-center justify-between gap-3">
									<div>
										<p className="text-[13px] font-medium text-[#005c5e] dark:text-[#7fd3d3]">
											{wallet.availableMonths} referral month(s) available
										</p>
										{wallet.ytdTaxAlert && (
											<p className="mt-0.5 text-[12px] text-[#b25800] dark:text-[#ffb368]">
												$2,000 YTD tax review required
											</p>
										)}
									</div>
									<Button
										type="button"
										onClick={handleApplyCredit}
										disabled={isApplyingCredit || isSaving || isCancelling}
										className="h-9 bg-[#007679] text-[13px] hover:bg-[#005c5e] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
									>
										{isApplyingCredit ? (
											<span className="flex items-center gap-2">
												<ButtonLoader />
												Applying...
											</span>
										) : (
											"Apply 1 referral month"
										)}
									</Button>
								</div>
							</div>
						)}

						<div>
								<p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-2">Plan</p>
								<Select
									value={formPlan}
									onValueChange={(v) => setFormPlan(v as PlanName)}
								>
									<SelectTrigger className="h-11 rounded-xl border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-4">
										<SelectValue placeholder="Select Plan" />
									</SelectTrigger>
									<SelectContent>
										{PLAN_OPTIONS.map((p) => (
											<SelectItem key={p.label} value={p.label}>
												{p.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>

							<div>
								<p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-2">
									Subscription Start
								</p>
								<CustomDatePicker
									date={formStart}
									setDate={setFormStart}
									placeholder="Select date"
									endMonth={new Date(new Date().getFullYear() + 10, 11, 1)}
									className=""
								/>
							</div>

							<div>
								<p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8] mb-2">
									Subscription Ends
								</p>
								<CustomDatePicker
									date={formEnds}
									setDate={setFormEnds}
									placeholder="Select date"
									endMonth={new Date(new Date().getFullYear() + 10, 11, 1)}
									className=""
								/>
							</div>

							<div className="flex items-center justify-between pt-2">
								<div>
									<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
										Send notification about plan
									</p>
									<p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Optional</p>
								</div>
								<Switch
									checked={formNotify}
									onCheckedChange={(v) => setFormNotify(Boolean(v))}
								/>
							</div>
						</div>
					</div>

					<div className="px-6 py-5 border-t border-[#e4e7ea] dark:border-white/10">
						<div className="flex items-center justify-between gap-3">
							{editingBillingId ? (
								<Button
									variant="outline"
									className="w-40 border-black text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#9a1d14] dark:hover:bg-[#c2322a] hover:text-white hover:border-[#e5484d]"
									onClick={onCancelPlan}
									disabled={isSaving || isCancelling || isApplyingCredit}
								>
									{isCancelling ? (
										<span className="flex items-center gap-2">
											<ButtonLoader />
											Canceling...
										</span>
									) : (
										"Cancel Plan"
									)}
								</Button>
							) : null}
							<Button
								onClick={onSave}
								className="w-[180px] bg-[#003839] dark:bg-[#0f7e7d] hover:bg-[#0b4c4d] dark:hover:bg-[#13908f] active:bg-[#0b4c4d] dark:active:bg-[#13908f]"
								disabled={isSaving || isCancelling || isApplyingCredit}
							>
								{isSaving ? (
									<span className="flex items-center gap-2">
										<ButtonLoader />
										Saving...
									</span>
								) : (
									"Add Plan"
								)}
							</Button>
						</div>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
