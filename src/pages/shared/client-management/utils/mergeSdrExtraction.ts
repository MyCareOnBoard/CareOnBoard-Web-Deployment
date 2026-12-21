import { format } from "date-fns";

import type { DocKey, AddClientFormData, Outcome, Service, ServiceSdrDetails } from "../types/formData";
import { SDR_DETAILS_LIST_MAX } from "../types/formData";
import type {
  ExtractionServiceRow,
  ClientExtractionResponse,
} from "../types/clientExtraction";
import { isDocKeyForImport } from "../types/clientExtraction";
import { trimWizardSdrDetailsForApi } from "./outcomeServices";
import {
  applySdrDetailsScalarPatch,
  buildOutcomesFromSdrExtraction,
  extractionSdrToWizardDraft,
  mapExtractionRowToWizardService,
  mergeSdrDetailsScalarFields,
  resolveExtractedServiceDisplayName,
  resolveExtractedSdrFrequency,
} from "./mapExtractionSdrFields";
import { wizardHasAnchorServices } from "./sdrImportAvailableServices";
import {
  capPersistAndDerive,
  sanitizeWeeklyPartsFromUnknown,
  WEEKLY_DIST_DISPLAY_CAP,
} from "./sdrWeeklyDistribution";
import { applySdrAuthorizationOverride } from "./normalizeExtractedServiceAuthorization";
import {
  applyDerivedDocDatesToSlot,
  parseIsoOrUsDate,
  toCivilDate,
} from "./extractionDateUtils";

export { parseIsoOrUsDate };

