import React from "react";
import { AgencyPagination } from "@/components/agency/AgencyListKit";
import type { BillingMonitorHistoryItem } from "@/pages/super-admin/agency-billing-monitor/api";
import { normalizePlanLabel } from "@/pages/super-admin/agency-billing-monitor/utils/billingPlan";
import { formatShortDate } from "@/pages/super-admin/agency-billing-monitor/utils/dateFormat";
import { InlineLoader } from "@/components/ui/loader";

type Props = {
	items: BillingMonitorHistoryItem[];
	isLoading: boolean;
	isFetching: boolean;
	error: unknown;
	page: number;
	totalPages: number;
	onPrevPage: () => void;
	onNextPage: () => void;
};

export function HistoryList({
	items,
	isLoading,
	isFetching,
	error,
	page,
	totalPages,
	onPrevPage,
	onNextPage,
}: Props) {
	if (isLoading) {
		return <InlineLoader text="Loading history..." />;
	}
	if (error) {
		return (
			<div className="py-20 text-center text-[#b42318] dark:text-[#f8a1a1]">Failed to load history.</div>
		);
	}
	if (items.length === 0) {
		return <div className="py-20 text-center text-[#5b636b] dark:text-[#9aa4a8]">No history found.</div>;
	}

	return (
		<div className="space-y-3">
			{items.map((h) => (
				<div
					key={h.id}
					className="flex items-center justify-between gap-4 rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10"
				>
					<div className="flex items-center gap-4">
						<div aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[#e0f3f3] text-[15px] font-medium text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
							{h.agencyName.charAt(0).toUpperCase()}
						</div>
						<p className="text-[15px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
							{h.agencyName}
						</p>
					</div>

					<div className="flex-1 grid grid-cols-3 gap-2 items-center max-w-[650px]">
						<div>
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Before</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								{normalizePlanLabel(h.before)}
							</p>
						</div>
						<div>
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">After</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								{normalizePlanLabel(h.after)}
							</p>
						</div>
						<div className="text-right">
							<p className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Activity</p>
							<p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
								{formatShortDate(
									new Date(
										h.activityDate ??
											h.createdAt ??
											new Date().toISOString()
									)
								)}
							</p>
							{h.action ? (
								<p className="text-[12px] text-[#5b636b] dark:text-[#9aa4a8] mt-0.5">
									{h.action}
								</p>
							) : null}
						</div>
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
