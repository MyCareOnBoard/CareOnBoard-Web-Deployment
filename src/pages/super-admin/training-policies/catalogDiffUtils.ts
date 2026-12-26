import type {
  CatalogDiffModifiedEntry,
  CatalogRequirement,
  CatalogSnapshot,
  ProgramRequirementConfig,
  TrainingDeadline,
  TrainingProgramKey,
} from "@/lib/api/superAdminTrainingPolicies";

export const PROTECTED_DDD_GATE_IDS = new Set([
  "ddd-life-threatening-emergencies",
  "ddd-stephen-komninos-law",
  "abuse-neglect-prevention",
]);

export const PROTECTED_CPR_ID = "cpr-certification";

export const REQUIREMENT_ID_REGEX = /^[a-z0-9][a-z0-9-]{2,79}$/;

export type RequirementDraftStatus =
  | "published"
  | "added"
  | "modified"
  | "retired"
  | "reactivated";

export interface FieldDiffEntry {
  field: string;
  before: string;
  after: string;
}

export function isProtectedDddGate(id: string): boolean {
  return PROTECTED_DDD_GATE_IDS.has(id);
}

export function isProtectedCpr(id: string): boolean {
  return id === PROTECTED_CPR_ID;
}

export function isProtectedRequirement(
  id: string,
  protectedRequirementIds: string[] = [],
  requirement?: CatalogRequirement | null,
): boolean {
  return (
    Boolean(requirement?.systemLocked) ||
    PROTECTED_DDD_GATE_IDS.has(id) ||
    id === PROTECTED_CPR_ID ||
    protectedRequirementIds.includes(id)
  );
}

export function formatDeadline(deadline?: TrainingDeadline | null): string {
  if (!deadline) return "Before work";
  if (deadline.type === "before_work") return "Before work";
  const days = Number(deadline.days);
  return Number.isFinite(days) && days > 0
    ? `${days} days from hire`
    : "Days from hire";
}

export function formatRenewal(renewalMonths?: number | null): string {
  if (renewalMonths === null || renewalMonths === undefined) {
    return "No renewal";
  }
  if (renewalMonths === 12) return "Annual (12m)";
  return `Every ${renewalMonths}m`;
}

export function formatProgramDeadlineSummary(
  req: CatalogRequirement,
  activeProgramFilter: "all" | TrainingProgramKey,
): string {
  const programsToShow: TrainingProgramKey[] =
    activeProgramFilter === "all"
      ? (["ddd", "hha"] as TrainingProgramKey[]).filter(
          (key) => req.programs[key]?.enabled,
        )
      : req.programs[activeProgramFilter]?.enabled
        ? [activeProgramFilter]
        : [];

  if (programsToShow.length === 0) {
    return "Disabled for selected program";
  }

  if (programsToShow.length === 1) {
    const cfg = req.programs[programsToShow[0]];
    return `${formatDeadline(cfg.deadline)} · ${formatRenewal(cfg.renewalMonths)}`;
  }

  const ddd = req.programs.ddd;
  const hha = req.programs.hha;
  const dddText = `${formatDeadline(ddd.deadline)} · ${formatRenewal(ddd.renewalMonths)}`;
  const hhaText = `${formatDeadline(hha.deadline)} · ${formatRenewal(hha.renewalMonths)}`;
  if (dddText === hhaText) return dddText;
  return `DDD: ${dddText} / HHA: ${hhaText}`;
}

function normalizeProgramConfig(cfg?: ProgramRequirementConfig): string {
  if (!cfg || !cfg.enabled) {
    return JSON.stringify({ enabled: false });
  }
  return JSON.stringify({
    enabled: true,
    label: (cfg.label ?? "").trim(),
    policySource: (cfg.policySource ?? "").trim(),
    evidenceCriteria: (cfg.evidenceCriteria ?? "").trim(),
    deadline:
      cfg.deadline?.type === "days_from_hire"
        ? { type: "days_from_hire", days: Number(cfg.deadline.days ?? 30) }
        : { type: "before_work" },
    renewalMonths:
      cfg.renewalMonths === null || cfg.renewalMonths === undefined
        ? null
        : Number(cfg.renewalMonths),
    renewalWindowDays: Number(cfg.renewalWindowDays ?? 30),
  });
}

