import { useEffect, useMemo, useState } from "react";
import { format, subDays } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Search,
} from "lucide-react";
import { Link } from "react-router";

import AnalyticsMetricCard, {
  AnalyticsMetricCardSkeleton,
  type TrendSentiment,
} from "@/components/analytics/AnalyticsMetricCard";
import ComparisonSparkline from "@/components/analytics/ComparisonSparkline";
import ComplianceBreakdownChart from "@/components/compliance/ComplianceBreakdownChart";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DotGridIcon, menuItemClassName } from "@/components/ui/dot-grid-menu";
import { agencyMenuContent, agencyRowMenuButton } from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import AnalyticsDateRangeModal from "@/pages/agency/analytics/components/AnalyticsDateRangeModal";
import { Routes } from "@/routes/constants";
import {
  type AgencyComplianceRow,
  type ComplianceMode,
  type ComplianceSortBy,
  type ComplianceSortOrder,
  type ComplianceTrendMetric,
  type ComplianceTrends,
  useGetAgencyComplianceQuery,
  useGetNetworkComplianceSummaryQuery,
} from "../api";

const PAGE_SIZE = 20;

// Keep this full class literal shared by the header, rows, and skeleton rows so
// Tailwind generates one aligned responsive table grid.
const AGENCY_GRID =
  "gap-2 md:grid-cols-[minmax(180px,2fr)_minmax(100px,1fr)_120px_90px_100px_56px]";

type DateRange = {
  startDate: string;
  endDate: string;
};

function defaultDateRange(): DateRange {
  const today = new Date();
  return {
    startDate: format(subDays(today, 30), "yyyy-MM-dd"),
    endDate: format(today, "yyyy-MM-dd"),
  };
}

function formatRangeParts(range: DateRange) {
  return {
    start: format(new Date(range.startDate + "T00:00:00"), "MMM d"),
    end: format(new Date(range.endDate + "T00:00:00"), "MMM d, yyyy"),
  };
}

function formatProgram(program: string) {
  return program.toUpperCase();
}

function monitorUrl(agency: AgencyComplianceRow) {
  const query = new URLSearchParams({
    agencyId: agency.agencyId,
    agencyName: agency.agencyName,
  });
  return Routes.superAdmin.complianceMonitor + "?" + query.toString();
}

function SummaryLoading() {
  return (
    <div
      aria-label="Loading network compliance summary"
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} data-testid="network-summary-skeleton">
            <AnalyticsMetricCardSkeleton withHelper />
          </div>
        ))}
      </div>
      <div className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-6">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48 rounded-2xl" />
          <div className="space-y-3">
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-12 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

function AgencySkeletonRow() {
  return (
    <div
      data-testid="agency-compliance-skeleton-row"
      className={
        "grid grid-cols-1 border-b border-[#e4e7ea] dark:border-white/10 px-4 py-4 md:items-center " +
        AGENCY_GRID
      }
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-24 md:hidden" />
      </div>
      <Skeleton className="mt-3 h-6 w-16 rounded-full md:mt-0" />
      <Skeleton className="mt-3 h-7 w-16 rounded-full md:mt-0" />
      <Skeleton className="mt-3 h-4 w-8 md:mt-0" />
      <Skeleton className="mt-3 h-4 w-12 md:mt-0" />
      <Skeleton className="mt-3 h-8 w-8 md:mt-0" />
    </div>
  );
}

function ErrorState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-[#fdf2f1] dark:bg-[#ff6b5e]/10 p-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#b42318] dark:text-[#f8a1a1]" />
        <p className="text-sm font-medium text-[#b42318] dark:text-[#f8a1a1]">{message}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        aria-label={retryLabel}
        onClick={onRetry}
        className="border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-white dark:bg-[#1b232b] text-[#b42318] dark:text-[#f8a1a1] hover:bg-[#fdf2f1] dark:hover:bg-[#ff6b5e]/10"
      >
        Try again
      </Button>
    </div>
  );
}

