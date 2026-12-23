import { Routes } from "@/routes/constants";

export interface InsightLinkContext {
  employeeId?: string | null;
  clientId?: string | null;
  pathname?: string | null;
}

export type InsightTextSegment =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string };

interface RoutePattern {
  /** Regex matching the page reference. If it uses a named group `link`, only that slice becomes the anchor. */
  regex: RegExp;
  resolveHref: (ctx: ResolvedContext) => string | null;
  /** Optional replacement anchor label when deep-linking collapses redundant navigation steps. */
  displayText?: string | ((ctx: ResolvedContext) => string | undefined);
}

interface ResolvedContext {
  employeeId: string | null;
  clientId: string | null;
  isSuperAdmin: boolean;
}

const ARROW = "(?:\\s*(?:→|->|>)\\s*)";
const NAV_PREFIX = "(?:(?:go\\s+to|open|in|under|from|visit|check|see|on|or)\\s+(?:the\\s+)?)";
const PAGE_SUFFIX = "(?=\\s+(?:page|tab|section|screen|panel|module|view|dashboard)\\b|\\s*(?:→|->|>))";
const DSP_MGMT = "(?:(?:Staff\\s*\\/\\s*(?:DSP|Caregivers?)|(?:DSP|Caregivers?)\\s*\\/\\s*Staff|DSP|Caregivers?)\\s+Management)";
const SELECT_STAFF = "(?:(?:select|open|choose|find|pick)\\s+(?:this|the)\\s+(?:staff\\s+member|DSP|caregiver|employee))";
const CLIENT_MGMT = "(?:Client\\s+(?:Management|Directory)|Clients)";
const SELECT_CLIENT = "(?:(?:select|open|choose|find|pick)\\s+(?:this|the)\\s+client)";