function normalizeOutcomeKey(s: string | undefined): string {
  return String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function normalizeNameToken(s: string | undefined): string {
  return String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Normalize procedure/service code for matching: ignore case and internal whitespace while preserving modifiers. */
function normalizeServiceCodeToken(code: string | undefined): string {
  return String(code ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** Derive a one-line display summary from structured SDR fields (nothing stored redundantly). */
export function deriveSdrBreakdownSummary(d?: ServiceSdrDetails): string {
  if (!d) return "";
  const parts: string[] = [];
  if (d.setting?.trim()) parts.push(`Setting: ${d.setting.trim()}`);
  const freq = [d.frequency?.trim(), d.duration?.trim()].filter(Boolean).join(", ");
  if (freq) parts.push(freq);
  if (d.staffing?.trim()) parts.push(`Staffing: ${d.staffing.trim()}`);
  const dm = (d.deliveryMethods ?? []).filter(Boolean).slice(0, 3);
  if (dm.length) parts.push(dm.join("; "));
  const tasks = (d.supportTasks ?? []).filter(Boolean).slice(0, 3);
  if (tasks.length) parts.push(`Tasks: ${tasks.join("; ")}`);
  return parts.join(" · ").trim();
}

/** One-line summary of SDR enrichment that will be applied (for review UI). */
export function formatSdrPatchSummary(patch: Partial<Service>): string {
  const parts: string[] = [];
  if (patch.procedureName?.trim()) parts.push(`Procedure: ${patch.procedureName.trim()}`);
  if (patch.totalHours?.trim()) parts.push(`SDR hrs: ${patch.totalHours.trim()}`);
  if (patch.totalUnits?.trim()) parts.push(`Units: ${patch.totalUnits.trim()}`);
  if (patch.totalCost?.trim()) parts.push(`Cost: ${patch.totalCost.trim()}`);
  const src = patch.sdrDetails?.source;
  if (src?.claimsSource?.trim()) parts.push(`Payer: ${src.claimsSource.trim()}`);
  if (src?.provider?.trim()) parts.push(`SDR provider: ${src.provider.trim()}`);
  const metaBits: string[] = [];
  if (patch.startAuthDate && Number.isFinite(patch.startAuthDate.getTime())) {
    metaBits.push(format(patch.startAuthDate, "MM/dd/yyyy"));
  }
  if (patch.endAuthDate && Number.isFinite(patch.endAuthDate.getTime())) {
    metaBits.push(format(patch.endAuthDate, "MM/dd/yyyy"));
  }
  const paMeta = patch.sdrPriorAuthorization;
  const paNum = (paMeta?.paNumber ?? "").trim();
  const unitsTill = (paMeta?.approvedUnitsTillDate ?? "").trim();
  if (paNum) metaBits.push(paNum);
  if (unitsTill) metaBits.push(unitsTill);
  if (metaBits.length) parts.push(`PA: ${metaBits.join(" · ")}`);
  const wd = patch.sdrWeeklyDistribution;
  if (wd?.standardLine?.trim()) parts.push(`Weekly: ${wd.standardLine.trim()}`);
  const rowCount =
    wd?.rows?.filter((r) => (r.weekRange ?? "").trim() || (r.units ?? "").trim() || (r.hours ?? "").trim())
      .length ?? 0;
  if (rowCount) parts.push(`${rowCount} weekly row(s)`);
  const blur = deriveSdrBreakdownSummary(patch.sdrDetails);
  if (blur) parts.push(blur);
  return parts.join(" · ").trim();
}

/** True when any structured SDR authorization field is present on the service row (for Stage 2 UI). */
export function hasSdrAuthorizationDetails(service: Service): boolean {
  if ((service.totalHours ?? "").trim()) return true;
  if ((service.totalUnits ?? "").trim()) return true;
  if ((service.totalCost ?? "").trim()) return true;
  if ((service.procedureName ?? "").trim()) return true;
  if ((service.unitType ?? "").trim()) return true;
  const pa = service.sdrPriorAuthorization;
  if (
    pa &&
    typeof pa === "object" &&
    Object.values(pa).some((v) => typeof v === "string" && !!(v as string).trim())
  ) {
    return true;
  }
  const wd = service.sdrWeeklyDistribution;
  if ((wd?.standardLine ?? "").trim()) return true;
  if ((wd?.rows?.length ?? 0) > 0) return true;
  return false;
}

export function substantiveWizardSdr(svc: Service): boolean {
  const d = svc.sdrDetails;
  if (!d) return false;
  return !!(
    (d.deliveryMethods?.length ?? 0) > 0 ||
    (d.supportTasks?.length ?? 0) > 0 ||
    !!(d.frequency?.trim() || d.duration?.trim() || d.setting?.trim() || d.staffing?.trim()) ||
    !!(
      d.source &&
      (d.source.outcomeStatement?.trim() ||
        d.source.serviceCode?.trim() ||
        d.source.serviceName?.trim() ||
        d.source.provider?.trim() ||
        d.source.claimsSource?.trim())
    )
  );
}

export function formatDiagnosisEntryLine(entry?: {
  diagnosisCode?: string;
  diagnosisDescription?: string;
}): string | undefined {
  const c = entry?.diagnosisCode?.trim() ?? "";
  const d = entry?.diagnosisDescription?.trim() ?? "";
  if (!c && !d) return undefined;
  if (c && d) return `${c} - ${d}`;
  return c || d;
}

function buildDiagnosisFromSdrExtraction(
  extraction: ClientExtractionResponse | null | undefined,
): string | undefined {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const { row } of flattenExtractionOutcomeServices(extraction)) {
    const line = formatDiagnosisEntryLine(row);
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(line);
  }
  return lines.length > 0 ? lines.join("\n") : undefined;
}

export function resolveSdrDiagnosis(
  extraction: ClientExtractionResponse | null | undefined,
): string | undefined {
  const normalized = extraction?.draft?.stage3?.diagnosis?.trim();
  if (normalized) return normalized;
  return buildDiagnosisFromSdrExtraction(extraction);
}

export function mergeDiagnosisLines(
  existing: string | undefined,
  incoming: string,
  overwrite: boolean,
): string | undefined {
  const incomingTrimmed = incoming.trim();
  if (!incomingTrimmed) return existing?.trim() || undefined;
  if (overwrite) return incomingTrimmed;

  const merged: string[] = [];
  const seen = new Set<string>();
  for (const raw of (existing ?? "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(line);
  }
  for (const raw of incomingTrimmed.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(line);
  }
  return merged.length > 0 ? merged.join("\n") : undefined;
}

function applySdrDiagnosisToForm(
  form: AddClientFormData,
  extraction: ClientExtractionResponse | null | undefined,
  overwrite: boolean,
): AddClientFormData {
  const incoming = resolveSdrDiagnosis(extraction);
  if (!incoming) return form;
  const diagnosis = mergeDiagnosisLines(form.stage3.diagnosis, incoming, overwrite);
  if (diagnosis === form.stage3.diagnosis) return form;
  return { ...form, stage3: { ...form.stage3, diagnosis } };
}

function buildBootstrapSdrImportPreview(
  extraction: ClientExtractionResponse | null | undefined,
): SdrImportPreviewRow {
  const matched: SdrMatchedPreviewLine[] = [];
  const warnings: string[] = [];
  let weeklyTruncationWarned = false;

  for (const { row, parentOutcomeStmt } of flattenExtractionOutcomeServices(extraction)) {
    if (
      !weeklyTruncationWarned &&
      row.weeklyDistribution &&
      typeof row.weeklyDistribution === "object"
    ) {
      const wdRaw = row.weeklyDistribution as Record<string, unknown>;
      const rowsRaw = Array.isArray(wdRaw.rows) ? wdRaw.rows : [];
      if (rowsRaw.length > WEEKLY_DIST_DISPLAY_CAP) {
        warnings.push(
          `Weekly distribution exceeds ${WEEKLY_DIST_DISPLAY_CAP} rows; only the first ${WEEKLY_DIST_DISPLAY_CAP} will be stored.`,
        );
        weeklyTruncationWarned = true;
      }
    }

    const codeNorm = normalizeServiceCodeToken(row.code);
    const nameNorm = normalizeNameToken(row.name);
    const svc = mapExtractionRowToWizardService(row);
    const hasPayload =
      !!codeNorm ||
      !!nameNorm ||
      !!(row.procedureName ?? "").trim() ||
      !!(row.totalHours ?? "").trim() ||
      !!(row.totalUnits ?? "").trim() ||
      substantiveWizardSdr(svc) ||
      hasSdrAuthorizationDetails(svc);

    if (!hasPayload) continue;

    matched.push({
      extractOutcomeSnippet: parentOutcomeStmt || "(none)",
      extractCode: row.code ?? "",
      extractName: row.name ?? "",
      wizardOutcomeIndex: -1,
      wizardOutcomeId: "",
      wizardServiceId: svc.id,
      wizardOutcomeLabel: parentOutcomeStmt || "From SDR",
      wizardServiceCode: svc.code ?? "",
      wizardServiceName: svc.name ?? "",
      matchReason: "code_unique_global",
      patchDraft: { ...svc },
    });
  }

  return { matched, needsReview: [], skipped: [], keptExisting: [], warnings };
}

function sanitizePriorAuth(raw: unknown): Service["sdrPriorAuthorization"] | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const p = raw as Record<string, unknown>;
  const keys = ["startDate", "endDate", "paNumber", "approvedUnitsTillDate"] as const;
  const next: Partial<Record<(typeof keys)[number], string>> = {};
  for (const k of keys) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) next[k] = v.trim();
  }
  return Object.keys(next).length ? (next as Service["sdrPriorAuthorization"]) : undefined;
}

/** PA blob on wizard stores only extractor metadata; canonical auth dates live on startAuthDate/endAuthDate. */
function priorAuthMetadataOnly(
  pa: Service["sdrPriorAuthorization"] | undefined,
): Service["sdrPriorAuthorization"] | undefined {
  if (!pa || typeof pa !== "object") return undefined;
  const out: Service["sdrPriorAuthorization"] = {};
  const n = typeof pa.paNumber === "string" ? pa.paNumber.trim() : "";
  const u = typeof pa.approvedUnitsTillDate === "string" ? pa.approvedUnitsTillDate.trim() : "";
  if (n) out.paNumber = n;
  if (u) out.approvedUnitsTillDate = u;
  return Object.keys(out).length ? out : undefined;
}

function buildSdrEnrichmentPatch(row: ExtractionServiceRow, wizardSvc: Service, overwrite: boolean): Partial<Service> {
  const patch: Partial<Service> = {};

  function wizardHasSparsePrior(pa: Service["sdrPriorAuthorization"] | undefined): boolean {
    if (!pa || typeof pa !== "object") return false;
    return Object.values(pa).some((v) => typeof v === "string" && !!(v as string).trim());
  }

  function wizardHasWeekly(w?: Service["sdrWeeklyDistribution"]): boolean {
    if (!w || typeof w !== "object") return false;
    if ((w.standardLine ?? "").trim()) return true;
    return (w.rows?.length ?? 0) > 0;
  }

  function mergeScalar<K extends keyof Service>(key: K, incomingRaw: unknown) {
    if (incomingRaw === undefined || incomingRaw === null) return;
    const incoming =
      typeof incomingRaw === "string" ? incomingRaw.trim() : String(incomingRaw).trim();
    if (!incoming) return;
    const cur = wizardSvc[key];
    const curEmpty =
      cur === undefined ||
      cur === null ||
      (typeof cur === "string" && !(cur as string).trim());
    if (overwrite || curEmpty) (patch as Record<string, unknown>)[key as string] = incoming;
  }

  mergeScalar("procedureName", row.procedureName);
  mergeScalar("name", resolveExtractedServiceDisplayName(row));
  /** Top-level extractor `hours` may fill empty wizard scalar; superseded later when WD derivation yields hours. */
  mergeScalar("hours", row.hours);

  function wizardAuthDateMissing(d?: Date): boolean {
    return !d || !Number.isFinite(d.getTime());
  }

  const existingStart = !wizardAuthDateMissing(wizardSvc.startAuthDate)
    ? wizardSvc.startAuthDate
    : undefined;
  const existingEnd = !wizardAuthDateMissing(wizardSvc.endAuthDate)
    ? wizardSvc.endAuthDate
    : undefined;
  const pa = sanitizePriorAuth(row.priorAuthorization);
  const parsedStart = parseIsoOrUsDate(pa?.startDate) ?? parseIsoOrUsDate(row.sdrStartDate);
  const parsedEnd = parseIsoOrUsDate(pa?.endDate) ?? parseIsoOrUsDate(row.sdrEndDate);
  const willApplyStart = Boolean(parsedStart && (overwrite || !existingStart));
  const willApplyEnd = Boolean(parsedEnd && (overwrite || !existingEnd));
  const candidateStart = willApplyStart ? parsedStart : existingStart;
  const candidateEnd = willApplyEnd ? parsedEnd : existingEnd;
  const candidateStartYmd = toCivilDate(candidateStart);
  const candidateEndYmd = toCivilDate(candidateEnd);
  const postMergeValid =
    !candidateStartYmd || !candidateEndYmd || candidateStartYmd <= candidateEndYmd;

  if (postMergeValid) {
    if (willApplyStart && parsedStart) patch.startAuthDate = parsedStart;
    if (willApplyEnd && parsedEnd) patch.endAuthDate = parsedEnd;
  } else if (willApplyStart && willApplyEnd && parsedStart) {
    // Incoming pair itself is inverted: only keep parsedStart if it won't invert a kept existingEnd.
    const existingEndYmd = toCivilDate(existingEnd);
    const parsedStartYmd = toCivilDate(parsedStart);
    if (!existingEndYmd || (parsedStartYmd && parsedStartYmd <= existingEndYmd)) {
      patch.startAuthDate = parsedStart;
    }
  }
  if (pa) {
    const paMeta = priorAuthMetadataOnly(pa);
    if (paMeta && (overwrite || !wizardHasSparsePrior(wizardSvc.sdrPriorAuthorization))) {
      patch.sdrPriorAuthorization = paMeta;
    }
  }

  let weeklyDerivedTotalHours: string | undefined;
  const wdParts = sanitizeWeeklyPartsFromUnknown(row.weeklyDistribution);
  if (wdParts) {
    const { persisted, hours, totalHours } = capPersistAndDerive(wdParts);
    if (persisted && (overwrite || !wizardHasWeekly(wizardSvc.sdrWeeklyDistribution))) {
      patch.sdrWeeklyDistribution = persisted;
      const wizardHoursEmpty = !String(wizardSvc.hours ?? "").trim();
      if (overwrite || wizardHoursEmpty) {
        patch.hours = hours;
      }
      weeklyDerivedTotalHours = totalHours;
    }
  }

  Object.assign(patch, applySdrAuthorizationOverride(row, { weeklyDerivedTotalHours }));

  return patch;
}

type WizardSvcRef = {
  outcomeIdx: number;
  outcomeId: string;
  serviceId: string;
  outcomeKey: string;
  codeNorm: string;
  nameNorm: string;
  service: Service;
};

export type SdrMatchedPreviewLine = {
  extractOutcomeSnippet: string;
  extractCode: string;
  extractName: string;
  wizardOutcomeIndex: number;
  wizardOutcomeId: string;
  wizardServiceId: string;
  wizardOutcomeLabel: string;
  wizardServiceCode: string;
  wizardServiceName: string;
  matchReason:
    | "ai_matched_service"
    | "code_same_outcome"
    | "code_unique_global"
    | "name_same_outcome"
    | "name_unique_global";
  patchDraft: Partial<Service>;
};

export type SdrNeedsReviewPreviewLine = {
  extractOutcomeSnippet: string;
  extractCode: string;
  extractName: string;
  extractProvider?: string;
  reason: string;
};

export type SdrSkippedPreviewLine = {
  extractOutcomeSnippet: string;
  extractCode: string;
  extractName: string;
  reason?: string;
};

export type SdrImportPreviewRow = {
  matched: SdrMatchedPreviewLine[];
  needsReview: SdrNeedsReviewPreviewLine[];
  skipped: SdrSkippedPreviewLine[];
  keptExisting: SdrMatchedPreviewLine[];
  warnings: string[];
};

export function attachSdrFileToWizardDocs(
  docs: AddClientFormData["stage3"]["docs"],
  file: File | null | undefined,
): AddClientFormData["stage3"]["docs"] {
  if (!file) return docs;
  const slotKey = "sdr" as DocKey;
  if (!isDocKeyForImport(slotKey)) return docs;
  return docs.map((d) => (d.key === slotKey ? { ...d, file, fileName: file.name } : d));
}

function flattenExtractionOutcomeServices(extraction: ClientExtractionResponse | null | undefined): Array<{
  parentOutcomeStmt: string;
  parentOutcomeKey: string;
  row: ExtractionServiceRow;
}> {
  if (!extraction?.draft?.stage2?.outcomes?.length) return [];
  const out: Array<{
    parentOutcomeStmt: string;
    parentOutcomeKey: string;
    row: ExtractionServiceRow;
  }> = [];
  for (const o of extraction.draft.stage2.outcomes ?? []) {
    const stmt = (o?.statement ?? "").trim();
    const stmtKey = normalizeOutcomeKey(stmt);
    for (const row of o?.services ?? []) {
      if (!row || typeof row !== "object") continue;
      out.push({
        parentOutcomeStmt: stmt,
        parentOutcomeKey: stmtKey,
        row,
      });
    }
  }
  return out;
}

function indexWizard(outcomes: Outcome[]): WizardSvcRef[] {
  const refs: WizardSvcRef[] = [];
  outcomes.forEach((o, oi) => {
    (o.services ?? []).forEach((s) => {
      refs.push({
        outcomeIdx: oi,
        outcomeId: o.id,
        serviceId: s.id,
        outcomeKey: normalizeOutcomeKey(o.statement),
        codeNorm: normalizeServiceCodeToken(s.code),
        nameNorm: normalizeNameToken(s.name),
        service: s,
      });
    });
  });
  return refs;
}

const WIZ_OUTCOME_CODE_SEP = "\u001f";

type WizardIndexes = {
  refs: WizardSvcRef[];
  byOutcomeCode: Map<string, WizardSvcRef[]>;
  byOutcomeName: Map<string, WizardSvcRef[]>;
  byGlobalCode: Map<string, WizardSvcRef[]>;
  byGlobalName: Map<string, WizardSvcRef[]>;
};

function pushWizardRef(map: Map<string, WizardSvcRef[]>, key: string, w: WizardSvcRef) {
  const arr = map.get(key);
  if (arr) arr.push(w);
  else map.set(key, [w]);
}

function buildWizardIndexes(outcomes: Outcome[]): WizardIndexes {
  const refs = indexWizard(outcomes);
  const byOutcomeCode = new Map<string, WizardSvcRef[]>();
  const byOutcomeName = new Map<string, WizardSvcRef[]>();
  const byGlobalCode = new Map<string, WizardSvcRef[]>();
  const byGlobalName = new Map<string, WizardSvcRef[]>();

  for (const w of refs) {
    if (w.codeNorm) {
      pushWizardRef(byOutcomeCode, `${w.outcomeKey}${WIZ_OUTCOME_CODE_SEP}${w.codeNorm}`, w);
      pushWizardRef(byGlobalCode, w.codeNorm, w);
    }
    if (w.nameNorm) {
      pushWizardRef(byOutcomeName, `${w.outcomeKey}${WIZ_OUTCOME_CODE_SEP}${w.nameNorm}`, w);
      pushWizardRef(byGlobalName, w.nameNorm, w);
    }
  }

  return { refs, byOutcomeCode, byOutcomeName, byGlobalCode, byGlobalName };
}

export function buildSdrImportPreview(
  extraction: ClientExtractionResponse | null | undefined,
  outcomes: Outcome[],
  options?: { overwrite?: boolean },
): SdrImportPreviewRow {
  if (!wizardHasAnchorServices(outcomes)) {
    return buildBootstrapSdrImportPreview(extraction);
  }

  const overwrite = options?.overwrite !== false;
  const warnings: string[] = [];
  const matched: SdrMatchedPreviewLine[] = [];
  const needsReview: SdrNeedsReviewPreviewLine[] = [];
  const skipped: SdrSkippedPreviewLine[] = [];
  const keptExisting: SdrMatchedPreviewLine[] = [];

  const wizIdx = buildWizardIndexes(outcomes);
  const { refs: wiz, byOutcomeCode, byOutcomeName, byGlobalCode, byGlobalName } = wizIdx;
  const flatEx = flattenExtractionOutcomeServices(extraction);
  const seenWizardTargets = new Set<string>();
  let weeklyTruncationWarned = false;

  for (const ex of flatEx) {
    const { row, parentOutcomeKey, parentOutcomeStmt } = ex;

    if (
      !weeklyTruncationWarned &&
      row.weeklyDistribution &&
      typeof row.weeklyDistribution === "object"
    ) {
      const wdRaw = row.weeklyDistribution as Record<string, unknown>;
      const rowsRaw = Array.isArray(wdRaw.rows) ? wdRaw.rows : [];
      if (rowsRaw.length > WEEKLY_DIST_DISPLAY_CAP) {
        warnings.push(
          `Weekly distribution exceeds ${WEEKLY_DIST_DISPLAY_CAP} rows; only the first ${WEEKLY_DIST_DISPLAY_CAP} will be stored.`,
        );
        weeklyTruncationWarned = true;
      }
    }

    const codeNorm = normalizeServiceCodeToken(row.code);
    const nameNorm = normalizeNameToken(row.name);
    const extProv = row.provider?.trim();
    const resolvedFrequency = resolveExtractedSdrFrequency(row);
    const sdrDraft = extractionSdrToWizardDraft(
      {
        ...(row.sdrDetails ?? {}),
        ...(resolvedFrequency ? { frequency: resolvedFrequency } : {}),
      },
      {
        providerLine: extProv,
        claimsSourceLine: row.claimsSource?.trim(),
      },
    );
    const provDatePatch: Partial<Service> = {};
    const sStart = parseIsoOrUsDate(row.sdrStartDate);
    const sEnd = parseIsoOrUsDate(row.sdrEndDate);
    if (sStart) provDatePatch.sdrStartDate = sStart;
    if (sEnd) provDatePatch.sdrEndDate = sEnd;

    const rowHasStructured =
      !!(row.procedureName ?? "").trim() ||
      !!(row.totalHours ?? "").trim() ||
      !!(row.claimsSource ?? "").trim() ||
      !!(row.totalUnits ?? "").trim() ||
      !!(row.totalCost ?? "").trim() ||
      !!(row.unitType ?? "").trim() ||
      (!!row.priorAuthorization && typeof row.priorAuthorization === "object") ||
      (!!row.weeklyDistribution && typeof row.weeklyDistribution === "object");

    const hasAnyPayload =
      !!sdrDraft ||
      Object.keys(provDatePatch).length > 0 ||
      !!(row.frequency ?? "").trim() ||
      rowHasStructured ||
      false;

    if (!codeNorm && !nameNorm && !hasAnyPayload) continue;

    const sameOutcomeCodeMatches =
      parentOutcomeKey && codeNorm
        ? (byOutcomeCode.get(`${parentOutcomeKey}${WIZ_OUTCOME_CODE_SEP}${codeNorm}`) ?? [])
        : [];
    const sameOutcomeNameMatches =
      parentOutcomeKey && nameNorm
        ? (byOutcomeName.get(`${parentOutcomeKey}${WIZ_OUTCOME_CODE_SEP}${nameNorm}`) ?? [])
        : [];

    const globalCodeMatches = codeNorm ? (byGlobalCode.get(codeNorm) ?? []) : [];
    const globalNameMatches = nameNorm ? (byGlobalName.get(nameNorm) ?? []) : [];

    let chosen: WizardSvcRef | undefined;
    let reason: SdrMatchedPreviewLine["matchReason"] | undefined;
    let outcomeMismatchWarn = false;

    const aiOi = typeof row.matchedOutcomeId === "string" ? row.matchedOutcomeId.trim() : "";
    const aiSi = typeof row.matchedServiceId === "string" ? row.matchedServiceId.trim() : "";
    if (aiOi && aiSi) {
      const aiRef = wiz.find((w) => w.outcomeId === aiOi && w.serviceId === aiSi);
      if (aiRef) {
        const hasExtCode = !!codeNorm;
        const hasWizCode = !!aiRef.codeNorm;
        const hasExtName = !!nameNorm;
        const hasWizName = !!aiRef.nameNorm;
        const codeConflict = hasExtCode && hasWizCode && codeNorm !== aiRef.codeNorm;
        const nameConflict = hasExtName && hasWizName && nameNorm !== aiRef.nameNorm;
        const nameAgreement = hasExtName && hasWizName && nameNorm === aiRef.nameNorm;
        const codeAgreement = hasExtCode && hasWizCode && codeNorm === aiRef.codeNorm;

        if (codeConflict && !(hasExtName && nameAgreement)) {
          needsReview.push({
            extractOutcomeSnippet: parentOutcomeStmt || "(no outcome text)",
            extractCode: row.code ?? "",
            extractName: row.name ?? "",
            extractProvider: extProv,
            reason:
              "AI-selected service disagrees with the extracted service code. Choose the correct row manually.",
          });
          continue;
        }
        if (nameConflict && !(hasExtCode && codeAgreement)) {
          needsReview.push({
            extractOutcomeSnippet: parentOutcomeStmt || "(no outcome text)",
            extractCode: row.code ?? "",
            extractName: row.name ?? "",
            extractProvider: extProv,
            reason:
              "AI-selected service disagrees with the extracted service name. Choose the correct row manually.",
          });
          continue;
        }
        chosen = aiRef;
        reason = "ai_matched_service";
        if (
          parentOutcomeKey &&
          chosen.outcomeKey !== parentOutcomeKey &&
          normalizeOutcomeKey((row.sdrDetails?.source?.outcomeStatement ?? "").trim()) !==
            chosen.outcomeKey
        ) {
          warnings.push(
            `AI-matched service (${chosen.service.code ?? chosen.serviceId}) may not match this SDR grouping; review before saving.`,
          );
        }
      }
    }

    if (!chosen) {
      if (codeNorm && sameOutcomeCodeMatches.length === 1) {
        chosen = sameOutcomeCodeMatches[0];
        reason = "code_same_outcome";
      } else if (codeNorm && sameOutcomeCodeMatches.length > 1) {
        needsReview.push({
          extractOutcomeSnippet: parentOutcomeStmt || "(no outcome text)",
          extractCode: row.code ?? "",
          extractName: row.name ?? "",
          extractProvider: extProv,
          reason: `More than one service uses code ${codeNorm} within the same ISP outcome.`,
        });
        warnings.push(`More than one service uses code ${row.code ?? codeNorm}. Choose the right service manually.`);
        continue;
      } else if (codeNorm && globalCodeMatches.length === 1) {
        chosen = globalCodeMatches[0];
        reason = "code_unique_global";
        if (
          chosen &&
          parentOutcomeKey &&
          chosen.outcomeKey !== parentOutcomeKey &&
          normalizeOutcomeKey((row.sdrDetails?.source?.outcomeStatement ?? "").trim()) !== chosen.outcomeKey
        ) {
          outcomeMismatchWarn = true;
        }
      } else if (codeNorm && globalCodeMatches.length > 1) {
        needsReview.push({
          extractOutcomeSnippet: parentOutcomeStmt || "(no outcome text)",
          extractCode: row.code ?? "",
          extractName: row.name ?? "",
          extractProvider: extProv,
          reason: `Multiple existing services match code ${codeNorm}.`,
        });
        warnings.push(`More than one service uses code ${codeNorm}. Choose the right service manually.`);
        continue;
      } else if (nameNorm && sameOutcomeNameMatches.length === 1) {
        chosen = sameOutcomeNameMatches[0];
        reason = "name_same_outcome";
      } else if (nameNorm && globalNameMatches.length === 1) {
        chosen = globalNameMatches[0];
        reason = "name_unique_global";
        if (chosen && parentOutcomeKey && chosen.outcomeKey !== parentOutcomeKey) {
          outcomeMismatchWarn = true;
        }
      }

      if (!chosen && (extProv || !!(row.frequency ?? "").trim()) && globalCodeMatches.length > 1) {
        const pLow = extProv?.toLowerCase() ?? "";
        const narrowed = globalCodeMatches.filter(
          (w) =>
            (!pLow || (w.service.provider ?? "").trim().toLowerCase().includes(pLow)) ||
            (!!(row.frequency ?? "").trim() &&
              (w.service.frequency ?? "").trim().toLowerCase() === (row.frequency ?? "").trim().toLowerCase()),
        );
        if (narrowed.length === 1) {
          chosen = narrowed[0];
          reason = "code_unique_global";
        }
      }
    }

    if (!chosen) {
      if (codeNorm || nameNorm || hasAnyPayload) {
        skipped.push({
          extractOutcomeSnippet: parentOutcomeStmt || "(no outcome)",
          extractCode: row.code ?? "",
          extractName: row.name ?? "",
          reason: "No matching service row in Stage 2 (code/name).",
        });
      }
      continue;
    }

    if (outcomeMismatchWarn && reason === "code_unique_global") {
      warnings.push(
        `Matched by service code, but the outcome text was different. Review matching service (${row.code ?? nameNorm}).`,
      );
    }

    const enrichPatch = buildSdrEnrichmentPatch(row, chosen.service, overwrite);

    const patchDraft: Partial<Service> = { ...provDatePatch };
    Object.assign(patchDraft, enrichPatch);
    if (sdrDraft) {
      const scalarPatch = mergeSdrDetailsScalarFields(
        chosen.service.sdrDetails,
        { ...sdrDraft, importedAt: undefined },
        overwrite,
      );
      patchDraft.sdrDetails = overwrite
        ? { ...sdrDraft, importedAt: undefined }
        : {
            ...(chosen.service.sdrDetails ?? {}),
            ...sdrDraft,
            ...(scalarPatch ?? {}),
            importedAt: undefined,
          };
    }

    const line: SdrMatchedPreviewLine = {
      extractOutcomeSnippet: parentOutcomeStmt || "(none)",
      extractCode: row.code ?? "",
      extractName: row.name ?? "",
      wizardOutcomeIndex: chosen.outcomeIdx,
      wizardOutcomeId: outcomes[chosen.outcomeIdx]?.id ?? "",
      wizardServiceId: chosen.serviceId,
      wizardOutcomeLabel: outcomes[chosen.outcomeIdx]?.statement?.trim() ?? `Outcome ${chosen.outcomeIdx + 1}`,
      wizardServiceCode: chosen.service.code ?? "",
      wizardServiceName: chosen.service.name ?? "",
      matchReason: reason ?? "code_unique_global",
      patchDraft,
    };

    const tgtKey = `${chosen.outcomeIdx}\u001f${chosen.serviceId}`;
    if (seenWizardTargets.has(tgtKey)) {
      needsReview.push({
        extractOutcomeSnippet: parentOutcomeStmt || "(no outcome text)",
        extractCode: row.code ?? "",
        extractName: row.name ?? "",
        extractProvider: extProv,
        reason: "Multiple SDR periods for this service — merge manually.",
      });
      continue;
    }
    seenWizardTargets.add(tgtKey);

    if (!overwrite && substantiveWizardSdr(chosen.service)) {
      keptExisting.push(line);
    } else {
      matched.push(line);
    }
  }

  if (skipped.length + needsReview.length > 0) {
    warnings.push(
      `${skipped.length + needsReview.length} SDR row(s) could not be matched and were skipped.`,
    );
  }

  return { matched, needsReview, skipped, keptExisting, warnings };
}

function collectSdrDateBounds(
  extraction: ClientExtractionResponse | null | undefined,
  matchedLines: SdrMatchedPreviewLine[],
): { starts: Date[]; ends: Date[] } {
  const starts: Date[] = [];
  const ends: Date[] = [];
  const rawRows = flattenExtractionOutcomeServices(extraction);
  if (rawRows.length > 0) {
    for (const { row } of rawRows) {
      const pa = sanitizePriorAuth(row.priorAuthorization);
      const s = parseIsoOrUsDate(pa?.startDate) ?? parseIsoOrUsDate(row.sdrStartDate);
      const e = parseIsoOrUsDate(pa?.endDate) ?? parseIsoOrUsDate(row.sdrEndDate);
      const sYmd = toCivilDate(s);
      const eYmd = toCivilDate(e);
      if (s) starts.push(s);
      if (e && (!sYmd || (eYmd && eYmd >= sYmd))) {
        ends.push(e);
      }
    }
    return { starts, ends };
  }
  for (const line of matchedLines) {
    const s = line.patchDraft.startAuthDate ?? line.patchDraft.sdrStartDate;
    const e = line.patchDraft.endAuthDate ?? line.patchDraft.sdrEndDate;
    const sYmd = toCivilDate(s);
    const eYmd = toCivilDate(e);
    if (s) starts.push(s);
    if (e && (!sYmd || (eYmd && eYmd >= sYmd))) {
      ends.push(e);
    }
  }
  return { starts, ends };
}

/**
 * Applies matched SDR previews to cloned outcomes.
 * When overwrite is false and the target service already has substantive SDR breakdown,
 * `sdrDetails` / frequency / claimsSource / unitType from the document are skipped; authorization
 * scalars (units, cost, PA, weekly rows, procedure, SDR hours) still merge when present on the patch.
 */
export function applySdrImportToWizard(
  formData: AddClientFormData,
  preview: Pick<SdrImportPreviewRow, "matched"> &
    Partial<Pick<SdrImportPreviewRow, "warnings" | "keptExisting">>,
  options: {
    overwrite: boolean;
    file?: File | null;
    extraction?: ClientExtractionResponse | null;
  },
): { formData: AddClientFormData; appliedCount: number; keptExistingCount: number; localWarnings: string[] } {
  if (options.extraction?.clientIdentityCheck?.status === "mismatch") {
    return {
      formData,
      appliedCount: 0,
      keptExistingCount: 0,
      localWarnings: ["This SDR is for a different client."],
    };
  }

  const localWarnings = [...(preview.warnings ?? [])];
  let appliedCount = 0;
  const keptExistingCount = preview.keptExisting?.length ?? 0;

  let stage3Docs = formData.stage3.docs;
  if (options.file) {
    stage3Docs = attachSdrFileToWizardDocs(stage3Docs, options.file);
  }
  const sdrDateBounds = collectSdrDateBounds(options.extraction, [
    ...preview.matched,
    ...(preview.keptExisting ?? []),
  ]);
  stage3Docs = applyDerivedDocDatesToSlot(
    stage3Docs,
    "sdr",
    sdrDateBounds.starts,
    sdrDateBounds.ends,
    options.overwrite,
  );

  if (!wizardHasAnchorServices(formData.stage2.outcomes)) {
    const importedIso = new Date().toISOString();
    const bootstrapped = buildOutcomesFromSdrExtraction(options.extraction).map((o) => ({
      ...o,
      services: o.services.map((s) => {
        if (!s.sdrDetails) return s;
        const td = trimWizardSdrDetailsForApi({ ...s.sdrDetails, importedAt: importedIso });
        return td ? { ...s, sdrDetails: td } : s;
      }),
    }));
    appliedCount = bootstrapped.reduce((n, o) => n + (o.services?.length ?? 0), 0);
    const nextForm = applySdrDiagnosisToForm(
      {
        ...formData,
        stage2: { ...formData.stage2, outcomes: bootstrapped },
        stage3: { ...formData.stage3, docs: stage3Docs },
      },
      options.extraction,
      options.overwrite,
    );
    return { formData: nextForm, appliedCount, keptExistingCount, localWarnings };
  }

  const outcomes = formData.stage2.outcomes.map((o) => ({
    ...o,
    services: o.services.map((s) => ({ ...s })),
  }));

  const findService = (outcomeIdx: number, serviceId: string): Service | undefined =>
    outcomes[outcomeIdx]?.services.find((s) => s.id === serviceId);

  function stripSkippedSdrBlobFromPatch(patch: Partial<Service>, skipBlob: boolean) {
    if (!skipBlob) return;
    delete patch.sdrDetails;
    delete patch.claimsSource;
  }

  function assignPatchToService(
    svc: Service,
    patchSrc: Partial<Service>,
    options: { skipBlob: boolean; overwrite: boolean },
  ): boolean {
    const patch = { ...patchSrc };
    let changed = false;

    if (patch.sdrDetails) {
      const scalarPatch = mergeSdrDetailsScalarFields(
        svc.sdrDetails,
        patch.sdrDetails,
        options.overwrite,
      );
      if (applySdrDetailsScalarPatch(svc, scalarPatch)) changed = true;
    }

    stripSkippedSdrBlobFromPatch(patch, options.skipBlob);
    delete patch.frequency;

    const keysLeft = Object.keys(patch).filter((k) => patch[k as keyof Service] !== undefined);
    if (!keysLeft.length) return changed;

    const importedIso = new Date().toISOString();
    const nextPartial: Partial<Service> = { ...patch };
    if (patch.sdrDetails) {
      const td = trimWizardSdrDetailsForApi({
        ...patch.sdrDetails,
        importedAt: importedIso,
      });
      if (td) nextPartial.sdrDetails = td;
      else delete nextPartial.sdrDetails;
    }

    Object.assign(svc, nextPartial);
    return true;
  }

  for (const m of preview.matched) {
    const svc = findService(m.wizardOutcomeIndex, m.wizardServiceId);
    if (!svc) continue;

    const skipBlob = !options.overwrite && substantiveWizardSdr(svc);
    if (
      assignPatchToService(svc, m.patchDraft, {
        skipBlob,
        overwrite: options.overwrite,
      })
    ) {
      appliedCount += 1;
    }
  }

  for (const m of preview.keptExisting ?? []) {
    const svc = findService(m.wizardOutcomeIndex, m.wizardServiceId);
    if (!svc) continue;
    if (
      assignPatchToService(svc, m.patchDraft, {
        skipBlob: true,
        overwrite: options.overwrite,
      })
    ) {
      appliedCount += 1;
    }
  }

  const nextForm = applySdrDiagnosisToForm(
    {
      ...formData,
      stage2: { ...formData.stage2, outcomes },
      stage3: { ...formData.stage3, docs: stage3Docs },
    },
    options.extraction,
    options.overwrite,
  );

  return { formData: nextForm, appliedCount, keptExistingCount, localWarnings };
}
