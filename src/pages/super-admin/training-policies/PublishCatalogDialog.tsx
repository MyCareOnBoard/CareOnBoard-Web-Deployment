import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, RefreshCw, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AgencyPill } from "@/components/agency/AgencyListKit";
import {
  parseTrainingPolicyApiError,
  usePreviewCatalogDraftMutation,
  usePublishCatalogMutation,
  type CatalogDraftPreviewData,
  type PlatformCatalogData,
} from "@/lib/api/superAdminTrainingPolicies";
import { normalizeModifiedDiffEntry } from "./catalogDiffUtils";

interface PublishCatalogDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  catalog: PlatformCatalogData;
  onConflict: (currentRevision: number) => void;
  onReloadCatalog: () => void;
  onPublished: (newVersion: number) => void;
}

export function PublishCatalogDialog({
  open,
  onOpenChange,
  catalog,
  onConflict,
  onReloadCatalog,
  onPublished,
}: PublishCatalogDialogProps) {
  const [previewDraft, { isLoading: isPreviewLoading }] =
    usePreviewCatalogDraftMutation();
  const [publishCatalog, { isLoading: isPublishing }] =
    usePublishCatalogMutation();

  const [preview, setPreview] = useState<CatalogDraftPreviewData | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [conflictRevision, setConflictRevision] = useState<number | null>(null);
  const [changeSummary, setChangeSummary] = useState("");
  const previewRequestIdRef = useRef(0);

  const loadPreview = async () => {
    const requestId = ++previewRequestIdRef.current;
    setPreviewError(null);
    setPublishError(null);
    setConflictRevision(null);
    try {
      const response = await previewDraft().unwrap();
      if (previewRequestIdRef.current !== requestId) return;
      setPreview(response.data);
      if (response.data.draftRevision !== catalog.draft.revision) {
        setConflictRevision(response.data.draftRevision);
        setPublishError(
          `The training policy draft was updated in another session (revision #${response.data.draftRevision} vs loaded #${catalog.draft.revision}). Reload the latest draft before publishing.`,
        );
        onConflict(response.data.draftRevision);
      }
    } catch (error) {
      if (previewRequestIdRef.current !== requestId) return;
      const parsed = parseTrainingPolicyApiError(
        error,
        "Failed to compute draft impact preview.",
      );
      setPreviewError(parsed.message);
      setPreview(null);
    }
  };

  useEffect(() => {
    if (!open) {
      previewRequestIdRef.current += 1;
      return;
    }
    setChangeSummary(catalog.draft.changeSummary || "");
    setPreview(null);
    void loadPreview();
    return () => {
      previewRequestIdRef.current += 1;
    };
  }, [open, catalog.draft.revision]);

  const modifiedEntries = useMemo(() => {
    if (!preview) return [];
    return (preview.diff.modified || []).map((entry) =>
      normalizeModifiedDiffEntry(
        entry,
        catalog.active,
        catalog.draft.requirements,
      ),
    );
  }, [preview, catalog.active, catalog.draft.requirements]);

  const hasRevisionMismatch =
    preview !== null && preview.draftRevision !== catalog.draft.revision;
  const activeConflictRevision =
    conflictRevision ?? (hasRevisionMismatch ? preview.draftRevision : null);

  const handlePublish = async () => {
    const trimmedSummary = changeSummary.trim();
    if (!trimmedSummary) {
      setPublishError("Enter a change summary before publishing.");
      return;
    }

    if (hasRevisionMismatch && preview) {
      setConflictRevision(preview.draftRevision);
      setPublishError(
        `The training policy draft was updated in another session (revision #${preview.draftRevision} vs loaded #${catalog.draft.revision}). Reload the latest draft before publishing.`,
      );
      onConflict(preview.draftRevision);
      return;
    }

    setPublishError(null);
    setConflictRevision(null);

    try {
      const res = await publishCatalog({
        expectedRevision: catalog.draft.revision,
        changeSummary: trimmedSummary,
      }).unwrap();
      toast.success(`Published Training Policy Catalog v${res.data.version}`);
      onPublished(res.data.version);
      onOpenChange(false);
    } catch (error) {
      const parsed = parseTrainingPolicyApiError(
        error,
        "Failed to publish training policy catalog.",
      );
      if (parsed.status === 409 || parsed.code === "TRAINING_POLICY_DRAFT_CONFLICT") {
        const rev = parsed.currentRevision ?? catalog.draft.revision + 1;
        setConflictRevision(rev);
        onConflict(rev);
      }
      setPublishError(parsed.message);
    }
  };

  const nextVersion = preview?.nextVersion ?? catalog.active.version + 1;
  const hasChanges = preview ? preview.diff.hasChanges : false;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isPublishing) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90vh] w-[min(700px,95vw)] flex-col overflow-hidden rounded-[16px] border border-[#e4e7ea] bg-white p-0 dark:border-white/10 dark:bg-[#1b232b]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
          <div>
            <DialogTitle className="text-[20px] font-semibold leading-snug text-[#10141a] dark:text-[#f4f6f7]">
              Publish Training Policy v{nextVersion}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
              Review exact catalog diff and bounded agency/employee impact before creating immutable version v{nextVersion}.
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={isPublishing}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[#e4e7ea] bg-[#f4f5f6] text-[#10141a] hover:bg-[#e4e7ea] dark:border-white/15 dark:bg-white/5 dark:text-[#f4f6f7] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {isPreviewLoading && (
            <div className="space-y-3 py-6" data-testid="publish-preview-loading">
              <div className="h-20 animate-pulse rounded-[12px] bg-[#eef0f2] dark:bg-white/10" />
              <div className="h-32 animate-pulse rounded-[12px] bg-[#eef0f2] dark:bg-white/10" />
              <p className="text-center text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                Calculating catalog diff and bounded impact counts...
              </p>
            </div>
          )}

          {!isPreviewLoading && previewError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-[12px] border border-[#f5c2c0] bg-[#fdf2f1] p-4 text-[13px] text-[#b42318] dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10 dark:text-[#f8a1a1]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{previewError}</span>
              </div>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadPreview()}
                  className="h-8 gap-1.5 rounded-[8px]"
                >
                  <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                  Retry preview
                </Button>
              </div>
            </div>
          )}

          {!isPreviewLoading && preview && (
            <>
              {/* Bounded Impact Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                  <p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                    Active agencies
                  </p>
                  <p className="mt-1 text-[24px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                    {preview.impact.activeAgencies}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                    Bounded rollout via worker
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                  <p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                    Affected employees
                  </p>
                  <p className="mt-1 text-[24px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                    {preview.impact.totalAffectedEmployees}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                    DDD: {preview.impact.dddEmployees} · HHA: {preview.impact.hhaEmployees}
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                  <p className="text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                    Version transition
                  </p>
                  <p className="mt-1 text-[24px] font-semibold text-[#007679] dark:text-[#7fd3d3]">
                    v{preview.activeVersion} → v{preview.nextVersion}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                    Draft revision #{preview.draftRevision}
                  </p>
                </div>
              </div>

              {/* Warnings */}
              {preview.warnings && preview.warnings.length > 0 && (
                <div className="space-y-2">
                  {preview.warnings.map((warning, idx) => {
                    const isHigh =
                      warning.severity === "error" ||
                      warning.severity === "warning";
                    return (
                      <div
                        key={`${warning.code}-${idx}`}
                        className={
                          isHigh
                            ? "flex items-start gap-2.5 rounded-[12px] border border-[#f0d58c] bg-[#fff8e6] px-3.5 py-2.5 text-[13px] text-[#6b4c00] dark:border-[#e0b400]/35 dark:bg-[#e0b400]/10 dark:text-[#f4d678]"
                            : "flex items-start gap-2.5 rounded-[12px] border border-[#007679]/25 bg-[#e0f3f3] px-3.5 py-2.5 text-[13px] text-[#005c5e] dark:border-[#7fd3d3]/25 dark:bg-[#0f7e7d]/15 dark:text-[#8ce3e3]"
                        }
                      >
                        {isHigh ? (
                          <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        ) : (
                          <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        )}
                        <div>
                          <p className="font-medium">{warning.message}</p>
                          {warning.requirementIds && warning.requirementIds.length > 0 && (
                            <p className="mt-0.5 font-mono text-[11.5px] opacity-85">
                              {warning.requirementIds.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Diff Breakdown */}
              <div className="rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                    Catalog Diff Summary
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <AgencyPill tone="green">+{preview.diff.added.length} added</AgencyPill>
                    <AgencyPill tone="amber">~{modifiedEntries.length} modified</AgencyPill>
                    <AgencyPill tone="red">-{preview.diff.retired.length} retired</AgencyPill>
                    {(preview.diff.reactivated?.length ?? 0) > 0 && (
                      <AgencyPill tone="teal">
                        +{preview.diff.reactivated?.length} reactivated
                      </AgencyPill>
                    )}
                    {(preview.diff.recertificationRequired?.length ?? 0) > 0 && (
                      <AgencyPill tone="red">
                        {preview.diff.recertificationRequired?.length} recertification
                      </AgencyPill>
                    )}
                  </div>
                </div>

                {!hasChanges ? (
                  <p className="mt-3 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                    No unpublished changes detected between the draft and active policy v{preview.activeVersion}.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {preview.diff.added.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#1a7f37] dark:text-[#7ee2a8]">
                          Added requirements
                        </p>
                        <ul className="mt-1 space-y-1">
                          {preview.diff.added.map((reqId) => (
                            <li
                              key={reqId}
                              className="flex items-center justify-between rounded-[8px] bg-[#e6f6ec] px-2.5 py-1.5 text-[12.5px] text-[#1a7f37] dark:bg-[#30a46c]/15 dark:text-[#7ee2a8]"
                            >
                              <span className="font-medium">
                                + {catalog.draft.requirements[reqId]?.label || reqId}
                              </span>
                              <span className="font-mono text-[11.5px]">{reqId}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {modifiedEntries.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#7a5800] dark:text-[#f0cf6b]">
                          Modified requirements
                        </p>
                        <div className="mt-1 space-y-2">
                          {modifiedEntries.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-[8px] border border-[#eceef0] bg-[#f8f9fa] p-2.5 text-[12.5px] dark:border-white/10 dark:bg-white/[0.03]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                  {item.label}
                                </span>
                                <span className="font-mono text-[11.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                                  {item.id}
                                </span>
                              </div>
                              {item.fields.length > 0 ? (
                                <ul className="mt-1.5 space-y-1">
                                  {item.fields.map((fieldDiff, idx) => (
                                    <li
                                      key={`${item.id}-${fieldDiff.field}-${idx}`}
                                      className="font-mono text-[12px] text-[#4b535b] dark:text-[#c9d1d4]"
                                    >
                                      <span className="font-sans font-medium">{fieldDiff.field}:</span>{" "}
                                      <span className="rounded bg-[#fde8e6] px-1 text-[#b42318] dark:bg-[#ef4444]/20 dark:text-[#f8a1a1]">
                                        {fieldDiff.before}
                                      </span>{" "}
                                      →{" "}
                                      <span className="rounded bg-[#e6f6ec] px-1 text-[#1a7f37] dark:bg-[#30a46c]/20 dark:text-[#7ee2a8]">
                                        {fieldDiff.after}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="mt-1 text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                                  Requirement configuration updated.
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {preview.diff.retired.length > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#b42318] dark:text-[#f8a1a1]">
                          Retired requirements (history preserved)
                        </p>
                        <ul className="mt-1 space-y-1">
                          {preview.diff.retired.map((reqId) => (
                            <li
                              key={reqId}
                              className="flex items-center justify-between rounded-[8px] bg-[#fde8e6] px-2.5 py-1.5 text-[12.5px] text-[#b42318] dark:bg-[#ef4444]/15 dark:text-[#f8a1a1]"
                            >
                              <span className="font-medium">
                                − {catalog.draft.requirements[reqId]?.label || reqId}
                              </span>
                              <span className="font-mono text-[11.5px]">{reqId}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {(preview.diff.reactivated?.length ?? 0) > 0 && (
                      <div>
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#005c5e] dark:text-[#7fd3d3]">
                          Reactivated requirements
                        </p>
                        <ul className="mt-1 space-y-1">
                          {preview.diff.reactivated!.map((reqId) => (
                            <li
                              key={reqId}
                              className="flex items-center justify-between rounded-[8px] bg-[#e0f3f3] px-2.5 py-1.5 text-[12.5px] text-[#005c5e] dark:bg-[#0f7e7d]/15 dark:text-[#7fd3d3]"
                            >
                              <span className="font-medium">
                                ↺ {catalog.draft.requirements[reqId]?.label || reqId}
                              </span>
                              <span className="font-mono text-[11.5px]">{reqId}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Change Summary */}
              <div className="flex flex-col gap-1.5">
                <Label
                  htmlFor="publish-change-summary"
                  className="text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
                >
                  Change summary (required for immutable audit log)
                </Label>
                <Textarea
                  id="publish-change-summary"
                  rows={3}
                  maxLength={500}
                  value={changeSummary}
                  disabled={isPublishing || !hasChanges || hasRevisionMismatch}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Describe why this version is being published (e.g. Updated NJ DDD renewal window and added annual refresher)."
                  className="rounded-[10px] border border-[#dcdfe2] bg-white text-[14px] text-[#10141a] dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7]"
                />
              </div>

              {(publishError || hasRevisionMismatch) && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-[12px] border border-[#f5c2c0] bg-[#fdf2f1] px-3.5 py-2.5 text-[13px] text-[#b42318] dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10 dark:text-[#f8a1a1]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {publishError ||
                        `The training policy draft was updated in another session (revision #${preview?.draftRevision} vs loaded #${catalog.draft.revision}). Reload the latest draft before publishing.`}
                    </span>
                  </div>
                  {activeConflictRevision !== null && (
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onReloadCatalog();
                          onOpenChange(false);
                        }}
                        className="h-8 gap-1.5 rounded-[8px] border-[#b42318]/30 bg-white text-[12px] text-[#b42318] hover:bg-[#fdf2f1] dark:bg-[#1b232b] dark:text-[#f8a1a1]"
                      >
                        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                        Reload latest draft (#{activeConflictRevision})
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="flex flex-row items-center justify-between gap-2.5 border-t border-[#eceef0] px-5 py-3.5 dark:border-white/10">
          <span className="hidden items-center gap-1.5 text-[12px] text-[#5b636b] sm:inline-flex dark:text-[#9aa4a8]">
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-[#007679] dark:text-[#7fd3d3]" />
            Non-destructive rollout · 184 R/W worker cap
          </span>
          <div className="flex gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPublishing}
              className="rounded-[10px] border-[#dcdfe2] dark:border-white/15"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handlePublish()}
              disabled={
                isPreviewLoading ||
                isPublishing ||
                !preview ||
                !hasChanges ||
                hasRevisionMismatch ||
                conflictRevision !== null ||
                !changeSummary.trim()
              }
              className="rounded-[10px] bg-[#003839] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
            >
              {isPublishing ? "Publishing..." : `Publish policy v${nextVersion}`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
