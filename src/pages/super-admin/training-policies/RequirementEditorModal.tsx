import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Lock, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AgencyPill } from "@/components/agency/AgencyListKit";
import {
  parseTrainingPolicyApiError,
  useSaveCatalogDraftMutation,
  type ApplicabilityMode,
  type CatalogRequirement,
  type CourseSource,
  type PlatformCatalogData,
  type ProgramRequirementConfig,
} from "@/lib/api/superAdminTrainingPolicies";
import {
  computeRequirementFieldDiffs,
  isProtectedCpr,
  isProtectedDddGate,
  isProtectedRequirement,
  REQUIREMENT_ID_REGEX,
} from "./catalogDiffUtils";

interface RequirementEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  requirement: CatalogRequirement | null;
  catalog: PlatformCatalogData;
  onConflict: (currentRevision: number) => void;
  onReloadCatalog: () => void;
}

const INPUT_CLASS =
  "h-10 rounded-[10px] border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#151c22] px-3 text-[14px] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#6b737a] dark:placeholder:text-[#9aa4a8] focus-visible:ring-1 focus-visible:ring-[#007679] disabled:opacity-50 disabled:cursor-not-allowed";

interface ProgramFormState {
  enabled: boolean;
  label: string;
  policySource: string;
  evidenceCriteria: string;
  deadlineType: "before_work" | "days_from_hire";
  deadlineDays: string;
  hasRenewal: boolean;
  renewalMonths: string;
  renewalWindowDays: string;
}

function toProgramFormState(
  cfg: ProgramRequirementConfig | undefined,
  fallbackLabel: string,
  defaultPolicySource: string,
): ProgramFormState {
  const enabled = Boolean(cfg?.enabled);
  const deadlineType =
    cfg?.deadline?.type === "days_from_hire" ? "days_from_hire" : "before_work";
  const deadlineDays =
    deadlineType === "days_from_hire" ? String(cfg?.deadline?.days ?? 30) : "30";
  const hasRenewal =
    cfg?.renewalMonths !== null &&
    cfg?.renewalMonths !== undefined &&
    Number(cfg.renewalMonths) > 0;
  return {
    enabled,
    label: cfg?.label || fallbackLabel,
    policySource: cfg?.policySource || defaultPolicySource,
    evidenceCriteria: cfg?.evidenceCriteria || "",
    deadlineType,
    deadlineDays,
    hasRenewal,
    renewalMonths: hasRenewal ? String(cfg?.renewalMonths ?? 12) : "12",
    renewalWindowDays: String(cfg?.renewalWindowDays ?? 30),
  };
}

function buildProgramConfig(
  form: ProgramFormState,
  requirementLabel: string,
): ProgramRequirementConfig {
  if (!form.enabled) {
    return { enabled: false };
  }
  const trimmedLabel = requirementLabel.trim();
  const renewalMonths = form.hasRenewal ? Number(form.renewalMonths) : null;
  return {
    enabled: true,
    label: trimmedLabel,
    policySource: form.policySource.trim() || "Platform training policy",
    evidenceCriteria:
      form.evidenceCriteria.trim() ||
      `Completion certificate for ${trimmedLabel}.`,
    deadline:
      form.deadlineType === "days_from_hire"
        ? { type: "days_from_hire", days: Number(form.deadlineDays) }
        : { type: "before_work" },
    renewalMonths,
    renewalWindowDays: form.hasRenewal ? Number(form.renewalWindowDays) : 30,
  };
}

