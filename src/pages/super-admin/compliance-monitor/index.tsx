import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, ShieldCheck, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { SearchSelect } from "@/components/ui/search-select";
import { Routes } from "@/routes/constants";
import {
  type ComplianceCategory,
  type ComplianceIssue,
  useGetComplianceAgenciesQuery,
  useGetComplianceDocumentsQuery,
  useGetComplianceEvvQuery,
  useGetComplianceNotesQuery,
  useGetComplianceOthersQuery,
  useSendClientComplianceAlertMutation,
  useSendComplianceAlertMutation,
} from "./complianceApi";
import {
  buildComplianceMonitorLocationSearch,
  buildScopedComplianceQuery,
  parseComplianceMonitorScope,
  parseComplianceMonitorTextSearch,
} from "./complianceMonitorScope";
import ComplianceIssueRow from "./components/ComplianceIssueRow";
import {
  ComplianceMonitorError,
  ComplianceMonitorSkeleton,
} from "./components/ComplianceMonitorStates";

const ITEMS_PER_PAGE = 10;

const CATEGORY_META: Record<
  ComplianceCategory,
  { tab: string; title: string; subtitle: string; empty: string }
> = {
  documents: {
    tab: "Documents",
    title: "Document alerts",
    subtitle: "Employee documents and client Form 485 issues",
    empty: "No document compliance issues found.",
  },
  notes: {
    tab: "Notes",
    title: "Note alerts",
    subtitle: "Documentation issues requiring agency attention",
    empty: "No note compliance issues found.",
  },
  evv: {
    tab: "EVV",
    title: "EVV alerts",
    subtitle: "Electronic visit verification issues",
    empty: "No EVV compliance issues found.",
  },
  others: {
    tab: "Other issues",
    title: "Other alerts",
    subtitle: "Other compliance issues across the network",
    empty: "No other compliance issues found.",
  },
};

const CATEGORIES = Object.keys(CATEGORY_META) as ComplianceCategory[];

