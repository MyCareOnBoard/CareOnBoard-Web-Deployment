import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ADMIN_HEADER_LAYOUT_CLASS } from "../shift-management/ShiftManagementHeader";
import { BILLING_CONTROL_GRID_CLASS, BILLING_NAV_CLASS } from "./BillingManagementHeader";

export default function BillingWorkspaceSkeleton() {
  return (
    <div className="space-y-5 pb-6" aria-label="Loading billing workspace" aria-busy="true">
      <div data-testid="billing-skeleton-header" className="border-b border-[#eceef0] pb-6 dark:border-white/10">
        <div data-testid="billing-skeleton-header-layout" className={cn("flex flex-col gap-4", ADMIN_HEADER_LAYOUT_CLASS)}>
          <div className="flex min-w-0 items-center gap-4">
            <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
            <div className="min-w-0">
              <Skeleton className="h-8 w-64 max-w-full rounded" />
              <Skeleton className="mt-2 h-4 w-80 max-w-full rounded" />
            </div>
          </div>
          <div data-testid="billing-skeleton-controls" className={BILLING_CONTROL_GRID_CLASS}>
            {["agency", "dates", "mode"].map((control, index) => (
              <div
                key={control}
                data-testid="billing-skeleton-control"
                className={index === 2 ? "min-w-0 sm:col-span-2 lg:col-span-1" : "min-w-0"}
              >
                <Skeleton className="mb-1.5 h-3 w-24 rounded" />
                <Skeleton className="h-11 w-full rounded-[10px]" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div data-testid="billing-skeleton-nav" className={BILLING_NAV_CLASS}>
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-24 rounded-[9px]" />
        ))}
      </div>

      <div data-testid="billing-skeleton-kpis" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-4">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="mt-3 h-8 w-32 rounded" />
          </div>
        ))}
      </div>

      <div data-testid="billing-skeleton-content">
        <Skeleton className="h-[28rem] w-full rounded-[16px]" />
      </div>
    </div>
  );
}
