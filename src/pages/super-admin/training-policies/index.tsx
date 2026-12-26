import { useMemo, useState } from "react";
import {
  AlertCircle,
  GraduationCap,
  Lock,
  Plus,
  RefreshCw,
  UploadCloud,
} from "lucide-react";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import {
  AgencyListCard,
  AgencyPill,
  AgencySegmented,
  agencyOutlineButton,
  agencyPrimaryButton,
} from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";
import {
  parseTrainingPolicyApiError,
  useGetOversightAgenciesQuery,
  useGetPlatformCatalogQuery,
  type CatalogRequirement,
} from "@/lib/api/superAdminTrainingPolicies";
import { countDraftChanges } from "./catalogDiffUtils";
import { RegulatoryCatalogTab } from "./RegulatoryCatalogTab";
import { RequirementEditorModal } from "./RequirementEditorModal";
import { PublishCatalogDialog } from "./PublishCatalogDialog";
import { AgencyAutomationHealthTab } from "./AgencyAutomationHealthTab";
import { VersionHistoryTab } from "./VersionHistoryTab";

type WorkspaceTab = "catalog" | "health" | "history";

export default function SuperAdminTrainingPoliciesPage() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("catalog");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("edit");
  const [selectedRequirement, setSelectedRequirement] =
    useState<CatalogRequirement | null>(null);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [conflictRevision, setConflictRevision] = useState<number | null>(null);

  const {
    data: catalogResponse,
    isLoading,
    isError,
    error,
    refetch: refetchCatalog,
  } = useGetPlatformCatalogQuery({ historyLimit: 25 });

  // Lightweight first page oversight fetch so the tab count & Automation Watch strip stay live.
  const { data: oversightSummaryResponse } = useGetOversightAgenciesQuery({
    limit: 20,
  });

  const catalog = catalogResponse?.data;
  const oversightItems = oversightSummaryResponse?.data?.items ?? [];

  const watchAgencies = useMemo(
    () =>
      oversightItems.filter(
        (item) => item.healthStatus === "error" || item.healthStatus === "attention",
      ),
    [oversightItems],
  );

  const pendingDraftChanges = useMemo(() => {
    if (!catalog) return 0;
    return countDraftChanges(
      catalog.active.requirements,
      catalog.draft.requirements,
    );
  }, [catalog]);

  const activeRequirementCount = useMemo(() => {
    if (!catalog) return 0;
    return Object.values(catalog.draft.requirements).filter((r) => !r.retired)
      .length;
  }, [catalog]);

  const handleOpenCreate = () => {
    setSelectedRequirement(null);
    setEditorMode("create");
    setEditorOpen(true);
  };

  const handleOpenEdit = (requirement: CatalogRequirement) => {
    setSelectedRequirement(requirement);
    setEditorMode("edit");
    setEditorOpen(true);
  };

  const handleReloadCatalog = () => {
    setConflictRevision(null);
    void refetchCatalog();
  };

  const activeVersion = catalog?.active.version ?? 1;
  const nextVersion = activeVersion + 1;
  const canEditCatalog = Boolean(catalog?.canEditCatalog);

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-5">
      <AgencyPageHeader
        icon={GraduationCap}
        title="Training Policies"
        description="Versioned platform regulatory catalogs (NJ DDD & HHA) and network automation oversight."
        actions={
          catalog ? (
            canEditCatalog ? (
              <>
                {pendingDraftChanges > 0 ? (
                  <AgencyPill tone="amber">
                    Draft v{nextVersion} · {pendingDraftChanges}{" "}
                    {pendingDraftChanges === 1 ? "change" : "changes"}
                  </AgencyPill>
                ) : (
                  <AgencyPill tone="teal">
                    Policy v{activeVersion} · In sync
                  </AgencyPill>
                )}
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className={agencyOutlineButton}
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Add requirement
                </button>
                <button
                  type="button"
                  onClick={() => setPublishDialogOpen(true)}
                  disabled={pendingDraftChanges === 0}
                  className={agencyPrimaryButton}
                >
                  <UploadCloud aria-hidden="true" className="h-4 w-4" />
                  Publish policy v{nextVersion}
                </button>
              </>
            ) : (
              <AgencyPill tone="slate">
                <Lock aria-hidden="true" className="h-3 w-3" />
                Read-only catalog (Agency-scoped)
              </AgencyPill>
            )
          ) : null
        }
      />

      {/* Tabs + Live Version Metadata */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <AgencySegmented<WorkspaceTab>
          label="Training policy workspace views"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "catalog",
              label: "Regulatory Catalog",
              count: catalog ? activeRequirementCount : undefined,
            },
            {
              value: "health",
              label: "Agency Automation Health",
              count: watchAgencies.length > 0 ? watchAgencies.length : undefined,
            },
            {
              value: "history",
              label: "Version History",
              count: catalog ? catalog.versions.length : undefined,
            },
          ]}
        />

        {catalog && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
            <span>
              Live version:{" "}
              <strong className="text-[#10141a] dark:text-[#f4f6f7]">
                v{activeVersion}
              </strong>{" "}
              · DDD ({catalog.active.programBundles.ddd.length}) · HHA (
              {catalog.active.programBundles.hha.length})
            </span>
            {!catalog.seeded && (
              <AgencyPill tone="grey">v1 baseline fallback</AgencyPill>
            )}
          </div>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <AgencyListCard label="Loading training policies">
          <div className="space-y-3 p-6" data-testid="training-policies-loading">
            <div className="h-10 animate-pulse rounded-[10px] bg-[#eef0f2] dark:bg-white/10" />
            <div className="h-12 animate-pulse rounded-[10px] bg-[#eef0f2] dark:bg-white/10" />
            <div className="h-12 animate-pulse rounded-[10px] bg-[#eef0f2] dark:bg-white/10" />
            <div className="h-12 animate-pulse rounded-[10px] bg-[#eef0f2] dark:bg-white/10" />
          </div>
        </AgencyListCard>
      )}

      {/* Error State */}
      {!isLoading && isError && (
        <AgencyListCard label="Training policies error">
          <div className="flex flex-col items-center gap-3 p-8 text-center">
            <AlertCircle aria-hidden="true" className="h-7 w-7 text-[#b42318]" />
            <p className="text-[15px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
              {parseTrainingPolicyApiError(
                error,
                "Unable to load platform training policies.",
              ).message}
            </p>
            <button
              type="button"
              onClick={handleReloadCatalog}
              className={cn(agencyOutlineButton, "h-9 text-[13px]")}
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </AgencyListCard>
      )}

      {/* Active Tab Content */}
      {!isLoading && !isError && catalog && (
        <>
          {activeTab === "catalog" && (
            <>
              <RegulatoryCatalogTab
                catalog={catalog}
                conflictRevision={conflictRevision}
                onReloadCatalog={handleReloadCatalog}
                onEditRequirement={handleOpenEdit}
              />

              {watchAgencies.length > 0 && (
                <div
                  role="status"
                  className="flex flex-col gap-3 rounded-[12px] border border-[#f5c2bd] bg-[#fdf2f1] px-4 py-3 text-[13px] text-[#b42318] sm:flex-row sm:items-center sm:justify-between dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      <strong>Automation Watch:</strong>{" "}
                      {watchAgencies
                        .slice(0, 2)
                        .map((agency) => {
                          const detail = !agency.timezone.valid
                            ? "invalid timezone"
                            : agency.automation.erroredWorkCount > 0
                              ? `${agency.automation.erroredWorkCount} errored work item(s)`
                              : `monitoring ${agency.monitoring.state}`;
                          return `${agency.agencyName || agency.agencyId} (${detail})`;
                        })
                        .join(" · ")}
                      {watchAgencies.length > 2
                        ? ` · +${watchAgencies.length - 2} more`
                        : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("health")}
                    className="shrink-0 cursor-pointer font-semibold underline underline-offset-4 hover:opacity-80"
                  >
                    Open Automation Health →
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === "health" && <AgencyAutomationHealthTab />}

          {activeTab === "history" && <VersionHistoryTab catalog={catalog} />}

          <RequirementEditorModal
            open={editorOpen}
            onOpenChange={setEditorOpen}
            mode={editorMode}
            requirement={selectedRequirement}
            catalog={catalog}
            onConflict={(rev) => setConflictRevision(rev)}
            onReloadCatalog={handleReloadCatalog}
          />

          {canEditCatalog && (
            <PublishCatalogDialog
              open={publishDialogOpen}
              onOpenChange={setPublishDialogOpen}
              catalog={catalog}
              onConflict={(rev) => setConflictRevision(rev)}
              onReloadCatalog={handleReloadCatalog}
              onPublished={() => {
                setConflictRevision(null);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