function metricSentiment(
  trend: number,
  lowerIsBetter: boolean,
): TrendSentiment {
  if (trend === 0) {
    return "neutral";
  }

  return (lowerIsBetter ? trend < 0 : trend > 0)
    ? "improvement"
    : "regression";
}

function trendColor(sentiment: TrendSentiment) {
  if (sentiment === "improvement") {
    return "#12B5B0";
  }
  if (sentiment === "regression") {
    return "#E5484D";
  }
  return "#808081";
}

function rateClasses(rate: number) {
  if (rate < 75) {
    return "border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-[#fdf2f1] dark:bg-[#ff6b5e]/10 text-[#b42318] dark:text-[#f8a1a1]";
  }
  if (rate < 90) {
    return "border-[#ecd58a] dark:border-[#e0b400]/30 bg-[#fcf5dc] dark:bg-[#e0b400]/15 text-[#7a5800] dark:text-[#f0cf6b]";
  }
  return "border-[#bfe3e2] dark:border-[#0f7e7d]/40 bg-[#e0f3f3] dark:bg-[#0f7e7d]/20 text-[#007679] dark:text-[#7fd3d3]";
}

export default function NetworkComplianceSection() {
  const initialRange = useMemo(defaultDateRange, []);
  const [dateRange, setDateRange] = useState<DateRange>(initialRange);
  const [draftDateRange, setDraftDateRange] =
    useState<DateRange>(initialRange);
  const [showDateModal, setShowDateModal] = useState(false);
  const [mode, setMode] = useState<"all" | ComplianceMode>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] =
    useState<ComplianceSortBy>("complianceRate");
  const [sortOrder, setSortOrder] =
    useState<ComplianceSortOrder>("asc");
  const [page, setPage] = useState(1);
  const [expandedAgencyId, setExpandedAgencyId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const scope = {
    ...dateRange,
    ...(mode === "all" ? {} : { mode }),
  };

  const summaryQuery = useGetNetworkComplianceSummaryQuery(scope);
  const agencyQuery = useGetAgencyComplianceQuery({
    ...scope,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    sortBy,
    sortOrder,
    page,
    limit: PAGE_SIZE,
  });

  const formattedRange = formatRangeParts(dateRange);
  const aggregate = summaryQuery.data?.data.aggregate;
  const summaryTrends = summaryQuery.data?.data.trends;
  const summaryCards = useMemo(() => {
    if (!aggregate) {
      return [];
    }

    const fallbackMetric = (value: number): ComplianceTrendMetric => ({
      trend: 0,
      sparkline: [{ value }, { value }],
    });
    const makeCard = (
      key: keyof ComplianceTrends,
      label: string,
      value: number,
      formattedValue: string,
      helper: string,
      lowerIsBetter = false,
    ) => {
      const metric = summaryTrends?.[key] ?? fallbackMetric(value);
      const sentiment = metricSentiment(metric.trend, lowerIsBetter);
      return {
        key,
        label,
        value: formattedValue,
        helper,
        metric,
        sentiment,
      };
    };

    return [
      makeCard(
        "complianceRate",
        "Compliance rate",
        aggregate.complianceRate,
        aggregate.complianceRate + "%",
        aggregate.nonCompliantPeople +
          " of " +
          aggregate.populationTotal +
          " people have an issue",
      ),
      makeCard(
        "totalIssues",
        "Total issues",
        aggregate.totalIssues,
        String(aggregate.totalIssues),
        "Issues found in the selected period",
        true,
      ),
      makeCard(
        "agenciesWithIssues",
        "Agencies with issues",
        aggregate.agenciesWithIssues,
        String(aggregate.agenciesWithIssues),
        "Active agencies requiring attention",
        true,
      ),
      makeCard(
        "populationTotal",
        "Measured population",
        aggregate.populationTotal,
        String(aggregate.populationTotal),
        "Staff and clients included",
      ),
    ];
  }, [aggregate, summaryTrends]);
  const agencies = agencyQuery.data?.data ?? [];
  const pagination = agencyQuery.data?.pagination;
  const summaryLoading =
    summaryQuery.isLoading ||
    (summaryQuery.isFetching && !summaryQuery.data);
  const agenciesLoading =
    agencyQuery.isLoading || (agencyQuery.isFetching && !agencyQuery.data);

  const updateSort = (value: string) => {
    const [nextSortBy, nextSortOrder] = value.split(":") as [
      ComplianceSortBy,
      ComplianceSortOrder,
    ];
    setSortBy(nextSortBy);
    setSortOrder(nextSortOrder);
    setPage(1);
  };

  return (
    <section
      aria-labelledby="network-compliance-title"
      className="min-w-0 space-y-4"
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2
            id="network-compliance-title"
            className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]"
          >
            Network compliance
          </h2>
          <p className="mt-0.5 max-w-2xl text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
            A population-weighted view of staff and client compliance across
            active agencies in the network.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button
            type="button"
            aria-label={`${formattedRange.start} to ${formattedRange.end}`}
            variant="outline"
            onClick={() => {
              setDraftDateRange(dateRange);
              setShowDateModal(true);
            }}
            className="justify-start"
          >
            <CalendarDays className="h-4 w-4 text-[#007679] dark:text-[#7fd3d3]" />
            <span className="inline-flex items-center gap-1.5">
              <span>{formattedRange.start}</span>
              <span className="sr-only">to</span>
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 text-[#5b636b] dark:text-[#9aa4a8]"
              />
              <span>{formattedRange.end}</span>
            </span>
          </Button>

          <Select
            value={mode}
            onValueChange={(value) => {
              setMode(value as "all" | ComplianceMode);
              setPage(1);
            }}
          >
            <SelectTrigger
              aria-label="Filter by program"
              className="h-10 w-full rounded-[10px] border-[#dcdfe2] bg-white dark:border-white/15 dark:bg-[#151c22] sm:w-[170px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All programs</SelectItem>
              <SelectItem value="hha">HHA</SelectItem>
              <SelectItem value="ddd">DDD</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {summaryLoading ? (
        <SummaryLoading />
      ) : summaryQuery.isError ? (
        <ErrorState
          message="We couldn't load the network compliance summary. Try again."
          retryLabel="Retry network summary"
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : aggregate ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <AnalyticsMetricCard
                key={card.key}
                value={card.value}
                label={card.label}
                trend={card.metric.trend}
                sentiment={card.sentiment}
                helper={card.helper}
                graph={
                  <ComparisonSparkline
                    data={card.metric.sparkline}
                    color={trendColor(card.sentiment)}
                  />
                }
              />
            ))}
          </div>

          <div className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-5">
            <div className="mb-5">
              <h3 className="text-base font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                Compliance insights
              </h3>
              <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                Issue distribution across the selected network scope
              </p>
            </div>
            {aggregate.populationTotal === 0 ? (
              <p className="rounded-2xl bg-[#f4f5f6] dark:bg-white/5 p-5 text-sm text-[#5b636b] dark:text-[#9aa4a8]">
                No measured staff or clients in this scope.
              </p>
            ) : aggregate.totalIssues === 0 ? (
              <p className="rounded-2xl border border-[#bfe5cc] dark:border-[#30a46c]/30 bg-[#e6f6ec] dark:bg-[#30a46c]/15 p-5 text-sm font-medium text-[#1a7f37] dark:text-[#7ee2a8]">
                No compliance issues found for this scope.
              </p>
            ) : (
              <ComplianceBreakdownChart
                total={aggregate.totalIssues}
                data={aggregate.breakdown}
                mode={mode === "all" ? undefined : mode}
              />
            )}
          </div>
        </>
      ) : null}

      <div className="min-w-0 overflow-hidden rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b]">
        <div className="p-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                Compliance by agency
              </h3>
              <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                Agencies below 100% compliance, ordered by the attention they
                need.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="relative block">
                <span className="sr-only">Search agencies needing attention</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6b737a]" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search agencies"
                  className="h-10 w-full rounded-[10px] border-[#dcdfe2] pl-10 dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7] sm:w-[230px]"
                />
              </label>

              <Select
                value={sortBy + ":" + sortOrder}
                onValueChange={updateSort}
              >
                <SelectTrigger
                  aria-label="Sort agencies"
                  className="h-10 w-full rounded-[10px] border-[#dcdfe2] bg-white dark:border-white/15 dark:bg-[#151c22] sm:w-[215px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="complianceRate:asc">
                    Compliance: lowest first
                  </SelectItem>
                  <SelectItem value="complianceRate:desc">
                    Compliance: highest first
                  </SelectItem>
                  <SelectItem value="totalIssues:desc">
                    Issues: most first
                  </SelectItem>
                  <SelectItem value="agencyName:asc">
                    Agency name: A to Z
                  </SelectItem>
                  <SelectItem value="populationTotal:desc">
                    Population: largest first
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {pagination && !agenciesLoading && !agencyQuery.isError && (
            <p className="mt-4 text-xs font-medium text-[#5b636b] dark:text-[#9aa4a8]">
              {pagination.total}{" "}
              {pagination.total === 1 ? "agency" : "agencies"} requiring
              attention
            </p>
          )}
        </div>

        <div
          className={
            "hidden grid-cols-1 border-y border-[#eceef0] bg-[#f8f9fa] px-4 py-2.5 text-[13px] text-[#4b535b] dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8] md:grid " +
            AGENCY_GRID
          }
        >
          <span>Agency</span>
          <span>Programs</span>
          <span>Compliance</span>
          <span>Issues</span>
          <span>Population</span>
          <span className="sr-only">Actions</span>
        </div>

        {agenciesLoading ? (
          <div aria-label="Loading agency compliance results">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <AgencySkeletonRow key={item} />
            ))}
          </div>
        ) : agencyQuery.isError ? (
          <div className="p-5">
            <ErrorState
              message="We couldn't load agency compliance results. Try again."
              retryLabel="Retry agency results"
              onRetry={() => void agencyQuery.refetch()}
            />
          </div>
        ) : agencies.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e0f3f3] dark:bg-[#0f7e7d]/20">
              <Building2 className="h-5 w-5 text-[#007679] dark:text-[#7fd3d3]" />
            </span>
            <p className="mt-4 text-sm font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              {debouncedSearch
                ? "No agencies match your search."
                : "Every agency in this scope is fully compliant."}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-[#5b636b] dark:text-[#9aa4a8]">
              Only agencies below 100% compliance appear in this table.
            </p>
          </div>
        ) : (
          <div>
            {agencies.map((agency) => {
              const isExpanded = expandedAgencyId === agency.agencyId;
              return (
                <AgencyRows
                  key={agency.agencyId}
                  agency={agency}
                  isExpanded={isExpanded}
                  onToggle={() =>
                    setExpandedAgencyId(
                      isExpanded ? null : agency.agencyId,
                    )
                  }
                  mode={mode === "all" ? undefined : mode}
                />
              );
            })}
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between gap-4 border-t border-[#e4e7ea] dark:border-white/10 px-4 py-4">
            <p className="text-sm text-[#5b636b] dark:text-[#9aa4a8]">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Previous agency page"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-[8px]"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Next agency page"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-[8px]"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <AnalyticsDateRangeModal
        open={showDateModal}
        onClose={() => setShowDateModal(false)}
        values={draftDateRange}
        onChange={setDraftDateRange}
        onApply={(values) => {
          setDateRange(values);
          setPage(1);
        }}
      />
    </section>
  );
}