export function RequirementEditorModal({
  open,
  onOpenChange,
  mode,
  requirement,
  catalog,
  onConflict,
  onReloadCatalog,
}: RequirementEditorModalProps) {
  const readOnly = !catalog.canEditCatalog;
  const activeVersion = catalog.active.version;
  const [saveCatalogDraft, { isLoading: isSaving }] = useSaveCatalogDraftMutation();

  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [courseSource, setCourseSource] = useState<CourseSource>("CDS");
  const [applicabilityMode, setApplicabilityMode] = useState<ApplicabilityMode>("always");
  const [retired, setRetired] = useState(false);
  const [requireRecertification, setRequireRecertification] = useState(false);
  const [dddForm, setDddForm] = useState<ProgramFormState>(() =>
    toProgramFormState(undefined, "", "DDD training standard"),
  );
  const [hhaForm, setHhaForm] = useState<ProgramFormState>(() =>
    toProgramFormState(undefined, "", "HHA training standard"),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictRevision, setConflictRevision] = useState<number | null>(null);

  const dddGate = mode === "edit" && requirement ? isProtectedDddGate(requirement.id) : false;
  const cprProtected = mode === "edit" && requirement ? isProtectedCpr(requirement.id) : false;
  const protectedEntry =
    mode === "edit" && requirement
      ? isProtectedRequirement(
          requirement.id,
          catalog.protectedRequirementIds,
          requirement,
        )
      : false;

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setConflictRevision(null);
    if (mode === "edit" && requirement) {
      setId(requirement.id);
      setLabel(requirement.label);
      setCourseSource(requirement.courseSource);
      setApplicabilityMode(requirement.applicabilityMode);
      setRetired(Boolean(requirement.retired));
      setRequireRecertification(
        Boolean(requirement.requireRecertification) ||
          (requirement.minAcceptedPolicyVersion || 1) > activeVersion,
      );
      setDddForm(
        toProgramFormState(
          requirement.programs.ddd,
          requirement.label,
          "DDD training standard",
        ),
      );
      setHhaForm(
        toProgramFormState(
          requirement.programs.hha,
          requirement.label,
          "HHA training standard",
        ),
      );
    } else {
      setId("");
      setLabel("");
      setCourseSource("CDS");
      setApplicabilityMode("always");
      setRetired(false);
      setRequireRecertification(false);
      setDddForm({
        enabled: true,
        label: "",
        policySource: "DDD training standard",
        evidenceCriteria: "",
        deadlineType: "days_from_hire",
        deadlineDays: "60",
        hasRenewal: false,
        renewalMonths: "12",
        renewalWindowDays: "30",
      });
      setHhaForm({
        enabled: false,
        label: "",
        policySource: "HHA training standard",
        evidenceCriteria: "",
        deadlineType: "before_work",
        deadlineDays: "30",
        hasRenewal: false,
        renewalMonths: "12",
        renewalWindowDays: "30",
      });
    }
  }, [open, mode, requirement, activeVersion]);

  const activeDiffs = useMemo(() => {
    if (mode !== "edit" || !requirement) return [];
    return computeRequirementFieldDiffs(
      catalog.active.requirements[requirement.id],
      requirement,
    );
  }, [mode, requirement, catalog.active.requirements]);

  const validateForm = (): string | null => {
    const trimmedId = id.trim();
    const trimmedLabel = label.trim();

    if (mode === "create") {
      if (!trimmedId) return "Requirement ID is required.";
      if (trimmedId.startsWith("agency:")) {
        return "Requirement ID cannot start with 'agency:'.";
      }
      if (!REQUIREMENT_ID_REGEX.test(trimmedId)) {
        return "Requirement ID must be 3–80 lowercase letters, numbers, or hyphens (starting with a letter or number).";
      }
      if (Object.prototype.hasOwnProperty.call(catalog.draft.requirements, trimmedId)) {
        return `Requirement ID '${trimmedId}' already exists in the catalog.`;
      }
    }

    if (!trimmedLabel) {
      return "Requirement label is required.";
    }
    if (trimmedLabel.length < 2 || trimmedLabel.length > 200) {
      return "Requirement label must be between 2 and 200 characters.";
    }

    if (dddGate && (retired || !dddForm.enabled || courseSource !== "CDS")) {
      return "Protected NJ DDD gate requirements must remain active, enabled for DDD, and use course source CDS.";
    }

    if (
      cprProtected &&
      (retired ||
        applicabilityMode !== "cpr_service" ||
        !dddForm.enabled ||
        !hhaForm.enabled)
    ) {
      return "Protected CPR requirement cannot be retired, disabled for DDD or HHA, or changed off conditional CPR applicability.";
    }

    if (!retired && !dddForm.enabled && !hhaForm.enabled) {
      return "Enable at least one program (DDD or HHA) for an active requirement.";
    }

    for (const [programName, form] of [
      ["DDD", dddForm],
      ["HHA", hhaForm],
    ] as const) {
      if (!form.enabled) continue;
      const effectivePolicySource =
        form.policySource.trim() || "Platform training policy";
      if (
        effectivePolicySource.length < 2 ||
        effectivePolicySource.length > 120
      ) {
        return `${programName} policy source must be between 2 and 120 characters.`;
      }
      const effectiveEvidence =
        form.evidenceCriteria.trim() ||
        `Completion certificate for ${trimmedLabel}.`;
      if (effectiveEvidence.length < 2 || effectiveEvidence.length > 1000) {
        return `${programName} evidence criteria must be between 2 and 1000 characters.`;
      }
      if (form.deadlineType === "days_from_hire") {
        const days = Number(form.deadlineDays);
        if (!Number.isInteger(days) || days < 1 || days > 365) {
          return `${programName} deadline days must be a whole number between 1 and 365.`;
        }
      }
      if (cprProtected && !form.hasRenewal) {
        return `Protected CPR requirement must keep a renewal interval on ${programName}.`;
      }
      if (form.hasRenewal) {
        const months = Number(form.renewalMonths);
        if (!Number.isInteger(months) || months < 6 || months > 60) {
          return `${programName} renewal months must be a whole number between 6 and 60.`;
        }
        const windowDays = Number(form.renewalWindowDays);
        if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 180) {
          return `${programName} renewal window must be a whole number between 1 and 180 days.`;
        }
      }
    }

    const restoredMinAcceptedVersion =
      catalog.active.requirements[trimmedId]?.minAcceptedPolicyVersion ?? 1;

    // Check max active requirements per program cap.
    const nextRequirements: Record<string, CatalogRequirement> = {
      ...catalog.draft.requirements,
      [trimmedId]: {
        id: trimmedId,
        label: trimmedLabel,
        courseSource,
        applicabilityMode,
        systemLocked: protectedEntry || undefined,
        retired,
        minAcceptedPolicyVersion:
          requireRecertification && !retired
            ? activeVersion + 1
            : restoredMinAcceptedVersion,
        requireRecertification: Boolean(requireRecertification && !retired),
        programs: {
          ddd: buildProgramConfig(dddForm, trimmedLabel),
          hha: buildProgramConfig(hhaForm, trimmedLabel),
        },
      },
    };
    const activeDddCount = Object.values(nextRequirements).filter(
      (r) => !r.retired && r.programs.ddd?.enabled,
    ).length;
    const activeHhaCount = Object.values(nextRequirements).filter(
      (r) => !r.retired && r.programs.hha?.enabled,
    ).length;
    if (activeDddCount > catalog.maxRequirementsPerProgram) {
      return `DDD bundle cannot exceed ${catalog.maxRequirementsPerProgram} active requirements.`;
    }
    if (activeHhaCount > catalog.maxRequirementsPerProgram) {
      return `HHA bundle cannot exceed ${catalog.maxRequirementsPerProgram} active requirements.`;
    }

    return null;
  };

  const handleSave = async () => {
    if (readOnly) return;
    setErrorMessage(null);
    setConflictRevision(null);

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const trimmedId = id.trim();
    const trimmedLabel = label.trim();
    const restoredMinAcceptedVersion =
      catalog.active.requirements[trimmedId]?.minAcceptedPolicyVersion ?? 1;
    const minAcceptedPolicyVersion =
      requireRecertification && !retired
        ? activeVersion + 1
        : restoredMinAcceptedVersion;

    const updatedRequirement: CatalogRequirement = {
      id: trimmedId,
      label: trimmedLabel,
      courseSource,
      applicabilityMode,
      ...(protectedEntry ? { systemLocked: true } : {}),
      retired,
      minAcceptedPolicyVersion,
      requireRecertification: Boolean(requireRecertification && !retired),
      programs: {
        ddd: buildProgramConfig(dddForm, trimmedLabel),
        hha: buildProgramConfig(hhaForm, trimmedLabel),
      },
    };

    const nextRequirements: Record<string, CatalogRequirement> = {
      ...catalog.draft.requirements,
      [trimmedId]: updatedRequirement,
    };

    try {
      await saveCatalogDraft({
        expectedRevision: catalog.draft.revision,
        changeSummary: catalog.draft.changeSummary || undefined,
        requirements: nextRequirements,
      }).unwrap();
      toast.success(
        mode === "create"
          ? `Added "${trimmedLabel}" to draft`
          : `Saved draft changes for "${trimmedLabel}"`,
      );
      onOpenChange(false);
    } catch (error) {
      const parsed = parseTrainingPolicyApiError(
        error,
        "Failed to save training catalog draft.",
      );
      if (parsed.status === 409 || parsed.code === "TRAINING_POLICY_DRAFT_CONFLICT") {
        const rev = parsed.currentRevision ?? catalog.draft.revision + 1;
        setConflictRevision(rev);
        onConflict(rev);
      }
      setErrorMessage(parsed.message);
    }
  };

  const renderProgramSection = (
    programKey: "ddd" | "hha",
    title: string,
    form: ProgramFormState,
    setForm: (next: ProgramFormState) => void,
    lockEnabled: boolean,
  ) => (
    <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-4 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            id={`prog-${programKey}-enabled`}
            type="checkbox"
            checked={form.enabled}
            disabled={readOnly || lockEnabled || isSaving}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
            className="h-4 w-4 rounded border-[#cdd3d8] accent-[#003839] dark:accent-[#0f7e7d]"
          />
          <Label
            htmlFor={`prog-${programKey}-enabled`}
            className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]"
          >
            {title}
          </Label>
          {lockEnabled && (
            <span className="inline-flex items-center gap-1 rounded bg-[#e0f3f3] px-1.5 py-0.5 text-[11px] font-medium text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
              <Lock aria-hidden="true" className="h-3 w-3" />
              Required
            </span>
          )}
        </div>
        <AgencyPill tone={form.enabled ? "green" : "grey"}>
          {form.enabled ? "Enabled" : "Disabled"}
        </AgencyPill>
      </div>

      {form.enabled && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label
              htmlFor={`prog-${programKey}-deadline-type`}
              className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
            >
              Deadline type
            </Label>
            <Select
              value={form.deadlineType}
              disabled={readOnly || isSaving}
              onValueChange={(value) =>
                setForm({
                  ...form,
                  deadlineType: value as "before_work" | "days_from_hire",
                })
              }
            >
              <SelectTrigger
                id={`prog-${programKey}-deadline-type`}
                className={INPUT_CLASS}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="before_work">Before work</SelectItem>
                <SelectItem value="days_from_hire">Days from hire</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.deadlineType === "days_from_hire" && (
            <div className="flex flex-col gap-1">
              <Label
                htmlFor={`prog-${programKey}-deadline-days`}
                className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
              >
                Days from hire (1–365)
              </Label>
              <Input
                id={`prog-${programKey}-deadline-days`}
                type="number"
                min={1}
                max={365}
                value={form.deadlineDays}
                disabled={readOnly || isSaving}
                onChange={(e) => setForm({ ...form, deadlineDays: e.target.value })}
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div className="flex flex-col gap-1 sm:col-span-2">
            <div className="flex items-center gap-2 pt-1">
              <input
                id={`prog-${programKey}-has-renewal`}
                type="checkbox"
                checked={form.hasRenewal}
                disabled={readOnly || cprProtected || isSaving}
                onChange={(e) => setForm({ ...form, hasRenewal: e.target.checked })}
                className="h-4 w-4 rounded border-[#cdd3d8] accent-[#003839] dark:accent-[#0f7e7d]"
              />
              <Label
                htmlFor={`prog-${programKey}-has-renewal`}
                className="text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
              >
                Recurring renewal required
                {cprProtected && " (locked on CPR)"}
              </Label>
            </div>
          </div>

          {form.hasRenewal && (
            <>
              <div className="flex flex-col gap-1">
                <Label
                  htmlFor={`prog-${programKey}-renewal-months`}
                  className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
                >
                  Renewal interval (months, 6–60)
                </Label>
                <Input
                  id={`prog-${programKey}-renewal-months`}
                  type="number"
                  min={6}
                  max={60}
                  value={form.renewalMonths}
                  disabled={readOnly || isSaving}
                  onChange={(e) =>
                    setForm({ ...form, renewalMonths: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label
                  htmlFor={`prog-${programKey}-renewal-window`}
                  className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
                >
                  Renewal window (days before expiry)
                </Label>
                <Input
                  id={`prog-${programKey}-renewal-window`}
                  type="number"
                  min={1}
                  max={180}
                  value={form.renewalWindowDays}
                  disabled={readOnly || isSaving}
                  onChange={(e) =>
                    setForm({ ...form, renewalWindowDays: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </>
          )}

          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label
              htmlFor={`prog-${programKey}-policy-source`}
              className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
            >
              Policy citation / source
            </Label>
            <Input
              id={`prog-${programKey}-policy-source`}
              value={form.policySource}
              disabled={readOnly || isSaving}
              onChange={(e) => setForm({ ...form, policySource: e.target.value })}
              placeholder="e.g. DDD training standard"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label
              htmlFor={`prog-${programKey}-evidence`}
              className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
            >
              Evidence criteria
            </Label>
            <Textarea
              id={`prog-${programKey}-evidence`}
              rows={2}
              value={form.evidenceCriteria}
              disabled={readOnly || isSaving}
              onChange={(e) =>
                setForm({ ...form, evidenceCriteria: e.target.value })
              }
              placeholder="Describe acceptable completion certificate or transcript evidence..."
              className="rounded-[10px] border border-[#dcdfe2] bg-white text-[14px] text-[#10141a] dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7]"
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isSaving) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90vh] w-[min(680px,95vw)] flex-col overflow-hidden rounded-[16px] border border-[#e4e7ea] bg-white p-0 dark:border-white/10 dark:bg-[#1b232b]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
          <div>
            <DialogTitle className="text-[20px] font-semibold leading-snug text-[#10141a] dark:text-[#f4f6f7]">
              {readOnly
                ? "Requirement Details"
                : mode === "create"
                  ? "Add Regulatory Requirement"
                  : "Edit Draft Requirement"}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
              {readOnly
                ? `Read-only catalog inspection · Active policy v${activeVersion}`
                : `Draft revision #${catalog.draft.revision} · Based on published v${catalog.draft.baseVersion}`}
            </DialogDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[#e4e7ea] bg-[#f4f5f6] text-[#10141a] hover:bg-[#e4e7ea] dark:border-white/15 dark:bg-white/5 dark:text-[#f4f6f7] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {protectedEntry && (
            <div className="flex items-start gap-2.5 rounded-[12px] border border-[#007679]/25 bg-[#e0f3f3] px-3.5 py-2.5 text-[13px] text-[#005c5e] dark:border-[#7fd3d3]/25 dark:bg-[#0f7e7d]/15 dark:text-[#8ce3e3]">
              <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {dddGate
                  ? "Protected NJ DDD onboarding gate: this requirement cannot be retired, disabled for DDD, or moved off CDS."
                  : cprProtected
                    ? "Protected CPR requirement: cannot be retired, disabled for DDD or HHA, changed off conditional CPR applicability, or stripped of renewal months."
                    : "This requirement is system-locked and cannot be retired."}
              </span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-[12px] border border-[#f5c2c0] bg-[#fdf2f1] px-3.5 py-2.5 text-[13px] text-[#b42318] dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10 dark:text-[#f8a1a1]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {conflictRevision !== null && (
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
                    Reload latest draft (#{conflictRevision})
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeDiffs.length > 0 && (
            <div className="rounded-[12px] border border-[#f0d58c] bg-[#fff8e6] p-3 text-[12.5px] dark:border-[#e0b400]/35 dark:bg-[#e0b400]/10">
              <p className="font-semibold text-[#6b4c00] dark:text-[#f4d678]">
                Unpublished draft differences vs v{activeVersion}
              </p>
              <ul className="mt-1.5 space-y-1">
                {activeDiffs.map((diff) => (
                  <li key={diff.field} className="text-[#4b535b] dark:text-[#c9d1d4]">
                    <span className="font-medium">{diff.field}:</span>{" "}
                    <span className="rounded bg-[#fde8e6] px-1 text-[#b42318] line-through dark:bg-[#ef4444]/20 dark:text-[#f8a1a1]">
                      {diff.before}
                    </span>{" "}
                    →{" "}
                    <span className="rounded bg-[#e6f6ec] px-1 text-[#1a7f37] dark:bg-[#30a46c]/20 dark:text-[#7ee2a8]">
                      {diff.after}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label
                htmlFor="req-id"
                className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
              >
                Requirement ID
              </Label>
              <Input
                id="req-id"
                value={id}
                disabled={readOnly || mode === "edit" || isSaving}
                onChange={(e) => setId(e.target.value.toLowerCase())}
                placeholder="e.g. trauma-informed-refresher"
                className={`${INPUT_CLASS} font-mono`}
              />
              <span className="text-[11.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                Lowercase slug (3–80 chars); immutable after creation.
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <Label
                htmlFor="req-label"
                className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
              >
                Display label
              </Label>
              <Input
                id="req-label"
                value={label}
                disabled={readOnly || isSaving}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Trauma-Informed Annual Refresher"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-col gap-1">
              <Label
                htmlFor="req-course-source"
                className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
              >
                Course source {dddGate && "(locked to CDS)"}
              </Label>
              <Select
                value={courseSource}
                disabled={readOnly || dddGate || isSaving}
                onValueChange={(v) => setCourseSource(v as CourseSource)}
              >
                <SelectTrigger id="req-course-source" className={INPUT_CLASS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CDS">CDS (College of Direct Support)</SelectItem>
                  <SelectItem value="BC">BC (Boggs Center)</SelectItem>
                  <SelectItem value="PDT">PDT / External Certificate</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1">
              <Label
                htmlFor="req-applicability"
                className="text-[12px] font-medium text-[#10141a] dark:text-[#f4f6f7]"
              >
                Applicability {cprProtected && "(locked)"}
              </Label>
              <Select
                value={applicabilityMode}
                disabled={readOnly || cprProtected || isSaving}
                onValueChange={(v) => setApplicabilityMode(v as ApplicabilityMode)}
              >
                <SelectTrigger id="req-applicability" className={INPUT_CLASS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="always">All active program staff</SelectItem>
                  <SelectItem value="cpr_service">
                    Conditional: client.cprRequired (CPR)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3">
            {renderProgramSection(
              "ddd",
              "NJ DDD Program",
              dddForm,
              setDddForm,
              dddGate || cprProtected,
            )}
            {renderProgramSection(
              "hha",
              "HHA Program",
              hhaForm,
              setHhaForm,
              cprProtected,
            )}
          </div>

          {!readOnly && (
            <div className="space-y-2.5 rounded-[12px] border border-[#e4e7ea] p-3.5 dark:border-white/10">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#5b636b] dark:text-[#9aa4a8]">
                Rollout &amp; Lifecycle Controls
              </p>

              <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
                <input
                  type="checkbox"
                  checked={requireRecertification}
                  disabled={isSaving || retired}
                  onChange={(e) => setRequireRecertification(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#cdd3d8] accent-[#003839] dark:accent-[#0f7e7d]"
                />
                <span>
                  <strong className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                    Require existing staff to re-certify on v{activeVersion + 1}
                  </strong>
                  <span className="block text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                    Sets <code>minAcceptedPolicyVersion = {activeVersion + 1}</code>. Leave unchecked for non-breaking metadata or deadline edits so existing acceptances remain valid.
                  </span>
                </span>
              </label>

              {mode === "edit" && (
                <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
                  <input
                    type="checkbox"
                    checked={retired}
                    disabled={isSaving || protectedEntry}
                    onChange={(e) => setRetired(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#cdd3d8] accent-[#b42318]"
                  />
                  <span>
                    <strong className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                      Retire requirement in draft
                    </strong>
                    <span className="block text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                      {protectedEntry
                        ? "Disabled for protected statutory requirements."
                        : "Marks this course not required on next publish while preserving historical staff records."}
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-row justify-end gap-2.5 border-t border-[#eceef0] px-5 py-3.5 dark:border-white/10">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
            className="rounded-[10px] border-[#dcdfe2] dark:border-white/15"
          >
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && (
            <Button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="rounded-[10px] bg-[#003839] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
            >
              {isSaving
                ? "Saving draft..."
                : mode === "create"
                  ? "Add to draft"
                  : "Save draft"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
