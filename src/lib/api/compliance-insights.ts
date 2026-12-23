import axiosClient from "@/lib/axios";

export type ComplianceIssueContext =
  | "action_error"
  | "client_staff_assignment"
  | "shift_assignment"
  | "assignment_review"
  | "compliance_alert"
  | "client_document"
  | "staff_document"
  | "staff_training"
  | "service_authorization"
  | "shift_note"
  | "compliance_pattern";

export type ComplianceIssueSeverity =
  | "mandatory"
  | "warning"
  | "high"
  | "medium"
  | "low"
  | "info"
  | "error";

export type ComplianceIssueProgram = "ddd" | "hha" | "sc";

export interface ComplianceIssueInsightRequest {
  message: string;
  ruleId?: string | null;
  code?: string | null;
  severity?: ComplianceIssueSeverity | null;
  context?: ComplianceIssueContext | null;
  program?: ComplianceIssueProgram | null;
  label?: string | null;
}

export interface ComplianceIssueInsight {
  insight: string;
  recommendation: string;
  source?: "ai" | "fallback";
  cached?: boolean;
}

interface CacheEntry {
  value: ComplianceIssueInsight;
  expiresAt: number | null;
}

interface InFlightEntry {
  promise: Promise<ComplianceIssueInsight>;
  controller: AbortController;
  activeCallers: number;
  settled: boolean;
}

const MAX_CLIENT_CACHE_ENTRIES = 200;
const FALLBACK_CACHE_TTL_MS = 30_000;
const clientCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, InFlightEntry>();

const PRESERVED_QUOTED_PHRASE =
  /^(?:form\s*485|cms-?485|isp|pcpt|sdr|aenf|cpr|evv|nj\s+ddd|ddd|hha|sc|dsp|onboarding\s+gates|assignment\s+checks|agency\s+information|service\s+authorizations?|medication\s+training|verify\s+medication\s+training|activate\s+client|recheck\s+requirements|retry\s+checks|apply\s+to\s+service\s+on\s+or\s+after|request\s+new\s+document|send\s+alert|approve\s+certificate|request\s+changes|set\s+expiry|add\s+document|update\s+document|mark\s+reviewed|records\s+behind\s+this|save\s+assignment\s+checks|record\s+renewal|documents?(?:\s+tab)?|services?(?:\s+tab)?|activity(?:\s+tab)?|profile(?:\s+tab)?|trainings?(?:\s+tab)?|shifts?(?:\s+tab)?|cleared|pending|active|inactive|approved|rejected|required|optional|danielle'?s\s+law|stephen\s+komninos'?\s+law|pane|fingerprinting|drug\s+screen|dcf\s+cari|dhs\s+central\s+registry|plan\s+of\s+care|physician\s+orders|clinical\s+assessment|staff\s+management|dsp\s+management|client\s+management|compliance\s+alerts|shift\s+notes|shift\s+approvals|shift\s+management|shift\s+maintenance|payroll\s+management|staff\s+timesheets?|agency\s+settings)$/i;

export function scrubActionErrorText(text: string): string {
  if (!text) return text;
  let out = text;
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted-email]");
  out = out.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[redacted-ssn]");
  out = out.replace(
    /\b(ssn|social\s+security(?:\s+number)?)\s*([:=#-]?)\s*\d{9}\b/gi,
    "$1$2 [redacted-ssn]",
  );
  out = out.replace(
    /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g,
    "[redacted-phone]",
  );
  out = out.replace(
    /\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b/g,
    "[redacted-date]",
  );
  out = out.replace(
    /\b(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](?:19|20)?\d{2}\b/g,
    "[redacted-date]",
  );
  out = out.replace(
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+(?:19|20)\d{2}\b/gi,
    "[redacted-date]",
  );
  out = out.replace(
    /\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s+(?:19|20)\d{2}\b/gi,
    "[redacted-date]",
  );
  out = out.replace(/\b(?:[A-Za-z]{1,4}\d{6,}|\d{6,})\b/g, "[redacted-id]");
  out = out.replace(/"([^"\r\n]{1,80})"/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed || PRESERVED_QUOTED_PHRASE.test(trimmed)) return match;
    return '"[redacted]"';
  });
  out = out.replace(/(?<![A-Za-z0-9])'([^'\r\n]{2,80})'(?![A-Za-z0-9])/g, (match, inner: string) => {
    const trimmed = inner.trim();
    if (!trimmed || PRESERVED_QUOTED_PHRASE.test(trimmed)) return match;
    return "'[redacted]'";
  });
  return out;
}

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The operation was aborted.", "AbortError");
  }
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

function normalizeProgram(value?: string | null): ComplianceIssueProgram | undefined {
  if (value === "ddd" || value === "hha" || value === "sc") return value;
  return undefined;
}

