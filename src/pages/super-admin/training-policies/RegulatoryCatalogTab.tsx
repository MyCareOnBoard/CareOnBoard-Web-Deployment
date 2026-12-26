import { useMemo, useState } from "react";
import { AlertTriangle, Lock, RefreshCw } from "lucide-react";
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
import type {
  CatalogRequirement,
  CourseSource,
  PlatformCatalogData,
  TrainingProgramKey,
} from "@/lib/api/superAdminTrainingPolicies";
import {
  formatProgramDeadlineSummary,
  getRequirementDraftStatus,
  isProtectedCpr,
  isProtectedDddGate,
  isProtectedRequirement,
  type RequirementDraftStatus,
} from "./catalogDiffUtils";

const ITEMS_PER_PAGE = 15;

interface RegulatoryCatalogTabProps {
  catalog: PlatformCatalogData;
  conflictRevision: number | null;
  onReloadCatalog: () => void;
  onEditRequirement: (requirement: CatalogRequirement) => void;
}

const STATUS_BADGE: Record<
  RequirementDraftStatus,
  { tone: AgencyTone; label: (activeVersion: number, nextVersion: number) => string }
> = {
  published: {
    tone: "green",
    label: (activeVersion) => `Published v${activeVersion}`,
  },
  added: {
    tone: "teal",
    label: (_activeVersion, nextVersion) => `Added in Draft v${nextVersion}`,
  },
  modified: {
    tone: "amber",
    label: (_activeVersion, nextVersion) => `Edited in Draft v${nextVersion}`,
  },
  retired: {
    tone: "red",
    label: (_activeVersion, nextVersion) => `Retired in Draft v${nextVersion}`,
  },
  reactivated: {
    tone: "teal",
    label: (_activeVersion, nextVersion) => `Reactivated in Draft v${nextVersion}`,
  },
};