export function computeRequirementFieldDiffs(
  before: CatalogRequirement | undefined,
  after: CatalogRequirement | undefined,
): FieldDiffEntry[] {
  if (!before || !after) return [];
  const diffs: FieldDiffEntry[] = [];

  if (before.label.trim() !== after.label.trim()) {
    diffs.push({ field: "Label", before: before.label, after: after.label });
  }
  if (before.courseSource !== after.courseSource) {
    diffs.push({
      field: "Course source",
      before: before.courseSource,
      after: after.courseSource,
    });
  }
  if (before.applicabilityMode !== after.applicabilityMode) {
    diffs.push({
      field: "Applicability",
      before: before.applicabilityMode,
      after: after.applicabilityMode,
    });
  }
  if (Boolean(before.retired) !== Boolean(after.retired)) {
    diffs.push({
      field: "Status",
      before: before.retired ? "Retired" : "Active",
      after: after.retired ? "Retired" : "Active",
    });
  }
  if (
    (before.minAcceptedPolicyVersion || 1) !==
    (after.minAcceptedPolicyVersion || 1)
  ) {
    diffs.push({
      field: "Min accepted policy version",
      before: `v${before.minAcceptedPolicyVersion || 1}`,
      after: `v${after.minAcceptedPolicyVersion || 1}`,
    });
  }
  if (
    Boolean(before.requireRecertification) !==
    Boolean(after.requireRecertification)
  ) {
    diffs.push({
      field: "Recertification required",
      before: before.requireRecertification ? "Yes" : "No",
      after: after.requireRecertification ? "Yes" : "No",
    });
  }

  for (const program of ["ddd", "hha"] as const) {
    const labelPrefix = program.toUpperCase();
    const prev = before.programs[program];
    const next = after.programs[program];
    if (Boolean(prev?.enabled) !== Boolean(next?.enabled)) {
      diffs.push({
        field: `${labelPrefix} enabled`,
        before: prev?.enabled ? "Enabled" : "Disabled",
        after: next?.enabled ? "Enabled" : "Disabled",
      });
    }
    if (prev?.enabled && next?.enabled) {
      if ((prev.label ?? "").trim() !== (next.label ?? "").trim()) {
        diffs.push({
          field: `${labelPrefix} label`,
          before: prev.label || "—",
          after: next.label || "—",
        });
      }
      if ((prev.policySource ?? "").trim() !== (next.policySource ?? "").trim()) {
        diffs.push({
          field: `${labelPrefix} policy source`,
          before: prev.policySource || "—",
          after: next.policySource || "—",
        });
      }
      if (
        (prev.evidenceCriteria ?? "").trim() !==
        (next.evidenceCriteria ?? "").trim()
      ) {
        diffs.push({
          field: `${labelPrefix} evidence criteria`,
          before: prev.evidenceCriteria || "—",
          after: next.evidenceCriteria || "—",
        });
      }
      const prevDeadline = formatDeadline(prev.deadline);
      const nextDeadline = formatDeadline(next.deadline);
      if (prevDeadline !== nextDeadline) {
        diffs.push({
          field: `${labelPrefix} deadline`,
          before: prevDeadline,
          after: nextDeadline,
        });
      }
      const prevRenewal = formatRenewal(prev.renewalMonths);
      const nextRenewal = formatRenewal(next.renewalMonths);
      if (prevRenewal !== nextRenewal) {
        diffs.push({
          field: `${labelPrefix} renewal`,
          before: prevRenewal,
          after: nextRenewal,
        });
      }
      if (
        Number(prev.renewalWindowDays ?? 30) !==
        Number(next.renewalWindowDays ?? 30)
      ) {
        diffs.push({
          field: `${labelPrefix} renewal window`,
          before: `${prev.renewalWindowDays ?? 30}d`,
          after: `${next.renewalWindowDays ?? 30}d`,
        });
      }
    }
  }

  return diffs;
}

