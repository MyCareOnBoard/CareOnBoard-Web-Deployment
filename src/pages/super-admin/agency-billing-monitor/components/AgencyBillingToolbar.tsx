import { AgencySearchField, AgencySegmented, agencyOutlineButton, agencyPrimaryButton } from "@/components/agency/AgencyListKit";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import { cn } from "@/lib/utils";
import React from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { History, Plus, ReceiptText, Users } from "lucide-react";
import { PLAN_OPTIONS } from "@/pages/super-admin/agency-billing-monitor/utils/billingPlan";
import type { BillingStatusTab } from "@/pages/super-admin/agency-billing-monitor/types";

type Props = {
	view: "monitor" | "history";
	search: string;
	onSearchChange: (value: string) => void;
	planFilter: string;
	onPlanFilterChange: (value: string) => void;
	statusTab: BillingStatusTab;
	onStatusTabChange: (value: BillingStatusTab) => void;
	onAddPlan: () => void;
};


export function AgencyBillingPageHeader({
	view,
	onViewChange,
}: {
	view: "monitor" | "history" | "referrals";
	onViewChange: (v: "monitor" | "history" | "referrals") => void;
}) {
	const tabs: { value: "monitor" | "history" | "referrals"; label: string; icon: typeof ReceiptText }[] = [
		{ value: "monitor", label: "Monitor", icon: ReceiptText },
		{ value: "referrals", label: "Referrals", icon: Users },
		{ value: "history", label: "History", icon: History },
	];
	return (
		<AgencyPageHeader
			icon={ReceiptText}
			title="Agency Billing Monitor"
			description="Subscription plans and payments across agencies."
			className="mb-6"
			actions={
				<div className="flex items-center gap-2">
					{tabs.map((tab) => (
						<button
							key={tab.value}
							type="button"
							aria-pressed={view === tab.value}
							className={cn(
								agencyOutlineButton,
								view === tab.value &&
									"border-[#003839] bg-[#003839] text-white hover:bg-[#003839] dark:border-[#0f7e7d] dark:bg-[#0f7e7d] dark:text-white dark:hover:bg-[#0f7e7d]"
							)}
							onClick={() => onViewChange(tab.value)}
						>
							<tab.icon aria-hidden="true" className="h-4 w-4" />
							{tab.label}
						</button>
					))}
				</div>
			}
		/>
	);
}

export function AgencyBillingToolbar({
	view,
	search,
	onSearchChange,
	planFilter,
	onPlanFilterChange,
	statusTab,
	onStatusTabChange,
	onAddPlan,
}: Props) {
	return (
		<div className="mb-5 flex flex-wrap items-center justify-between gap-4">
			<div>
				<h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
					{view === "monitor" ? "Plans by agency" : "Billing history"}
				</h2>
				<p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
					{view === "monitor"
						? "The plan each agency is on."
						: "Plan changes, most recent first."}
				</p>
			</div>

			<div className="flex flex-wrap items-center gap-2.5">
				<AgencySearchField label="Search agencies" value={search} onChange={onSearchChange} className="w-full sm:w-[260px]" />

				<Select value={planFilter} onValueChange={onPlanFilterChange}>
					<SelectTrigger aria-label="Plan" className="h-10 w-[180px] rounded-[10px] border border-[#dcdfe2] bg-white px-3.5 text-[14px] dark:border-white/15 dark:bg-[#151c22]">
						<SelectValue placeholder="All plans" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All plans</SelectItem>
						{PLAN_OPTIONS.map((p) => (
							<SelectItem key={p.value} value={p.value}>
								{p.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>

				{view === "monitor" ? (
					<AgencySegmented
						label="Plan status"
						value={statusTab}
						onChange={onStatusTabChange}
						options={[
							{ value: "active", label: "Active" },
							{ value: "inactive", label: "Inactive" },
						]}
					/>
				) : null}

				{view === "monitor" ? (
					<button type="button" onClick={onAddPlan} className={agencyPrimaryButton}>
						<Plus aria-hidden="true" className="h-4 w-4" />
						Add plan
					</button>
				) : null}
			</div>
		</div>
	);
}