export default function ComplianceMonitor() {
  const location = useLocation();
  const navigate = useNavigate();
  const requestedAgencyScope = parseComplianceMonitorScope(location.search);
  const urlTextSearch = parseComplianceMonitorTextSearch(location.search);
  const [activeTab, setActiveTab] =
    useState<ComplianceCategory>("documents");
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);
  const [sendingIssueIds, setSendingIssueIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [searchInput, setSearchInput] = useState(urlTextSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlTextSearch);
  const agencyQuery = useGetComplianceAgenciesQuery({}, {});
  const listedAgencyOptions = useMemo(() => {
    return (agencyQuery.data?.data ?? [])
      .filter((agency) => agency.status === "active")
      .map((agency) => ({ value: agency.id, label: agency.name }))
      .sort((left, right) => left.label.localeCompare(right.label));
  }, [agencyQuery.data?.data]);
  const listedRequestedAgency = requestedAgencyScope
    ? listedAgencyOptions.find(
        (candidate) => candidate.value === requestedAgencyScope.agencyId,
      )
    : undefined;
  const shouldValidateRequestedAgency =
    Boolean(requestedAgencyScope) && !listedRequestedAgency;
  const requestedAgencyQuery = useGetComplianceAgenciesQuery(
    {
      ids: requestedAgencyScope ? [requestedAgencyScope.agencyId] : [],
    },
    { skip: !shouldValidateRequestedAgency },
  );
  const hydratedRequestedAgency = shouldValidateRequestedAgency
    ? requestedAgencyQuery.data?.data
        .filter((agency) => agency.status === "active")
        .find((agency) => agency.id === requestedAgencyScope?.agencyId)
    : undefined;
  const hydratedRequestedOption = hydratedRequestedAgency
    ? { value: hydratedRequestedAgency.id, label: hydratedRequestedAgency.name }
    : undefined;
  const urlAgencyValidationStatus =
    !shouldValidateRequestedAgency
      ? null
      : requestedAgencyQuery.isError
        ? "error"
        : requestedAgencyQuery.data
          ? hydratedRequestedOption
            ? "valid"
            : "missing"
          : "loading";
  const validatedRequestedAgency =
    listedRequestedAgency || hydratedRequestedOption;
  const agencyOptions = useMemo(() => {
    if (!hydratedRequestedOption) return listedAgencyOptions;
    return [hydratedRequestedOption, ...listedAgencyOptions];
  }, [hydratedRequestedOption, listedAgencyOptions]);
  const agencyScope = useMemo(() => {
    return validatedRequestedAgency
      ? {
          agencyId: validatedRequestedAgency.value,
          agencyName: validatedRequestedAgency.label,
        }
      : null;
  }, [validatedRequestedAgency]);

  useEffect(() => {
    if (
      !requestedAgencyScope ||
      urlAgencyValidationStatus !== "missing"
    )
      return;
    const nextSearch = buildComplianceMonitorLocationSearch({
      scope: null,
      search: urlTextSearch,
    });
    navigate(`${location.pathname}${nextSearch}`, { replace: true });
  }, [
    location.pathname,
    navigate,
    requestedAgencyScope?.agencyId,
    urlTextSearch,
    urlAgencyValidationStatus,
  ]);

  useEffect(() => {
    setSearchInput(urlTextSearch);
    setDebouncedSearch(urlTextSearch);
  }, [urlTextSearch]);

  useEffect(() => {
    const normalizedSearch = searchInput.trim();
    if (normalizedSearch === debouncedSearch) return;

    const timer = window.setTimeout(() => {
      setDebouncedSearch(normalizedSearch);
      setCurrentPage(1);
      setExpandedIssueId(null);
      const nextSearch = buildComplianceMonitorLocationSearch({
        scope: agencyScope,
        search: normalizedSearch,
      });
      if (nextSearch !== location.search) {
        navigate(`${location.pathname}${nextSearch}`, { replace: true });
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [
    agencyScope?.agencyId,
    agencyScope?.agencyName,
    debouncedSearch,
    location.pathname,
    location.search,
    navigate,
    searchInput,
  ]);

  const queryParams = buildScopedComplianceQuery(
    { page: currentPage, limit: ITEMS_PER_PAGE },
    agencyScope,
    debouncedSearch,
  );

  const documentsQuery = useGetComplianceDocumentsQuery(queryParams, {
    skip: activeTab !== "documents",
  });
  const notesQuery = useGetComplianceNotesQuery(queryParams, {
    skip: activeTab !== "notes",
  });
  const evvQuery = useGetComplianceEvvQuery(queryParams, {
    skip: activeTab !== "evv",
  });
  const othersQuery = useGetComplianceOthersQuery(queryParams, {
    skip: activeTab !== "others",
  });
  const currentQuery = {
    documents: documentsQuery,
    notes: notesQuery,
    evv: evvQuery,
    others: othersQuery,
  }[activeTab];

  const [sendAlert] = useSendComplianceAlertMutation();
  const [sendClientAlert] = useSendClientComplianceAlertMutation();
  const currentData = currentQuery.data?.data ?? [];
  const pagination = currentQuery.data?.pagination;
  const totalPages = pagination?.totalPages ?? 1;
  const categoryMeta = CATEGORY_META[activeTab];

  const handleTabChange = (tab: ComplianceCategory) => {
    setActiveTab(tab);
    setCurrentPage(1);
    setExpandedIssueId(null);
  };

  const changePage = (page: number) => {
    setCurrentPage(page);
    setExpandedIssueId(null);
  };

  const navigateWithFilters = (
    scope: typeof agencyScope,
    search = searchInput,
  ) => {
    const nextSearch = buildComplianceMonitorLocationSearch({ scope, search });
    navigate(`${location.pathname}${nextSearch}`, { replace: true });
  };

  const handleAgencyChange = (agencyId: string) => {
    const selectedAgency = agencyOptions.find(
      (option) => option.value === agencyId,
    );
    const nextScope = selectedAgency
      ? { agencyId: selectedAgency.value, agencyName: selectedAgency.label }
      : null;

    setCurrentPage(1);
    setExpandedIssueId(null);
    navigateWithFilters(nextScope);
  };

  const clearAgencyScope = () => {
    setCurrentPage(1);
    setExpandedIssueId(null);
    navigateWithFilters(null);
  };

  const clearSearch = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setCurrentPage(1);
    setExpandedIssueId(null);
    navigateWithFilters(agencyScope, "");
  };

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setCurrentPage(1);
    setExpandedIssueId(null);
    navigate(location.pathname, { replace: true });
  };

  const hasFilters = Boolean(agencyScope || searchInput.trim());

  const handleSendAlert = async (issue: ComplianceIssue) => {
    if (sendingIssueIds.has(issue.id)) return;
    const clientId =
      issue.subjectType === "client" ? issue.clientId : undefined;
    if (issue.subjectType === "client" && !clientId) {
      toast.error("Client information is unavailable");
      return;
    }

    setSendingIssueIds((current) => new Set(current).add(issue.id));
    try {
      if (clientId) {
        const response = await sendClientAlert({ clientId }).unwrap();
        const administratorLabel =
          response.data.notifiedCount === 1
            ? "agency administrator"
            : "agency administrators";
        const skippedLabel =
          response.data.skippedCount === 1
            ? "administrator"
            : "administrators";
        const skippedCopy = response.data.skippedCount
          ? `; ${response.data.skippedCount} ${skippedLabel} could not receive it`
          : "";
        toast.success(
          `Alert sent to ${response.data.notifiedCount} ${administratorLabel}${skippedCopy}`,
        );
      } else {
        await sendAlert({
          userId: issue.userId,
          category: activeTab,
          issueType: issue.issueType,
          documentType: issue.documentType,
          details: issue.details,
        }).unwrap();
        toast.success("Compliance alert sent successfully");
      }
    } catch (error: unknown) {
      const message = (error as { data?: { error?: string } })?.data?.error;
      toast.error(message || "Failed to send alert");
    } finally {
      setSendingIssueIds((current) => {
        const next = new Set(current);
        next.delete(issue.id);
        return next;
      });
    }
  };

  const handleSeeDoc = (issue: ComplianceIssue) => {
    window.open(issue.fileUrl, "_blank", "noopener,noreferrer");
  };

  const handleViewClient = (issue: ComplianceIssue) => {
    if (!issue.clientId) return;
    navigate(
      Routes.superAdmin.clientDetails.replace(":clientId", issue.clientId),
    );
  };

  return (
    <main className="min-w-0 space-y-6">
      <AgencyPageHeader
        icon={ShieldCheck}
        title="Compliance Monitor"
        description="Review compliance issues and notify the right agency team."
      />

      <section
        aria-label="Compliance filters"
        className="min-w-0"
      >
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.72fr)_auto] lg:items-end">
          <div className="min-w-0">
            <label
              htmlFor="compliance-search"
              className="mb-1.5 block text-[12px] font-medium text-[#4b535b] dark:text-[#9aa4a8]"
            >
              Search issues
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b636b] dark:text-[#9aa4a8]"
              />
              <input
                id="compliance-search"
                type="search"
                aria-label="Search compliance issues"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setCurrentPage(1);
                  setExpandedIssueId(null);
                }}
                placeholder="Search by name, email, or agency"
                className="h-11 w-full rounded-[10px] border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#151c22] py-3 pl-10 pr-11 text-sm text-[#10141A] dark:text-[#f4f6f7] outline-none transition placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8] focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:bg-white dark:focus:bg-[#1b232b] focus:ring-2 focus:ring-[#007679]/15"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear compliance search"
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5b636b] dark:text-[#9aa4a8] transition hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 hover:text-[#007679] dark:hover:text-[#7fd3d3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679]"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <label className="mb-1.5 block text-[12px] font-medium text-[#4b535b] dark:text-[#9aa4a8]">
              Agency
            </label>
            <SearchSelect
              options={agencyOptions}
              value={agencyScope?.agencyId || ""}
              onChange={handleAgencyChange}
              placeholder={
                agencyQuery.isLoading ? "Loading agencies..." : "All agencies"
              }
              searchPlaceholder="Search active agencies"
              emptyMessage="No active agencies found"
              disabled={agencyQuery.isLoading || agencyQuery.isError}
            />
            {agencyQuery.isError && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#b42318] dark:text-[#f8a1a1]">
                <span>Couldn't load agencies.</span>
                <button
                  type="button"
                  aria-label="Retry agency filter"
                  onClick={() => void agencyQuery.refetch()}
                  className="font-semibold text-[#007679] dark:text-[#7fd3d3] underline decoration-[#007679] dark:decoration-[#7fd3d3] underline-offset-2"
                >
                  Retry
                </button>
              </div>
            )}
            {urlAgencyValidationStatus === "error" && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#b42318] dark:text-[#f8a1a1]">
                  <span>Couldn't verify the selected agency.</span>
                  <button
                    type="button"
                    aria-label="Retry selected agency validation"
                    onClick={() => void requestedAgencyQuery.refetch()}
                    className="font-semibold text-[#007679] dark:text-[#7fd3d3] underline decoration-[#007679] dark:decoration-[#7fd3d3] underline-offset-2"
                  >
                    Retry
                  </button>
                </div>
              )}
          </div>

          {hasFilters && (
            <Button
              type="button"
              variant="outline"
              onClick={clearFilters}
              className="h-11 w-full rounded-[10px] border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-transparent text-[#007679] dark:text-[#7fd3d3] hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 lg:w-auto"
            >
              <X aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>

        {agencyScope && (
          <div className="mt-4 flex flex-col gap-3 border-t border-[#e4e7ea] dark:border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-[#10141a] dark:text-[#f4f6f7]" aria-live="polite">
              Showing compliance issues for {agencyScope.agencyName}
            </p>
            <button
              type="button"
              onClick={clearAgencyScope}
              className="w-fit text-sm font-semibold text-[#007679] dark:text-[#7fd3d3] underline decoration-[#007679] dark:decoration-[#7fd3d3] underline-offset-4"
            >
              Clear agency only
            </button>
          </div>
        )}
      </section>
      <div
        role="tablist"
        aria-label="Compliance issue categories"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-[12px] bg-[#f4f5f6] p-1 dark:bg-white/5"
      >
        {CATEGORIES.map((category) => {
          const active = activeTab === category;
          return (
            <Button
              key={category}
              id={`compliance-tab-${category}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="compliance-results"
              variant="ghost"
              onClick={() => handleTabChange(category)}
              className={
                "h-9 shrink-0 rounded-[9px] px-3.5 text-[14px] " +
                (active
                  ? "bg-[#003839] font-medium text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] hover:bg-[#003839] hover:text-white dark:bg-[#0f7e7d] dark:hover:bg-[#0f7e7d]"
                  : "font-normal text-[#4b535b] hover:bg-transparent hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:bg-transparent dark:hover:text-[#f4f6f7]")
              }
            >
              {CATEGORY_META[category].tab}
            </Button>
          );
        })}
      </div>

      <section
        id="compliance-results"
        role="tabpanel"
        aria-labelledby={`compliance-tab-${activeTab}`}
        className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-4 sm:p-6"
      >
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              {categoryMeta.title}
            </h2>
            <p className="mt-1 text-sm text-[#5b636b] dark:text-[#9aa4a8]">
              {categoryMeta.subtitle}
            </p>
          </div>
          {pagination && (
            <span className="w-fit rounded-full bg-[#e0f3f3] dark:bg-[#0f7e7d]/20 px-3 py-1.5 text-xs font-semibold text-[#007679] dark:text-[#7fd3d3]">
              {pagination.total} {pagination.total === 1 ? "issue" : "issues"}
            </span>
          )}
        </div>

        {currentQuery.isLoading ? (
          <ComplianceMonitorSkeleton />
        ) : currentQuery.isError ? (
          <ComplianceMonitorError
            message={`We couldn't load ${categoryMeta.title.toLowerCase()}.`}
            retryLabel={`Retry ${categoryMeta.title.toLowerCase()}`}
            onRetry={() => void currentQuery.refetch()}
          />
        ) : currentData.length === 0 ? (
          <div className="rounded-2xl border border-[#e4e7ea] dark:border-white/10 bg-[#f4f5f6] dark:bg-white/5 p-6 text-center text-sm text-[#5b636b] dark:text-[#9aa4a8]">
            {categoryMeta.empty}
          </div>
        ) : (
          <div className="space-y-3">
            {currentData.map((issue) => (
              <ComplianceIssueRow
                key={issue.id}
                issue={issue}
                category={activeTab}
                expanded={expandedIssueId === issue.id}
                sending={sendingIssueIds.has(issue.id)}
                onToggle={() =>
                  setExpandedIssueId((current) =>
                    current === issue.id ? null : issue.id,
                  )
                }
                onViewDocument={handleSeeDoc}
                onViewClient={handleViewClient}
                onSendAlert={handleSendAlert}
              />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Compliance pagination"
            className="mt-6 flex items-center justify-center gap-3"
          >
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Previous compliance page"
              disabled={currentPage === 1}
              onClick={() => changePage(Math.max(1, currentPage - 1))}
              className="border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] text-[#10141A] dark:text-[#f4f6f7]"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <p className="min-w-16 text-center text-sm font-semibold text-[#10141A] dark:text-[#f4f6f7]">
              {currentPage}{" "}
              <span className="font-normal text-[#5b636b] dark:text-[#9aa4a8]">
                of {totalPages}
              </span>
            </p>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Next compliance page"
              disabled={currentPage === totalPages}
              onClick={() =>
                changePage(Math.min(totalPages, currentPage + 1))
              }
              className="border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] text-[#10141A] dark:text-[#f4f6f7]"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </nav>
        )}
      </section>
    </main>
  );
}
