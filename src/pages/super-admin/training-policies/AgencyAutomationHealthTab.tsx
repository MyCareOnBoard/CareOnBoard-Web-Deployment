import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";
import { AgencyStatCard } from "@/components/agency/AgencyShell";
import {
  AgencyFilterSelect,
  AgencyListCard,
  AgencyPagination,
  AgencyPill,
  AgencySearchField,
  agencyOutlineButton,
  agencyRowLink,
  agencyTd,
  agencyTh,
  agencyTheadRow,
  agencyTr,
  type AgencyTone,
} from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";
import {
  parseTrainingPolicyApiError,
  useGetOversightAgenciesQuery,
  type AgencyHealthItem,
  type AgencyHealthStatus,
} from "@/lib/api/superAdminTrainingPolicies";
import { AgencyDiagnosticsDrawer } from "./AgencyDiagnosticsDrawer";

const PAGE_LIMIT = 20;

const HEALTH_BADGE: Record<AgencyHealthStatus, { tone: AgencyTone; label: string }> = {
  healthy: { tone: "green", label: "Healthy" },
  syncing: { tone: "teal", label: "Syncing" },
  attention: { tone: "amber", label: "Attention" },
  error: { tone: "red", label: "Error" },
};

export function AgencyAutomationHealthTab() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState<"all" | AgencyHealthStatus>("all");
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null]);
  const [selectedAgency, setSelectedAgency] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setCursorStack([null]);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  const currentCursor = cursorStack[cursorStack.length - 1];
  const currentPage = cursorStack.length;

  const queryParams = useMemo(() => {
    const params: { limit: number; cursor?: string; search?: string } = {
      limit: PAGE_LIMIT,
    };
    if (currentCursor) params.cursor = currentCursor;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [currentCursor, debouncedSearch]);

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetOversightAgenciesQuery(queryParams);

  const payload = data?.data;
  const items = payload?.items ?? [];

  const filteredItems = useMemo(() => {
    if (healthFilter === "all") return items;
    return items.filter((item) => item.healthStatus === healthFilter);
  }, [items, healthFilter]);

  const stats = useMemo(() => {
    let healthy = 0;
    let syncing = 0;
    let attention = 0;
    let errored = 0;
    for (const item of items) {
      if (item.healthStatus === "healthy") healthy++;
      else if (item.healthStatus === "syncing") syncing++;
      else if (item.healthStatus === "attention") attention++;
      else errored++;
    }
    return { total: items.length, healthy, syncing, attention, errored };
  }, [items]);

  const handlePageChange = (nextPage: number) => {
    if (nextPage < currentPage && cursorStack.length > 1) {
      setCursorStack((prev) => prev.slice(0, Math.max(1, nextPage)));
    } else if (nextPage > currentPage && payload?.pagination.nextCursor) {
      setCursorStack((prev) => [...prev, payload.pagination.nextCursor]);
    }
  };

  const openDiagnostics = (item: AgencyHealthItem) => {
    setSelectedAgency({
      id: item.agencyId,
      name: item.agencyName || item.agencyId,
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AgencyStatCard
          icon={Activity}
          label="Agencies on page"
          value={stats.total}
          footnote={`Active platform catalog v${payload?.activeCatalogVersion ?? 1}`}
        />
        <AgencyStatCard
          icon={CheckCircle2}
          label="Healthy"
          value={stats.healthy}
          footnote="Up to date, valid timezone & active monitoring"
        />
        <AgencyStatCard
          icon={Clock}
          label="Syncing / Attention"
          value={stats.syncing + stats.attention}
          footnote={`${stats.syncing} syncing · ${stats.attention} monitoring paused`}
        />
        <AgencyStatCard
          icon={AlertCircle}
          label="Errors"
          value={stats.errored}
          footnote="Invalid timezone or errored work items"
        />
      </div>

      <AgencyListCard label="Agency training automation health">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <AgencySearchField
              label="Search agencies"
              value={searchInput}
              onChange={setSearchInput}
              placeholder="Search agency name or ID..."
              className="w-full sm:w-[260px]"
            />
            <AgencyFilterSelect
              label="Health"
              value={healthFilter}
              onChange={(val) => setHealthFilter(val as "all" | AgencyHealthStatus)}
              options={[
                { value: "all", label: "All statuses" },
                { value: "error", label: "Error" },
                { value: "syncing", label: "Syncing" },
                { value: "attention", label: "Attention" },
                { value: "healthy", label: "Healthy" },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(agencyOutlineButton, "h-10 shrink-0")}
          >
            <RefreshCw
              aria-hidden="true"
              className={cn("h-4 w-4", isFetching && "animate-spin")}
            />
            Refresh health
          </button>
        </div>

        {isError ? (
          <div className="p-6 text-center">
            <p className="text-[14px] font-medium text-[#b42318] dark:text-[#f8a1a1]">
              {parseTrainingPolicyApiError(
                error,
                "Failed to load agency automation health.",
              ).message}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className={cn(agencyOutlineButton, "mt-3 h-9 text-[13px]")}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse">
                <thead>
                  <tr className={agencyTheadRow}>
                    <th className={agencyTh}>Agency</th>
                    <th className={agencyTh}>Health</th>
                    <th className={agencyTh}>Catalog version</th>
                    <th className={agencyTh}>Inventory &amp; lease</th>
                    <th className={agencyTh}>Work queue</th>
                    <th className={agencyTh}>Timezone &amp; monitoring</th>
                    <th className={cn(agencyTh, "text-right")}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, idx) => (
                      <tr key={idx} className={agencyTr}>
                        <td colSpan={7} className="px-4 py-3">
                          <div className="h-8 animate-pulse rounded bg-[#eef0f2] dark:bg-white/10" />
                        </td>
                      </tr>
                    ))
                  ) : filteredItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-[14px] text-[#5b636b] dark:text-[#9aa4a8]"
                      >
                        No agencies match the current health filter.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => {
                      const health = HEALTH_BADGE[item.healthStatus];
                      return (
                        <tr
                          key={item.agencyId}
                          onClick={() => openDiagnostics(item)}
                          className={cn(agencyTr, "cursor-pointer")}
                        >
                          <td className={agencyTd}>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                {item.agencyName || item.agencyId}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11.5px] text-[#6b737a] dark:text-[#9aa4a8]">
                                  {item.agencyId}
                                </span>
                                {item.supportedClientTypes.map((program) => (
                                  <span
                                    key={program}
                                    className="rounded bg-[#eef0f2] px-1.5 py-0.5 text-[10.5px] font-semibold uppercase text-[#4b535b] dark:bg-white/10 dark:text-[#c9d1d4]"
                                  >
                                    {program}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </td>

                          <td className={agencyTd}>
                            <AgencyPill tone={health.tone}>{health.label}</AgencyPill>
                          </td>

                          <td className={agencyTd}>
                            <AgencyPill
                              tone={item.automation.catalogUpToDate ? "green" : "amber"}
                            >
                              {item.automation.catalogUpToDate
                                ? `Up to date (v${item.automation.appliedCatalogVersion})`
                                : `Behind (v${item.automation.appliedCatalogVersion} / v${item.automation.activeCatalogVersion})`}
                            </AgencyPill>
                          </td>

                          <td className={agencyTd}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <AgencyPill
                                tone={
                                  item.automation.inventoryComplete ? "green" : "teal"
                                }
                              >
                                {item.automation.inventoryComplete
                                  ? "Complete"
                                  : "Sweeping"}
                              </AgencyPill>
                              {item.automation.leaseActive && (
                                <AgencyPill tone="slate">Lease active</AgencyPill>
                              )}
                            </div>
                          </td>

                          <td className={cn(agencyTd, "text-[13px]")}>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{item.automation.pendingWorkCount} pending</span>
                              {item.automation.erroredWorkCount > 0 && (
                                <AgencyPill tone="red">
                                  {item.automation.erroredWorkCount} errors
                                </AgencyPill>
                              )}
                            </div>
                          </td>

                          <td className={cn(agencyTd, "text-[13px]")}>
                            <div className="flex flex-col gap-1">
                              {item.timezone.valid ? (
                                <span className="text-[#10141a] dark:text-[#e6eaec]">
                                  {item.timezone.value}
                                </span>
                              ) : (
                                <AgencyPill tone="red">
                                  Invalid timezone
                                  {item.timezone.value ? `: ${item.timezone.value}` : ""}
                                </AgencyPill>
                              )}
                              <div>
                                <AgencyPill
                                  tone={item.monitoring.enabled ? "green" : "amber"}
                                >
                                  Monitoring: {item.monitoring.state}
                                </AgencyPill>
                              </div>
                            </div>
                          </td>

                          <td
                            className={cn(agencyTd, "whitespace-nowrap text-right")}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openDiagnostics(item)}
                              className={agencyRowLink}
                              aria-label={`Inspect diagnostics for ${item.agencyName || item.agencyId}`}
                            >
                              Diagnostics
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <AgencyPagination
              summary={`Page ${currentPage} · Showing ${filteredItems.length} agenc${filteredItems.length === 1 ? "y" : "ies"} (max ${PAGE_LIMIT} per page)`}
              page={currentPage}
              hasNext={Boolean(payload?.pagination.hasMore)}
              onPage={handlePageChange}
              disabled={isFetching}
            />
          </>
        )}
      </AgencyListCard>

      <AgencyDiagnosticsDrawer
        agencyId={selectedAgency?.id ?? null}
        agencyName={selectedAgency?.name}
        onClose={() => setSelectedAgency(null)}
      />
    </div>
  );
}