function buildPayload(req: ComplianceIssueInsightRequest) {
  const rawMessage = req.message.trim();
  const scrubbedMessage =
    req.context === "action_error" ? scrubActionErrorText(rawMessage) : rawMessage;
  const message = scrubbedMessage.slice(0, 600);
  const payload: Record<string, string> = { message };
  if (req.ruleId?.trim()) payload.ruleId = req.ruleId.trim().slice(0, 100);
  if (req.code?.trim()) payload.code = req.code.trim().slice(0, 100);
  if (req.severity) payload.severity = req.severity;
  if (req.context) payload.context = req.context;
  const program = normalizeProgram(req.program);
  if (program) payload.program = program;
  if (req.label?.trim()) {
    const rawLabel = req.label.trim();
    const scrubbedLabel =
      req.context === "action_error" ? scrubActionErrorText(rawLabel) : rawLabel;
    payload.label = scrubbedLabel.slice(0, 160);
  }
  return payload;
}

export function complianceIssueCacheKey(req: ComplianceIssueInsightRequest): string {
  const p = buildPayload(req);
  return JSON.stringify([
    p.context || "",
    p.program || "",
    p.ruleId || "",
    p.code || "",
    p.severity || "",
    p.label || "",
    p.message.toLowerCase().replace(/\s+/g, " "),
  ]);
}

function readClientCache(key: string): ComplianceIssueInsight | undefined {
  const entry = clientCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
    clientCache.delete(key);
    return undefined;
  }
  return entry.value;
}

export function getCachedComplianceIssueInsight(
  req: ComplianceIssueInsightRequest,
): ComplianceIssueInsight | undefined {
  return readClientCache(complianceIssueCacheKey(req));
}

export function clearComplianceIssueInsightCache(): void {
  clientCache.clear();
  for (const entry of inFlight.values()) {
    if (!entry.settled) {
      entry.controller.abort();
    }
  }
  inFlight.clear();
}

function setClientCache(key: string, value: ComplianceIssueInsight) {
  if (clientCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  const expiresAt =
    value.source === "fallback" ? Date.now() + FALLBACK_CACHE_TTL_MS : null;
  clientCache.set(key, { value, expiresAt });
}

function subscribeToInFlight(
  key: string,
  entry: InFlightEntry,
  signal?: AbortSignal,
): Promise<ComplianceIssueInsight> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  entry.activeCallers += 1;

  if (!signal) {
    return entry.promise;
  }

  return new Promise<ComplianceIssueInsight>((resolve, reject) => {
    let finished = false;

    const onAbort = () => {
      if (finished) return;
      finished = true;
      signal.removeEventListener("abort", onAbort);
      entry.activeCallers = Math.max(0, entry.activeCallers - 1);
      if (entry.activeCallers === 0 && !entry.settled) {
        entry.controller.abort();
        if (inFlight.get(key) === entry) {
          inFlight.delete(key);
        }
      }
      reject(createAbortError());
    };

    signal.addEventListener("abort", onAbort, { once: true });

    entry.promise.then(
      (value) => {
        if (finished) return;
        finished = true;
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        if (finished) return;
        finished = true;
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

export async function getComplianceIssueInsight(
  req: ComplianceIssueInsightRequest,
  signal?: AbortSignal,
): Promise<ComplianceIssueInsight> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const payload = buildPayload(req);
  if (!payload.message) {
    throw new Error("Issue message is required.");
  }

  const key = complianceIssueCacheKey(req);
  const cached = readClientCache(key);
  if (cached) {
    return { ...cached, cached: true };
  }

  let entry = inFlight.get(key);
  if (!entry) {
    const controller = new AbortController();
    const created: InFlightEntry = {
      promise: Promise.resolve() as unknown as Promise<ComplianceIssueInsight>,
      controller,
      activeCallers: 0,
      settled: false,
    };
    created.promise = axiosClient
      .post<{
        success: boolean;
        data?: ComplianceIssueInsight;
        error?: string;
      }>("/notifications/compliance/findings/insight", payload, {
        signal: controller.signal,
      })
      .then((response) => {
        const data = response.data?.data;
        if (
          !response.data?.success ||
          !data ||
          typeof data.insight !== "string" ||
          typeof data.recommendation !== "string"
        ) {
          throw new Error(response.data?.error || "Insight unavailable. Try again.");
        }
        const normalized: ComplianceIssueInsight = {
          insight: data.insight.trim(),
          recommendation: data.recommendation.trim(),
          source: data.source,
          cached: data.cached,
        };
        setClientCache(key, normalized);
        return normalized;
      })
      .finally(() => {
        created.settled = true;
        if (inFlight.get(key) === created) {
          inFlight.delete(key);
        }
      });

    inFlight.set(key, created);
    entry = created;
  }

  return subscribeToInFlight(key, entry, signal);
}