function cleanId(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function getContext(context?: InsightLinkContext): ResolvedContext {
  const pathname =
    context?.pathname ??
    (typeof window !== "undefined" ? window.location.pathname : "");
  return {
    employeeId: cleanId(context?.employeeId),
    clientId: cleanId(context?.clientId),
    isSuperAdmin: pathname.startsWith("/super-admin"),
  };
}

function dspHref(
  ctx: ResolvedContext,
  tab?: "Activity" | "Shifts" | "Profile" | "Training" | "Onboarding Gates",
): string {
  if (ctx.isSuperAdmin) {
    return ctx.employeeId
      ? `/super-admin/${encodeURIComponent(ctx.employeeId)}`
      : Routes.superAdmin.staffDirectory;
  }
  if (!ctx.employeeId) return Routes.agency.dspManagement;
  const base = `/agency/dsp-management/${encodeURIComponent(ctx.employeeId)}`;
  return tab ? `${base}?tab=${encodeURIComponent(tab)}` : base;
}

function trainingsHref(ctx: ResolvedContext): string | null {
  if (ctx.isSuperAdmin) return null;
  if (ctx.employeeId) {
    return `${Routes.agency.trainings}?employeeId=${encodeURIComponent(ctx.employeeId)}`;
  }
  return Routes.agency.trainings;
}

function staffHref(ctx: ResolvedContext): string {
  return ctx.isSuperAdmin
    ? Routes.superAdmin.staffDirectory
    : Routes.agency.staffManagement;
}

function clientHref(ctx: ResolvedContext, tab?: "activity" | "profile" | "services" | "documents"): string {
  if (ctx.isSuperAdmin) {
    return ctx.clientId
      ? `/super-admin/clients/${encodeURIComponent(ctx.clientId)}`
      : Routes.superAdmin.clientDirectory;
  }
  if (!ctx.clientId) return Routes.agency.clients;
  const base = `/agency/clients/${encodeURIComponent(ctx.clientId)}`;
  return tab ? `${base}?tab=${encodeURIComponent(tab)}` : base;
}

function settingsHref(ctx: ResolvedContext, tab?: string): string {
  if (ctx.isSuperAdmin) return Routes.superAdmin.systemSettings;
  return tab
    ? `${Routes.agency.agencySettings}?tab=${encodeURIComponent(tab)}`
    : Routes.agency.agencySettings;
}

function complianceAlertsHref(
  ctx: ResolvedContext,
  section?: string,
  source?: string,
): string {
  if (ctx.isSuperAdmin) return Routes.superAdmin.complianceMonitor;
  if (!section && !source) return Routes.agency.complianceAlerts;
  const params = new URLSearchParams();
  if (section) params.set("section", section);
  if (source) params.set("source", source);
  return `${Routes.agency.complianceAlerts}?${params.toString()}`;
}

/**
 * Ordered from most specific (multi-part paths like "Settings → Assignment checks")
 * to broader page names. All resolved targets are static/validated CareOnBoard routes.
 */
const ROUTE_PATTERNS: RoutePattern[] = [
  // Settings sub-pages
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}Assignment\\s+checks\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "assignmentChecks"),
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}Agency\\s+Information\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "agencyInfo"),
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}Notifications\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "notification"),
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}User\\s+Levels\\b)`, "gi"),
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.userAccessControl : Routes.agency.staffManagement,
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}(?:Agency\\s+)?Payroll\\s+setup\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "payrollSetup"),
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}Integrations\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "evv"),
  },
  {
    regex: new RegExp(`(?<link>\\bSettings${ARROW}Account\\b)`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx, "account"),
  },

  // Compliance Alerts sub-pages
  {
    regex: new RegExp(`(?<link>\\bCompliance\\s+Alerts${ARROW}Service\\s+authorizations\\b)`, "gi"),
    resolveHref: (ctx) => complianceAlertsHref(ctx, "clients", "service_authorizations"),
  },
  {
    regex: new RegExp(
      `(?<link>\\bCompliance\\s+Alerts${ARROW}Shift\\s+notes(?:\\s*/\\s*Patterns)?\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => complianceAlertsHref(ctx, "shifts", "shift_notes"),
  },
  {
    regex: new RegExp(`(?<link>\\bCompliance\\s+Alerts${ARROW}Patterns\\b)`, "gi"),
    resolveHref: (ctx) => complianceAlertsHref(ctx, "patterns", "documentation_patterns"),
  },
  {
    regex: /\b(?<link>Compliance\s+Alerts)\b/gi,
    resolveHref: (ctx) => complianceAlertsHref(ctx),
  },

  // DSP / Caregiver / Staff Management & specific DSP profile tabs
  // When employeeId is known, collapse "DSP Management → select this staff member → <Tab>"
  // into a single direct link so users aren't told to re-select the staff member.
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}(?:Profile\\s+tab${ARROW})?(?:NJ\\s+DDD\\s+)?Onboarding\\s+Gates(?:\\s+(?:tab|card))?\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Onboarding Gates") : null),
    displayText: "this staff member's Onboarding Gates tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}Documents\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => dspHref(ctx, "Activity"),
    displayText: (ctx) =>
      !ctx.isSuperAdmin && ctx.employeeId
        ? "this staff member's Activity tab"
        : undefined,
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}Activity\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Activity") : null),
    displayText: "this staff member's Activity tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}Profile\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Profile") : null),
    displayText: "this staff member's Profile tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}Training\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Training") : null),
    displayText: "this staff member's Training tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}${SELECT_STAFF})?${ARROW}Shifts\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Shifts") : null),
    displayText: "this staff member's Shifts tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${DSP_MGMT}(?:${ARROW}|,\\s*)${SELECT_STAFF}\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx) : null),
    displayText: "this staff member's profile",
  },
  {
    regex: new RegExp(
      `(?<link>\\bProfile\\s+tab${ARROW}(?:NJ\\s+DDD\\s+)?Onboarding\\s+Gates(?:\\s+(?:tab|card))?\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Onboarding Gates") : null),
    displayText: "Onboarding Gates tab",
  },
  {
    regex: /\b(?<link>(?:NJ\s+DDD\s+)?Onboarding\s+Gates(?:\s+tab)?)\b/gi,
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.employeeId ? dspHref(ctx, "Onboarding Gates") : null),
  },
  {
    regex: new RegExp(`\\b(?<link>${DSP_MGMT})\\b`, "gi"),
    resolveHref: (ctx) => dspHref(ctx),
  },
  {
    regex: /\b(?<link>Staff\s+Management)\b/gi,
    resolveHref: (ctx) => staffHref(ctx),
  },

  // Clients & specific client detail tabs
  // When clientId is known, collapse "Clients → select this client → <Tab>" into a direct link.
  {
    regex: new RegExp(
      `(?<link>\\b${CLIENT_MGMT}(?:${ARROW}${SELECT_CLIENT})?${ARROW}Documents\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx, "documents") : null),
    displayText: "this client's Documents tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${CLIENT_MGMT}(?:${ARROW}${SELECT_CLIENT})?${ARROW}Services\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx, "services") : null),
    displayText: "this client's Services tab",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${CLIENT_MGMT}(?:${ARROW}${SELECT_CLIENT})?${ARROW}Services)(?=\\s+or\\s+Documents\\s+tab\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx, "services") : null),
    displayText: "this client's Services",
  },
  {
    regex: new RegExp(
      `(?<link>\\b${CLIENT_MGMT}(?:${ARROW}|,\\s*)${SELECT_CLIENT}\\b)`,
      "gi",
    ),
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx) : null),
    displayText: "this client's profile",
  },
  {
    regex: /\b(?<link>Documents\s+tab)\b/gi,
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx, "documents") : null),
  },
  {
    regex: /\b(?<link>Services\s+tab)\b/gi,
    resolveHref: (ctx) => (!ctx.isSuperAdmin && ctx.clientId ? clientHref(ctx, "services") : null),
  },
  {
    regex: /\b(?<link>Client\s+(?:Management|Directory))\b/gi,
    resolveHref: (ctx) => clientHref(ctx),
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})\\b(?<link>Clients)\\b`, "gi"),
    resolveHref: (ctx) => clientHref(ctx),
  },
  {
    regex: new RegExp(`\\b(?<link>Clients)\\b${PAGE_SUFFIX}`, "g"),
    resolveHref: (ctx) => clientHref(ctx),
  },

  // Shifts & Scheduling
  {
    regex: /\b(?<link>Shift\s+Approvals)\b/gi,
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.shifts.approvals : Routes.agency.approvals,
  },
  {
    regex: /\b(?<link>Shift\s+Maintenance)\b/gi,
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.shifts.maintenance : Routes.agency.shiftMaintenance,
  },
  {
    regex: /\b(?<link>Shift\s+Management)\b/gi,
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.shifts.index : Routes.agency.scheduling,
  },

  // Trainings (capitalized proper noun in navigation context, skipping employee-portal references)
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Trainings)\\b(?!\\s+on\\s+their\\b)`, "gi"),
    resolveHref: (ctx) => trainingsHref(ctx),
  },
  {
    regex: new RegExp(`\\b(?<link>Trainings)\\b${PAGE_SUFFIX}`, "g"),
    resolveHref: (ctx) => trainingsHref(ctx),
  },

  // Other named CareOnBoard screens
  {
    regex: /\b(?<link>Goals\s+(?:&|and)\s+Documents)\b/gi,
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.goalsAndDocuments.index),
  },
  {
    regex: /\b(?<link>Applicant\s+Directory)\b/gi,
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.applicantDirectory),
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Applicants)\\b`, "gi"),
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.applicantDirectory),
  },
  {
    regex: /\b(?<link>Agency\s+Care)\b/gi,
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agencyCare.home),
  },
  {
    regex: /\b(?<link>Payroll\s+Management)\b/gi,
    resolveHref: (ctx) =>
      ctx.isSuperAdmin
        ? Routes.superAdmin.billing.payrollManagement
        : Routes.agency.billing.payrollManagement,
  },
  {
    regex: /\b(?<link>Staff\s+Timesheets?)\b/gi,
    resolveHref: (ctx) =>
      ctx.isSuperAdmin
        ? Routes.superAdmin.billing.staffTimesheets
        : Routes.agency.staffTimesheet,
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Timesheets?)\\b`, "gi"),
    resolveHref: (ctx) =>
      ctx.isSuperAdmin
        ? Routes.superAdmin.billing.staffTimesheets
        : Routes.agency.staffTimesheet,
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Billing)\\b`, "gi"),
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.billing.index : Routes.agency.billing.index,
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Notes)\\b`, "gi"),
    resolveHref: (ctx) =>
      ctx.isSuperAdmin ? Routes.superAdmin.notes : Routes.agency.notes,
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Mileage)\\b`, "gi"),
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.mileage),
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Incidents)\\b`, "gi"),
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.incident),
  },
  {
    regex: /\b(?<link>Task\s+Management)\b/gi,
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.tasks),
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Announcements)\\b`, "gi"),
    resolveHref: (ctx) => (ctx.isSuperAdmin ? null : Routes.agency.announcements),
  },
  {
    regex: /\b(?<link>Agency\s+Settings)\b/gi,
    resolveHref: (ctx) => settingsHref(ctx),
  },
  {
    regex: new RegExp(`(?:${NAV_PREFIX})(?<link>Settings)\\b`, "gi"),
    resolveHref: (ctx) => settingsHref(ctx),
  },
];

interface MatchSpan {
  start: number;
  end: number;
  text: string;
  href: string;
  priority: number;
}

/**
 * Splits insight/recommendation text into plain text and verified internal CareOnBoard links.
 * Never links arbitrary URLs; only recognized CareOnBoard screens are linked.
 */
export function parseInsightPageLinks(
  text: string,
  context?: InsightLinkContext,
): InsightTextSegment[] {
  if (!text) return [];
  const ctx = getContext(context);
  const candidates: MatchSpan[] = [];

  ROUTE_PATTERNS.forEach((pattern, priority) => {
    const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const linkText = match.groups?.link ?? match[0];
      if (!linkText) continue;

      // Require capitalized first letter for single-word generic screen nouns
      // (Clients, Trainings, Notes, Billing, Settings, Applicants, Timesheet, Mileage, Incidents, Announcements)
      // so ordinary lowercase prose like "open clients" or "in trainings" isn't over-linked.
      if (!linkText.includes(" ") && !linkText.includes("/") && !linkText.includes("→") && !linkText.includes("->") && !linkText.includes(">")) {
        const firstChar = linkText[0];
        if (firstChar !== firstChar.toUpperCase()) continue;
      }

      const href = pattern.resolveHref(ctx);
      if (!href) continue;

      const offsetInMatch = match[0].lastIndexOf(linkText);
      const start = match.index + Math.max(0, offsetInMatch);
      const end = start + linkText.length;

      const customDisplayText =
        typeof pattern.displayText === "function"
          ? pattern.displayText(ctx)
          : pattern.displayText;

      candidates.push({
        start,
        end,
        text: customDisplayText ?? text.slice(start, end),
        href,
        priority,
      });

      if (match[0].length === 0) regex.lastIndex += 1;
    }
  });

  if (candidates.length === 0) {
    return [{ type: "text", text }];
  }

  // Prefer earlier matches, then longer spans, then higher pattern priority.
  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const lenDiff = (b.end - b.start) - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.priority - b.priority;
  });

  const accepted: MatchSpan[] = [];
  let cursor = 0;
  for (const span of candidates) {
    if (span.start < cursor) continue;
    accepted.push(span);
    cursor = span.end;
  }

  const segments: InsightTextSegment[] = [];
  let pos = 0;
  for (const span of accepted) {
    if (span.start > pos) {
      segments.push({ type: "text", text: text.slice(pos, span.start) });
    }
    segments.push({ type: "link", text: span.text, href: span.href });
    pos = span.end;
  }
  if (pos < text.length) {
    segments.push({ type: "text", text: text.slice(pos) });
  }

  return segments;
}
