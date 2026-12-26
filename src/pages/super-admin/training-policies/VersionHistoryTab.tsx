import { useMemo, useState } from "react";
import { AlertTriangle, History, Lock, RefreshCw } from "lucide-react";
import {
  AgencyListCard,
  AgencyPill,
  AgencySearchField,
  agencyOutlineButton,
  agencyRowLink,
  agencyTd,
  agencyTh,
  agencyTheadRow,
  agencyTr,
} from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";
import {
  parseTrainingPolicyApiError,
  useGetCatalogVersionQuery,
  type PlatformCatalogData,
  type TrainingProgramKey,
} from "@/lib/api/superAdminTrainingPolicies";
import {
  formatIsoTimestamp,
  formatProgramDeadlineSummary,
  isProtectedRequirement,
} from "./catalogDiffUtils";

interface VersionHistoryTabProps {
  catalog: PlatformCatalogData;
}

export function VersionHistoryTab({ catalog }: VersionHistoryTabProps) {
  const [selectedVersion, setSelectedVersion] = useState<number>(
    catalog.active.version,
  );
  const [snapshotSearch, setSnapshotSearch] = useState("");
  const [snapshotProgram, setSnapshotProgram] = useState<"all" | TrainingProgramKey>(
    "all",
  );

  const {
    currentData: snapshotResponse,
    isFetching: isFetchingSnapshot,
    isError: isSnapshotError,
    error: snapshotError,
    refetch: refetchSnapshot,
  } = useGetCatalogVersionQuery(selectedVersion, {
    skip: !selectedVersion,
  });

  const snapshot =
    snapshotResponse?.data?.version === selectedVersion
      ? snapshotResponse.data
      : undefined;

  const snapshotRequirements = useMemo(() => {
    if (!snapshot) return [];
    const q = snapshotSearch.trim().toLowerCase();
    return Object.values(snapshot.requirements)
      .filter((req) => {
        if (snapshotProgram !== "all" && !req.programs[snapshotProgram]?.enabled) {
          return false;
        }
        if (q) {
          return (
            req.label.toLowerCase().includes(q) ||
            req.id.toLowerCase().includes(q) ||
            req.courseSource.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [snapshot, snapshotSearch, snapshotProgram]);

  return (
    <div className="space-y-5">
      <AgencyListCard label="Published catalog versions">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
          <div>
            <h2 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
              Immutable Published Versions
            </h2>
            <p className="text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
              Every published version is frozen for auditability and in-flight employee reviews.
            </p>
          </div>
          <AgencyPill tone="teal">
            Active: v{catalog.active.version}
          </AgencyPill>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse">
            <thead>
              <tr className={agencyTheadRow}>
                <th className={agencyTh}>Version</th>
                <th className={agencyTh}>Change summary</th>
                <th className={agencyTh}>Diff summary</th>
                <th className={agencyTh}>Program counts</th>
                <th className={agencyTh}>Published</th>
                <th className={cn(agencyTh, "text-right")}>Snapshot</th>
              </tr>
            </thead>
            <tbody>
              {catalog.versions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[14px] text-[#5b636b] dark:text-[#9aa4a8]"
                  >
                    No published version history entries yet.
                  </td>
                </tr>
              ) : (
                catalog.versions.map((ver) => {
                  const isActive = ver.version === catalog.active.version;
                  const isSelected = ver.version === selectedVersion;
                  const added = ver.diffSummary?.added?.length ?? 0;
                  const modified = ver.diffSummary?.modified?.length ?? 0;
                  const retired = ver.diffSummary?.retired?.length ?? 0;
                  const recert = ver.diffSummary?.recertificationRequired?.length ?? 0;

                  return (
                    <tr
                      key={ver.version}
                      className={cn(
                        agencyTr,
                        isSelected && "bg-[#e0f3f3]/45 dark:bg-[#0f7e7d]/15",
                      )}
                    >
                      <td className={agencyTd}>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                            v{ver.version}
                          </span>
                          {isActive && <AgencyPill tone="green">Active</AgencyPill>}
                        </div>
                      </td>

                      <td className={cn(agencyTd, "max-w-[300px]")}>
                        <p className="text-[13.5px] text-[#10141a] dark:text-[#f4f6f7]">
                          {ver.changeSummary || "Baseline regulatory catalog"}
                        </p>
                        {ver.checksum && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#6b737a] dark:text-[#9aa4a8]">
                            sha256: {ver.checksum.slice(0, 14)}…
                          </p>
                        )}
                      </td>

                      <td className={agencyTd}>
                        <div className="flex flex-wrap gap-1">
                          <AgencyPill tone="green">+{added}</AgencyPill>
                          <AgencyPill tone="amber">~{modified}</AgencyPill>
                          <AgencyPill tone="red">-{retired}</AgencyPill>
                          {recert > 0 && (
                            <AgencyPill tone="red">{recert} recert</AgencyPill>
                          )}
                        </div>
                      </td>

                      <td className={cn(agencyTd, "text-[13px]")}>
                        DDD: <strong>{ver.programCounts?.ddd ?? 0}</strong> · HHA:{" "}
                        <strong>{ver.programCounts?.hha ?? 0}</strong>
                      </td>

                      <td className={cn(agencyTd, "text-[13px]")}>
                        <div>{formatIsoTimestamp(ver.publishedAt)}</div>
                        {ver.publishedBy && (
                          <div className="font-mono text-[11.5px] text-[#6b737a] dark:text-[#9aa4a8]">
                            by {ver.publishedBy}
                          </div>
                        )}
                      </td>

                      <td className={cn(agencyTd, "whitespace-nowrap text-right")}>
                        <button
                          type="button"
                          onClick={() => setSelectedVersion(ver.version)}
                          className={agencyRowLink}
                          aria-pressed={isSelected}
                        >
                          {isSelected ? "Viewing" : "Inspect snapshot"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </AgencyListCard>

      {/* Immutable Snapshot Viewer */}
      <AgencyListCard label={`Catalog snapshot v${selectedVersion}`}>
        <div className="flex flex-col gap-3 border-b border-[#eceef0] px-4 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
          <div className="flex items-start gap-2.5">
            <History
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-[#007679] dark:text-[#7fd3d3]"
            />
            <div>
              <h3 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                Immutable Snapshot — Policy v{selectedVersion}
              </h3>
              {!isSnapshotError && snapshot && (
                <p className="mt-0.5 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                  {snapshot.changeSummary || "No change summary recorded"}
                  {snapshot.publishedAt
                    ? ` · Published ${formatIsoTimestamp(snapshot.publishedAt)}`
                    : ""}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["all", "ddd", "hha"] as const).map((prog) => (
              <button
                key={prog}
                type="button"
                aria-pressed={snapshotProgram === prog}
                onClick={() => setSnapshotProgram(prog)}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] px-3 text-[13px] transition-colors",
                  snapshotProgram === prog
                    ? "bg-[#003839] font-medium text-white dark:bg-[#0f7e7d]"
                    : "border border-[#dcdfe2] text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:text-[#9aa4a8] dark:hover:bg-white/5",
                )}
              >
                {prog === "all" ? "All" : prog.toUpperCase()}
              </button>
            ))}
            <AgencySearchField
              label="Filter snapshot requirements"
              value={snapshotSearch}
              onChange={setSnapshotSearch}
              placeholder="Filter snapshot..."
              className="w-full sm:w-[220px]"
            />
          </div>
        </div>

        {isFetchingSnapshot && !snapshot && (
          <div className="space-y-2 p-5" data-testid="snapshot-loading">
            <div className="h-9 animate-pulse rounded bg-[#eef0f2] dark:bg-white/10" />
            <div className="h-9 animate-pulse rounded bg-[#eef0f2] dark:bg-white/10" />
            <div className="h-9 animate-pulse rounded bg-[#eef0f2] dark:bg-white/10" />
          </div>
        )}

        {!isFetchingSnapshot && isSnapshotError && (
          <div role="alert" className="flex flex-col items-center gap-2.5 p-6 text-center">
            <AlertTriangle aria-hidden="true" className="h-5 w-5 text-[#b42318]" />
            <p className="text-[14px] text-[#b42318] dark:text-[#f8a1a1]">
              {parseTrainingPolicyApiError(
                snapshotError,
                `Failed to load snapshot for version v${selectedVersion}.`,
              ).message}
            </p>
            <button
              type="button"
              onClick={() => refetchSnapshot()}
              className={cn(agencyOutlineButton, "h-9 text-[13px]")}
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {!isSnapshotError && snapshot && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse">
              <thead>
                <tr className={agencyTheadRow}>
                  <th className={agencyTh}>Requirement</th>
                  <th className={agencyTh}>Programs</th>
                  <th className={agencyTh}>Source</th>
                  <th className={agencyTh}>Deadline &amp; renewal</th>
                  <th className={agencyTh}>Status</th>
                </tr>
              </thead>
              <tbody>
                {snapshotRequirements.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-[14px] text-[#5b636b] dark:text-[#9aa4a8]"
                    >
                      No requirements in v{selectedVersion} match this filter.
                    </td>
                  </tr>
                ) : (
                  snapshotRequirements.map((req) => {
                    const locked = isProtectedRequirement(
                      req.id,
                      snapshot.protectedRequirementIds,
                      req,
                    );
                    return (
                      <tr key={req.id} className={agencyTr}>
                        <td className={agencyTd}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                              {req.label}
                            </span>
                            {locked && (
                              <Lock
                                aria-label="Protected requirement"
                                className="h-3.5 w-3.5 text-[#007679] dark:text-[#7fd3d3]"
                              />
                            )}
                          </div>
                          <span className="font-mono text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                            {req.id}
                          </span>
                        </td>
                        <td className={agencyTd}>
                          <div className="flex gap-1">
                            {req.programs.ddd?.enabled && (
                              <AgencyPill tone="slate">DDD</AgencyPill>
                            )}
                            {req.programs.hha?.enabled && (
                              <AgencyPill tone="teal">HHA</AgencyPill>
                            )}
                          </div>
                        </td>
                        <td className={agencyTd}>
                          <AgencyPill tone="grey">{req.courseSource}</AgencyPill>
                        </td>
                        <td className={cn(agencyTd, "text-[13px]")}>
                          {formatProgramDeadlineSummary(req, snapshotProgram)}
                        </td>
                        <td className={agencyTd}>
                          <AgencyPill tone={req.retired ? "red" : "green"}>
                            {req.retired ? "Retired" : "Active"}
                          </AgencyPill>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </AgencyListCard>
    </div>
  );
}
