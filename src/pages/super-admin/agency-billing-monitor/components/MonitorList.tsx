import React from "react";
import { adminDangerOutlineButton } from "@/pages/super-admin/components/adminStyles";
import { AgencyPagination, agencyOutlineButton } from "@/components/agency/AgencyListKit";
import type { BillingMonitorAgency } from "@/pages/super-admin/agency-billing-monitor/api";
import type {
	BillingOverride,
	BillingStatusTab,
} from "@/pages/super-admin/agency-billing-monitor/types";
import { normalizePlanLabel } from "@/pages/super-admin/agency-billing-monitor/utils/billingPlan";
import { formatMonthYear } from "@/pages/super-admin/agency-billing-monitor/utils/dateFormat";
import { ClientCount, DspCount } from "@/pages/super-admin/agency-billing-monitor/components/AgencyCounts";
import { InlineLoader } from "@/components/ui/loader";

type Props = {
	items: BillingMonitorAgency[];
	billingOverrides: Record<string, BillingOverride>;
	isLoading: boolean;
	isFetching: boolean;
	error: unknown;
	page: number;
	totalPages: number;
	statusTab: BillingStatusTab;
	onPrevPage: () => void;
	onNextPage: () => void;
	onEdit: (agencyId: string) => void;
	onRemove: (agencyId: string) => void;
};

export function MonitorList({
	items,
	billingOverrides,
	isLoading,
	isFetching,
	error,
	page,
	totalPages,
	statusTab,
	onPrevPage,
	onNextPage,
	onEdit,
	onRemove,
}: Props) {
	if (isLoading) {
		return <InlineLoader text="Loading agencies..." />;
	}
	if (error) {
		return (
			<div className="py-20 text-center text-[#b42318] dark:text-[#f8a1a1]">
				Failed to load agencies.
			</div>
		);
	}
	if (items.length === 0) {
		return <div className="py-20 text-center text-[#5b636b] dark:text-[#9aa4a8]">No agencies found.</div>;
	}

	return (
		<div className="space-y-3">
			{items.map((b) => (
				<div
					key={b.agencyId}
					className="flex flex-col gap-4 rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10 md:grid md:grid-cols-12 md:items-center"
				>
					<div className="flex items-center gap-4 min-w-0 md:col-span-5">
						<div aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[#e0f3f3] text-[15px] font-medium text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
							{b.agencyName.charAt(0).toUpperCase()}
						</div>
						<div className="min-w-0">
							<div className="flex flex-wrap items-center gap-3 min-w-0">
								<p className="text-[15px] font-medium text-[#10141a] dark:text-[#f4f6f7] wrap-break-word max-w-full leading-5">
									{b.agencyName}
								</p>
								<span className="inline-flex h-6 items-center rounded-[6px] bg-[#e0f3f3] px-2 text-[12px] font-medium text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
									{normalizePlanLabel(b.plan)}
								</span>
							</div>
						</div>
					</div>

					<div className="hidden md:grid md:col-span-4 grid-cols-3 items-center justify-items-center">
						<div className="text-center">
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">DSP</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								<DspCount agencyId={b.agencyId} />
							</p>
						</div>
						<div className="text-center">
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Clients</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								<ClientCount agencyId={b.agencyId} />
							</p>
						</div>
						<div className="text-center">
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Expiry date</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								{(() => {
									const override = billingOverrides[b.agencyId];
									const effectiveEnd =
										override?.subscriptionEnd ?? b.subscriptionEnd ?? b.expiryDate;
									return effectiveEnd
										? formatMonthYear(new Date(effectiveEnd))
										: "—";
								})()}
							</p>
						</div>
					</div>

					<div className="flex items-center gap-2 md:col-span-3 md:justify-end">
						{statusTab === "active" ? (
							<button
								type="button"
								className={adminDangerOutlineButton}
								onClick={() => onRemove(b.agencyId)}
							>
								Remove plan
							</button>
						) : null}
						<button type="button" className={agencyOutlineButton} onClick={() => onEdit(b.agencyId)}>
							Edit billing
						</button>
					</div>
				</div>
			))}

			<AgencyPagination
				summary={`Page ${page} of ${totalPages}${isFetching ? " (updating…)" : ""}`}
				page={page}
				hasNext={page < totalPages}
				onPage={(next) => (next > page ? onNextPage() : onPrevPage())}
			/>
		</div>
	);
}