export function RegulatoryCatalogTab({
  catalog,
  conflictRevision,
  onReloadCatalog,
  onEditRequirement,
}: RegulatoryCatalogTabProps) {
  const [programFilter, setProgramFilter] = useState<"all" | TrainingProgramKey>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | CourseSource>("all");
  const [stateFilter, setStateFilter] = useState<"active" | "changed" | "retired" | "all">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const activeVersion = catalog.active.version;
  const nextVersion = activeVersion + 1;
  const draftRequirements = catalog.draft.requirements;
  const activeRequirements = catalog.active.requirements;

  const allRequirements = useMemo(() => {
    return Object.values(draftRequirements).sort((left, right) => {
      const leftProtected = isProtectedRequirement(left.id, catalog.protectedRequirementIds, left) ? 0 : 1;
      const rightProtected = isProtectedRequirement(right.id, catalog.protectedRequirementIds, right) ? 0 : 1;
      if (leftProtected !== rightProtected) return leftProtected - rightProtected;
      return left.label.localeCompare(right.label);
    });
  }, [draftRequirements, catalog.protectedRequirementIds]);

  const counts = useMemo(() => {
    let ddd = 0;
    let hha = 0;
    let changed = 0;
    let retired = 0;
    for (const req of allRequirements) {
      if (req.retired) {
        retired++;
      } else {
        if (req.programs.ddd?.enabled) ddd++;
        if (req.programs.hha?.enabled) hha++;
      }
      const status = getRequirementDraftStatus(req.id, activeRequirements, draftRequirements);
      if (status !== "published") changed++;
    }
    return {
      totalActive: allRequirements.filter((r) => !r.retired).length,
      ddd,
      hha,
      changed,
      retired,
    };
  }, [allRequirements, activeRequirements, draftRequirements]);

  const filteredRequirements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRequirements.filter((req) => {
      const status = getRequirementDraftStatus(req.id, activeRequirements, draftRequirements);
      if (stateFilter === "active" && req.retired && status !== "retired") {
        return false;
      }
      if (stateFilter === "retired" && !req.retired) {
        return false;
      }
      if (stateFilter === "changed" && status === "published") {
        return false;
      }

      if (programFilter !== "all" && !req.programs[programFilter]?.enabled) {
        return false;
      }
      if (sourceFilter !== "all" && req.courseSource !== sourceFilter) {
        return false;
      }

      if (q) {
        const matches =
          req.label.toLowerCase().includes(q) ||
          req.id.toLowerCase().includes(q) ||
          req.courseSource.toLowerCase().includes(q) ||
          (req.programs.ddd?.policySource ?? "").toLowerCase().includes(q) ||
          (req.programs.hha?.policySource ?? "").toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [
    allRequirements,
    activeRequirements,
    draftRequirements,
    stateFilter,
    programFilter,
    sourceFilter,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRequirements.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(
    () =>
      filteredRequirements.slice(
        (safePage - 1) * ITEMS_PER_PAGE,
        safePage * ITEMS_PER_PAGE,
      ),
    [filteredRequirements, safePage],
  );

  const handleProgramChange = (next: "all" | TrainingProgramKey) => {
    setProgramFilter(next);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-4">
      {conflictRevision !== null && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[12px] border border-[#f0d58c] bg-[#fff8e6] px-4 py-3 text-[13px] text-[#6b4c00] sm:flex-row sm:items-center sm:justify-between dark:border-[#e0b400]/40 dark:bg-[#e0b400]/10 dark:text-[#f4d678]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Draft out of sync:</strong> Another Super Admin updated the catalog draft to revision{" "}
              <code className="font-mono font-semibold">#{conflictRevision}</code>. Reload the latest draft before saving or publishing.
            </span>
          </div>
          <button
            type="button"
            onClick={onReloadCatalog}
            className={cn(agencyOutlineButton, "h-9 shrink-0 px-3 text-[13px]")}
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Reload latest draft
          </button>
        </div>
      )}

      <AgencyListCard label="Regulatory training catalog">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: "all", label: `All (${counts.totalActive})` },
                { value: "ddd", label: `DDD (${counts.ddd})` },
                { value: "hha", label: `HHA (${counts.hha})` },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={programFilter === item.value}
                onClick={() => handleProgramChange(item.value)}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center justify-center rounded-[10px] px-3.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]",
                  programFilter === item.value
                    ? "bg-[#003839] font-medium text-white dark:bg-[#0f7e7d]"
                    : "border border-[#dcdfe2] text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#9aa4a8] dark:hover:bg-white/5",
                )}
              >
                {item.label}
              </button>
            ))}

            <AgencyFilterSelect
              label="Source"
              value={sourceFilter}
              onChange={(val) => {
                setSourceFilter(val as "all" | CourseSource);
                setCurrentPage(1);
              }}
              options={[
                { value: "all", label: "All sources" },
                { value: "CDS", label: "CDS" },
                { value: "BC", label: "BC" },
                { value: "PDT", label: "PDT" },
              ]}
            />

            <AgencyFilterSelect
              label="View"
              value={stateFilter}
              onChange={(val) => {
                setStateFilter(val as "active" | "changed" | "retired" | "all");
                setCurrentPage(1);
              }}
              options={[
                { value: "active", label: "Active & draft" },
                { value: "changed", label: `Draft changes (${counts.changed})` },
                { value: "retired", label: `Retired (${counts.retired})` },
                { value: "all", label: "All entries" },
              ]}
            />
          </div>

          <AgencySearchField
            label="Search catalog requirements"
            value={searchQuery}
            onChange={(val) => {
              setSearchQuery(val);
              setCurrentPage(1);
            }}
            placeholder="Search requirement, ID, or source..."
            className="w-full lg:w-[280px]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse">
            <thead>
              <tr className={agencyTheadRow}>
                <th className={agencyTh}>Requirement</th>
                <th className={agencyTh}>Programs</th>
                <th className={agencyTh}>Source</th>
                <th className={agencyTh}>Deadline &amp; renewal</th>
                <th className={agencyTh}>Applicability</th>
                <th className={agencyTh}>Version state</th>
                <th className={cn(agencyTh, "text-right")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-[14px] text-[#5b636b] dark:text-[#9aa4a8]"
                  >
                    No training requirements match your current filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((req) => {
                  const protectedEntry = isProtectedRequirement(
                    req.id,
                    catalog.protectedRequirementIds,
                    req,
                  );
                  const dddGate = isProtectedDddGate(req.id);
                  const cprProtected = isProtectedCpr(req.id);
                  const status = getRequirementDraftStatus(
                    req.id,
                    activeRequirements,
                    draftRequirements,
                  );
                  const badge = STATUS_BADGE[status];
                  const requiresRecert =
                    Boolean(req.requireRecertification) ||
                    (req.minAcceptedPolicyVersion || 1) > activeVersion;

                  return (
                    <tr key={req.id} className={agencyTr}>
                      <td className={agencyTd}>
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                              {req.label}
                            </span>
                            {protectedEntry && (
                              <span
                                title={
                                  dddGate
                                    ? "Protected NJ DDD statutory gate: cannot be retired, disabled for DDD, or changed off CDS."
                                    : cprProtected
                                      ? "Protected CPR requirement: cannot be retired, changed off conditional CPR applicability, or stripped of renewal."
                                      : "System-locked statutory requirement."
                                }
                                className="inline-flex items-center gap-1 rounded-[6px] border border-[#007679]/25 bg-[#e0f3f3] px-1.5 py-0.5 text-[11px] font-medium text-[#005c5e] dark:border-[#7fd3d3]/30 dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]"
                              >
                                <Lock aria-hidden="true" className="h-3 w-3" />
                                {dddGate
                                  ? "Protected NJ DDD Gate"
                                  : cprProtected
                                    ? "Protected CPR Rule"
                                    : "Protected"}
                              </span>
                            )}
                            {requiresRecert && (
                              <AgencyPill tone="red">Recert required</AgencyPill>
                            )}
                          </div>
                          <span className="font-mono text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                            {req.id}
                          </span>
                        </div>
                      </td>

                      <td className={agencyTd}>
                        <div className="flex flex-wrap gap-1">
                          {req.programs.ddd?.enabled && (
                            <AgencyPill tone="slate">DDD</AgencyPill>
                          )}
                          {req.programs.hha?.enabled && (
                            <AgencyPill tone="teal">HHA</AgencyPill>
                          )}
                          {!req.programs.ddd?.enabled && !req.programs.hha?.enabled && (
                            <AgencyPill tone="grey">None</AgencyPill>
                          )}
                        </div>
                      </td>

                      <td className={agencyTd}>
                        <AgencyPill
                          tone={req.courseSource === "CDS" ? "teal" : req.courseSource === "BC" ? "slate" : "grey"}
                        >
                          {req.courseSource}
                        </AgencyPill>
                      </td>

                      <td className={cn(agencyTd, "text-[13px]")}>
                        {formatProgramDeadlineSummary(req, programFilter)}
                      </td>

                      <td className={cn(agencyTd, "text-[13px]")}>
                        {req.applicabilityMode === "cpr_service" ? (
                          <span>
                            Conditional:{" "}
                            <code className="rounded bg-[#f4f5f6] px-1 py-0.5 font-mono text-[12px] dark:bg-white/10">
                              client.cprRequired
                            </code>
                          </span>
                        ) : (
                          <span>All active staff</span>
                        )}
                      </td>

                      <td className={agencyTd}>
                        <AgencyPill tone={badge.tone}>
                          {badge.label(activeVersion, nextVersion)}
                        </AgencyPill>
                      </td>

                      <td className={cn(agencyTd, "whitespace-nowrap text-right")}>
                        <button
                          type="button"
                          onClick={() => onEditRequirement(req)}
                          className={agencyRowLink}
                          aria-label={`${catalog.canEditCatalog ? "Edit" : "View"} ${req.label}`}
                        >
                          {catalog.canEditCatalog
                            ? status === "modified"
                              ? "Edit · Diff"
                              : "Edit"
                            : "View"}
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
          summary={`Showing ${paginatedRows.length} of ${filteredRequirements.length} requirements · Max ${catalog.maxRequirementsPerProgram} per program`}
          page={safePage}
          pages={totalPages}
          onPage={setCurrentPage}
        />
      </AgencyListCard>
    </div>
  );
}