function AgencyRows({
  agency,
  isExpanded,
  onToggle,
  mode,
}: {
  agency: AgencyComplianceRow;
  isExpanded: boolean;
  onToggle: () => void;
  mode?: ComplianceMode;
}) {
  return (
    <>
      <div
        className={
          "grid grid-cols-1 border-t border-[#e4e7ea] dark:border-white/10 px-4 py-4 transition-colors first:border-t-0 md:items-center " +
          AGENCY_GRID +
          (isExpanded ? " bg-[#f8f9fa] dark:bg-white/5" : " hover:bg-[#f8f9fa] dark:hover:bg-white/5")
        }
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#10141a] dark:text-[#f4f6f7]">
            {agency.agencyName}
          </p>
          <p className="mt-1 text-xs text-[#5b636b] dark:text-[#9aa4a8] md:hidden">
            Agency requiring attention
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5 md:mt-0">
          <span className="mr-1 text-[11px] font-semibold uppercase text-[#5b636b] dark:text-[#9aa4a8] md:hidden">
            Programs
          </span>
          {agency.programs.length ? (
            agency.programs.map((program) => (
              <span
                key={program}
                className="rounded-full border border-[#e4e7ea] dark:border-white/10 bg-[#f4f5f6] dark:bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#4b535b] dark:text-[#9aa4a8]"
              >
                {formatProgram(program)}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#5b636b] dark:text-[#9aa4a8]">Not specified</span>
          )}
        </div>

        <div className="mt-3 md:mt-0">
          <span className="mr-2 text-[11px] font-semibold uppercase text-[#5b636b] dark:text-[#9aa4a8] md:hidden">
            Compliance
          </span>
          <span
            className={
              "inline-flex rounded-full border px-3 py-1 text-xs font-semibold " +
              rateClasses(agency.complianceRate)
            }
          >
            {agency.complianceRate}%
          </span>
        </div>

        <p className="mt-3 text-sm font-semibold text-[#10141a] dark:text-[#f4f6f7] md:mt-0">
          <span className="mr-2 text-[11px] font-semibold uppercase text-[#5b636b] dark:text-[#9aa4a8] md:hidden">
            Issues
          </span>
          {agency.totalIssues}
        </p>

        <p className="mt-3 text-sm text-[#10141a] dark:text-[#f4f6f7] md:mt-0">
          <span className="mr-2 text-[11px] font-semibold uppercase text-[#5b636b] dark:text-[#9aa4a8] md:hidden">
            Population
          </span>
          {agency.populationTotal}
        </p>

        <div className="mt-3 flex justify-end md:mt-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={"Agency actions for " + agency.agencyName}
                className={agencyRowMenuButton}
              >
                <DotGridIcon />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className={cn(agencyMenuContent, "z-[100]")}
            >
              <DropdownMenuItem
                className={menuItemClassName}
                onClick={onToggle}
              >
                <Eye className="mr-2 h-3.5 w-3.5" />
                {isExpanded ? "Hide breakdown" : "View breakdown"}
              </DropdownMenuItem>
              <DropdownMenuItem asChild className={menuItemClassName}>
                <Link to={monitorUrl(agency)}>
                  <ExternalLink className="mr-2 h-3.5 w-3.5" />
                  Open compliance monitor
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-[#eceef0] bg-[#f8f9fa] px-4 py-5 dark:border-white/10 dark:bg-white/5 sm:px-6">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[13px] font-medium text-[#007679] dark:text-[#7fd3d3]">
                {agency.agencyName}
              </p>
              <h4 className="mt-0.5 text-base font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                Agency issue breakdown
              </h4>
              <p className="mt-1 text-sm text-[#5b636b] dark:text-[#9aa4a8]">
                {agency.nonCompliantPeople} of {agency.populationTotal} people
                have at least one issue.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
            >
              <Link
                to={monitorUrl(agency)}
                aria-label={
                  "Open " + agency.agencyName + " in compliance monitor"
                }
              >
                Open compliance monitor
              </Link>
            </Button>
          </div>

          {agency.totalIssues === 0 ? (
            <p className="rounded-2xl border border-[#bfe5cc] dark:border-[#30a46c]/30 bg-[#e6f6ec] dark:bg-[#30a46c]/15 p-4 text-sm font-medium text-[#1a7f37] dark:text-[#7ee2a8]">
              No compliance issues found for this agency.
            </p>
          ) : (
            <ComplianceBreakdownChart
              total={agency.totalIssues}
              data={agency.breakdown}
              mode={mode}
            />
          )}
        </div>
      )}
    </>
  );
}