export function getRequirementDraftStatus(
  id: string,
  activeRequirements: Record<string, CatalogRequirement>,
  draftRequirements: Record<string, CatalogRequirement>,
): RequirementDraftStatus {
  const activeReq = activeRequirements[id];
  const draftReq = draftRequirements[id];
  if (!activeReq && draftReq) return "added";
  if (activeReq && !activeReq.retired && !draftReq) return "retired";
  if (!activeReq || !draftReq) return "published";

  if (!activeReq.retired && draftReq.retired) return "retired";
  if (activeReq.retired && !draftReq.retired) return "reactivated";

  const changed =
    activeReq.label.trim() !== draftReq.label.trim() ||
    activeReq.courseSource !== draftReq.courseSource ||
    activeReq.applicabilityMode !== draftReq.applicabilityMode ||
    (activeReq.minAcceptedPolicyVersion || 1) !==
      (draftReq.minAcceptedPolicyVersion || 1) ||
    Boolean(activeReq.requireRecertification) !==
      Boolean(draftReq.requireRecertification) ||
    normalizeProgramConfig(activeReq.programs.ddd) !==
      normalizeProgramConfig(draftReq.programs.ddd) ||
    normalizeProgramConfig(activeReq.programs.hha) !==
      normalizeProgramConfig(draftReq.programs.hha);

  return changed ? "modified" : "published";
}

export function countDraftChanges(
  activeRequirements: Record<string, CatalogRequirement>,
  draftRequirements: Record<string, CatalogRequirement>,
): number {
  const allIds = new Set([
    ...Object.keys(activeRequirements),
    ...Object.keys(draftRequirements),
  ]);
  let count = 0;
  for (const id of allIds) {
    if (getRequirementDraftStatus(id, activeRequirements, draftRequirements) !== "published") {
      count++;
    }
  }
  return count;
}

function formatUnknownValue(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" || typeof value === "number") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function normalizeModifiedDiffEntry(
  entry: CatalogDiffModifiedEntry,
  activeSnapshot?: CatalogSnapshot,
  draftRequirements?: Record<string, CatalogRequirement>,
): { id: string; label: string; fields: FieldDiffEntry[] } {
  const id = typeof entry === "string" ? entry : entry.id;
  const label =
    (typeof entry !== "string" && entry.label) ||
    draftRequirements?.[id]?.label ||
    activeSnapshot?.requirements?.[id]?.label ||
    id;

  const parsedFields: FieldDiffEntry[] = [];
  const stringFieldLabels: string[] = [];

  if (typeof entry !== "string") {
    if (Array.isArray(entry.fields)) {
      for (const item of entry.fields) {
        if (typeof item === "string") {
          stringFieldLabels.push(item);
        } else if (item && typeof item === "object") {
          parsedFields.push({
            field: item.field || item.path || "Field",
            before: formatUnknownValue(item.before),
            after: formatUnknownValue(item.after),
          });
        }
      }
    } else if (entry.fields && typeof entry.fields === "object") {
      for (const [key, val] of Object.entries(entry.fields)) {
        parsedFields.push({
          field: key,
          before: formatUnknownValue(val?.before),
          after: formatUnknownValue(val?.after),
        });
      }
    } else if (Array.isArray(entry.changes)) {
      for (const change of entry.changes) {
        if (typeof change === "string") {
          stringFieldLabels.push(change);
        } else if (change && typeof change === "object") {
          parsedFields.push({
            field: change.field || change.path || "Field",
            before: formatUnknownValue(change.before),
            after: formatUnknownValue(change.after),
          });
        }
      }
    }
  }

  if (parsedFields.length === 0 && activeSnapshot && draftRequirements) {
    const localDiffs = computeRequirementFieldDiffs(
      activeSnapshot.requirements[id],
      draftRequirements[id],
    );
    if (localDiffs.length > 0) {
      return {
        id,
        label,
        fields: localDiffs,
      };
    }
  }

  if (parsedFields.length === 0 && stringFieldLabels.length > 0) {
    return {
      id,
      label,
      fields: stringFieldLabels.map((field) => ({
        field,
        before: "Previous",
        after: "Updated",
      })),
    };
  }

  return { id, label, fields: parsedFields };
}

export function formatIsoTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
