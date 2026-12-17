/**
 * Community inclusion / day program tracker API (communityInclusions function).
 *
 * An outing groups ordinary per-client shifts. Agency users get client names;
 * staff (DSPs) only ever get a short `clientRef` (the same six-character id the rest of the staff app shows).
 */
import axiosClient from "../axios";
import { createShift, ShiftStatus, ShiftType, SubmissionStatus, type Shift } from "./shifts";
import { clockMinutes } from "@/lib/shift-time";
import { listEmployees, type Employee } from "./employees";
import { assignmentDecisionError, type AssignmentAcknowledgment, type AssignmentDecision } from "./assignment-decision";
import { createGoalDocument, getDocumentsByClient, DocumentType, SubmissionStatus as GoalStatus, type GoalDocument } from "./goals-and-documents";

const BASE = "/communityInclusions";

export type CiProgram = "ci" | "day" | "prevoc" | "se" | "respite" | "cbs" | "is";
export type CiAttendance = "scheduled" | "attended" | "absent" | "late" | "left_early";
export type CiDayCell = "none" | "not_marked" | "did_not_attend" | "missing" | "draft" | "submitted" | "approved";
export type CiWeekState = "on_track" | "due_soon" | "overdue" | "complete";
export type CiProgress = "not_observed" | "emerging" | "progressing" | "met";
export type CiAlignment = "aligned" | "partly" | "not_aligned";
export type CiLocationCategory = "library" | "park" | "store" | "community_center" | "place_of_worship" | "volunteer_site" | "other";

export interface CiProgramDef {
  label: string;
  serviceCodes: string[];
  notesType: string;
  /** Individualized goals document type; null where notes link an ISP outcome or nothing. */
  goalsType: string | null;
  /** Logs due weekly against approved goals (CI, day program, prevoc). */
  weeklyLog: boolean;
  /** Can be scheduled as a group outing: respite only with the agency's setting. */
  groupOuting: boolean | "setting";
}

/** Mirrors PROGRAMS in the backend's ci-core.js. Labels are title case for pickers. */
export const CI_PROGRAMS: Record<CiProgram, CiProgramDef> = {
  ci: { label: "Community Inclusion", serviceCodes: ["H2015-CI"], notesType: "community-inclusion", goalsType: "community_inclusion_individualized_goals", weeklyLog: true, groupOuting: true },
  day: { label: "Day Program", serviceCodes: ["H2015", "H2015-CENTER"], notesType: "day-habilitation", goalsType: "day_habilitation_individualized_goals", weeklyLog: true, groupOuting: true },
  prevoc: { label: "Prevocational Training", serviceCodes: ["H2025"], notesType: "prevocational-training", goalsType: "prevocational_training_individualized_goals", weeklyLog: true, groupOuting: true },
  se: { label: "Supported Employment", serviceCodes: ["H2023", "H2023-GROUP"], notesType: "supported-employment-pre", goalsType: null, weeklyLog: false, groupOuting: true },
  respite: { label: "Respite", serviceCodes: ["S5150", "S5151", "T1005"], notesType: "respite-log", goalsType: null, weeklyLog: false, groupOuting: "setting" },
  cbs: { label: "Community Based Supports", serviceCodes: ["H2014-CBS"], notesType: "community-based", goalsType: null, weeklyLog: false, groupOuting: false },
  is: { label: "Individual Supports", serviceCodes: ["T2015", "T2020", "T2021", "T2015-SHARED"], notesType: "individual-supports", goalsType: null, weeklyLog: false, groupOuting: false },
};
export const CI_PROGRAM_KEYS = Object.keys(CI_PROGRAMS) as CiProgram[];
/** Note types with a weekly goals log (the weekly grid and weekly due dates). */
export const CI_NOTE_TYPES = Object.values(CI_PROGRAMS).filter((p) => p.weeklyLog).map((p) => p.notesType);
/** Goals document types that need office approval before log rows can link to them. */
export const CI_GOAL_TYPES: ReadonlySet<string> = new Set(Object.values(CI_PROGRAMS).flatMap((p) => (p.goalsType ? [p.goalsType] : [])));
type OutingShiftLike = { ciSessionId?: string | null; notesType?: string | null; clientIds?: string[]; ciProgram?: string };
/**
 * The program of an outing shift without a request: null for a plain shift, undefined when
 * only the outing session can tell (a per-staff staff shift the server sent without ciProgram).
 * Legacy shifts (no clientIds) keep their old routing: day habilitation, else CI.
 */
export function knownOutingProgram(shift: OutingShiftLike): CiProgram | null | undefined {
  if (!shift.ciSessionId) return null;
  if (!shift.clientIds?.length) return shift.notesType === "day-habilitation" ? "day" : "ci";
  const byNote = CI_PROGRAM_KEYS.find((key) => CI_PROGRAMS[key].notesType === shift.notesType);
  if (byNote) return byNote;
  return shift.ciProgram && shift.ciProgram in CI_PROGRAMS ? (shift.ciProgram as CiProgram) : undefined;
}
/** The program of an outing shift; reads the outing only when knownOutingProgram cannot tell. */
export async function outingShiftProgram(shift: OutingShiftLike, signal?: AbortSignal): Promise<CiProgram | null> {
  const known = knownOutingProgram(shift);
  return known !== undefined ? known : (await ciApi.getSession(shift.ciSessionId!, signal)).program;
}
/** Programs that can be a group outing (respite needs Allow group respite). */
export const groupPrograms = (settings?: Pick<CiSettings, "allowGroupRespite"> | null): CiProgram[] =>
  CI_PROGRAM_KEYS.filter((p) => CI_PROGRAMS[p].groupOuting === true || (CI_PROGRAMS[p].groupOuting === "setting" && !!settings?.allowGroupRespite));
/** Label in group outing pickers: supported employment outings are group SE only. */
export const groupOutingLabel = (program: CiProgram) => (program === "se" ? "Supported Employment Group (H2023-GROUP)" : CI_PROGRAMS[program].label);

/** Quick picks for Did not attend; Other needs a written reason. */
export type CiAbsenceReason = "illness" | "hospital" | "family" | "refused" | "transport" | "other";
export const ABSENCE_REASONS: { value: CiAbsenceReason; label: string }[] = [
  { value: "illness", label: "Illness" },
  { value: "hospital", label: "Hospital" },
  { value: "family", label: "Family" },
  { value: "refused", label: "Refused" },
  { value: "transport", label: "Transport" },
  { value: "other", label: "Other" },
];
export const absenceReasonLabel = (entry: { absenceReason?: string | null; absenceReasonCode?: string | null }) => {
  const pick = ABSENCE_REASONS.find((r) => r.value === entry.absenceReasonCode)?.label;
  if (!pick) return entry.absenceReason || "No reason given";
  return entry.absenceReason && entry.absenceReason !== pick ? `${pick}: ${entry.absenceReason}` : pick;
};

export const CI_LOCATION_CATEGORIES: { value: CiLocationCategory; label: string }[] = [
  { value: "library", label: "Library" },
  { value: "park", label: "Park" },
  { value: "store", label: "Store" },
  { value: "community_center", label: "Community center" },
  { value: "place_of_worship", label: "Place of worship" },
  { value: "volunteer_site", label: "Volunteer site" },
  { value: "other", label: "Other" },
];
export const CI_PROGRESS: { value: CiProgress; label: string }[] = [
  { value: "not_observed", label: "Not observed" },
  { value: "emerging", label: "Emerging" },
  { value: "progressing", label: "Progressing" },
  { value: "met", label: "Met" },
];
export const CI_ALIGNMENT: { value: CiAlignment; label: string }[] = [
  { value: "aligned", label: "Aligned" },
  { value: "partly", label: "Partly" },
  { value: "not_aligned", label: "Not aligned" },
];

export interface CiAddress {
  address?: string;
  countyState?: string;
  zipCode?: string;
  latlon?: { lat: number; lon: number } | null;
}

export interface CiLocation {
  id: string;
  name: string;
  category: CiLocationCategory;
  address?: CiAddress | null;
  notes?: string;
  active?: boolean;
}

/** How a client's shift is signed in, and the times the shift itself recorded. */
export interface CiShiftState {
  /** "attendance": EVV-exempt, the DSP signs the client in; "clock": EVV clock in. */
  signInMethod: "attendance" | "clock";
  clockedInAt: string | null;
  clockedOutAt: string | null;
  clockMethod: string | null;
  shiftStatus: string | null;
}

export interface CiRosterEntry {
  clientId: string;
  clientRef: string;
  clientName?: string;
  shiftId: string | null;
  attendance: CiAttendance;
  absenceReason: string | null;
  absenceReasonCode?: CiAbsenceReason | null;
  /** The client's own SDR code this outing bills them under. */
  serviceCode?: string | null;
  shift?: CiShiftState | null;
  signIn: string | null;
  signOut: string | null;
  markedAt: string | null;
  noteState: string | null;
  /** The shift that owns this client's note (the billing line once a per-staff outing is completed). */
  noteShiftId?: string | null;
  /** The submitted or approved note to open in place; null until one is submitted. */
  noteSubmissionId?: string | null;
  goalsApproved: boolean | null;
}

/** How a roster entry's noteState reads as a pill. */
export const CI_NOTE_LABEL: Record<string, { label: string; tone: "green" | "amber" | "neutral" }> = {
  approved: { label: "Approved", tone: "green" },
  submitted: { label: "Submitted", tone: "green" },
  draft: { label: "Draft", tone: "amber" },
  needs_correction: { label: "Needs correction", tone: "amber" },
  missing: { label: "Not started", tone: "neutral" },
  not_due: { label: "Not started", tone: "neutral" },
  not_applicable: { label: "Not needed", tone: "neutral" },
};

export interface CiSession {
  id: string;
  /** "perStaff": one shift per staff member, clients signed in on the roster. Missing = legacy per-client shifts. */
  shiftModel?: "perStaff" | null;
  program: CiProgram;
  date: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  serviceCode: string;
  location: { id?: string; name: string; category?: string; address?: CiAddress | null } | null;
  leadEmployeeId: string;
  employeeIds: string[];
  /** Staff sign-in/out by employee id; missing means not signed in. */
  staffAttendance?: Record<string, CiStaffMark>;
  /** Clock-in/out of each staff member's own outing shift, by employee id. */
  staffShiftClock?: Record<string, { clockedInAt: string | null; clockedOutAt: string | null }>;
  /** Names of the staff on the outing, by employee id. */
  staffNames?: Record<string, string>;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  /** Every client marked and everyone present signed out: the lead may complete it. */
  readyToComplete?: boolean;
  completedAt?: string | null;
  completedBy?: string | null;
  /** Each support staff member's own outing shift, by employee id. */
  staffShiftIds?: Record<string, string>;
  notes: string;
  cancelReason: string | null;
  roster: CiRosterEntry[];
  /** People on the outing who are not clients (family, peers): headcount and ratio only. */
  guests?: CiGuest[];
  counts: { total: number; attended: number; absent: number; scheduled: number; guests?: number };
  shiftIds?: string[];
  /** Returned after saving attendance, e.g. more people present than the staff ratio allows. */
  warnings?: CiWarning[];
}

/** A staff member's sign-in and sign-out on an outing (agency clock, HH:mm). */
export interface CiStaffMark {
  signIn: string | null;
  signOut: string | null;
  markedBy?: string | null;
  markedAt?: string | null;
}

export type CiStaffMarkInput = { employeeId: string; signIn: string | null; signOut: string | null };

export interface CiGuest {
  id: string;
  name: string;
  present: boolean;
  signIn: string | null;
  signOut: string | null;
}

export const MAX_GUESTS = 20;
export const newGuestId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export interface CiWarning {
  code: "RATIO_EXCEEDED" | "NO_APPROVED_GOALS" | "NO_SERVICE_ROW";
  clientId?: string;
  allowed?: number;
  clientCount?: number;
}

export interface CiStaffAnchor {
  clientId: string;
  serviceCode?: string | null;
  serviceAuthorizationId?: string | null;
}

export interface CiShiftTemplate {
  date: string;
  startTime: string;
  endTime: string;
  serviceCode: string;
  /** Null on per-staff outings: staff shifts carry no note. */
  notesType: string | null;
  goalsType: string | null;
  location: string | null;
  /** Per-staff outings: the anchor client the lead shift carries. */
  clientId?: string | null;
}

export interface CiFlag {
  code: string;
  date?: string;
  goalId?: string;
  count?: number;
}

export interface CiWeekRow {
  id: string;
  clientId: string;
  clientRef: string;
  clientName?: string;
  program: CiProgram;
  weekStart: string;
  weekEnd: string;
  dueAt: string | null;
  days: Record<string, CiDayCell>;
  state: CiWeekState;
  daysAttended: number;
  logsRequired: number;
  logsSubmitted: number;
  logsApproved: number;
  missingDates: string[];
  incompleteDates: string[];
  goalCoverage: Record<string, number>;
  flags: CiFlag[];
  responsibleEmployeeIds: string[];
  shiftIds: string[];
  locations: string[];
  goalsApproved: boolean;
}

export interface CiWeek {
  weekStart: string;
  weekEnd: string;
  dueAt: string | null;
  rows: CiWeekRow[];
}

export interface CiDashboard extends CiWeek {
  summary: {
    sessions: number;
    clients: number;
    states: Record<CiWeekState, number>;
    logs: { required: number; submitted: number; approved: number; missing: number; draft: number };
    attendance: { attended: number; absent: number; notMarked: number };
    goalCoverage: number | null;
    byLocation: Record<string, { sessions: number; clients: number }>;
    byStaff: Record<string, { outstanding: number; clients: number }>;
  };
}

export interface CiGoal {
  id: string;
  number: string;
  description: string;
  targetMeasure?: string | null;
  targetDate?: string | null;
}

export interface CiClientGoals {
  clientId: string;
  clientRef: string;
  clientName?: string;
  approved: { documentId: string; version: number; goals: CiGoal[] } | null;
  ispOutcomes: { id: string; statement: string }[];
}

export interface CiSettings {
  weekEndsOn: number;
  dueTime: string;
  reminderLeadHours: number;
  adminGraceHours: number;
  requireLibraryLocation: boolean;
  requireGoalPerRow: boolean;
  staffRatio: number | null;
  allowGroupRespite: boolean;
}

export interface CiRosterSuggestion {
  clientId: string;
  clientName: string;
  clientRef: string;
  /** The client's own SDR row for the program: the shift bills under this code. */
  serviceCode: string;
  serviceName?: string | null;
  /** DSPs the client's authorization allows, one list per restricted day; empty or absent means any. */
  assignedDspLists?: string[][];
  /** Each requested day's service row (the one the outing shifts link to); nulls when none covers the day. */
  dayServices?: { date: string; serviceCode: string | null; serviceAuthorizationId: string | null }[];
  /** null for programs without a goals document. */
  goalsApproved: boolean | null;
  regularAtLocation?: boolean;
}

export interface CreateCiSessionInput {
  program: CiProgram;
  date: string;
  startTime: string;
  endTime: string;
  serviceCode?: string;
  locationId?: string | null;
  location?: { name: string; category?: CiLocationCategory; address?: CiAddress | null } | null;
  leadEmployeeId: string;
  employeeIds?: string[];
  clientIds: string[];
  notes?: string;
}

export interface CiAttendanceMark {
  clientId: string;
  attendance: CiAttendance;
  absenceReason?: string | null;
  absenceReasonCode?: CiAbsenceReason | null;
  signIn?: string | null;
  signOut?: string | null;
}

/** A one-to-one program shift (not on an outing) on the program's attendance sheet. */
export interface CiProgramShift extends Partial<CiShiftState> {
  shiftId: string;
  clientId: string;
  clientRef: string;
  clientName?: string;
  employeeId: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  serviceCode: string | null;
  status: string | null;
  /** Planned from the DSP's manual timesheet; `approved` once the agency approves it. */
  manual?: boolean;
  approved?: boolean;
  attendanceOutcome: "absent" | "attended" | null;
  absenceReason: string | null;
  absenceReasonCode: CiAbsenceReason | null;
  noteState: string | null;
}

interface Envelope<T> {
  success: boolean;
  data: T;
}

const unwrap = <T,>(response: { data: Envelope<T> }) => response.data.data;

export const ciApi = {
  listLocations: async (includeArchived = false) => unwrap<CiLocation[]>(await axiosClient.get(`${BASE}/locations`, { params: includeArchived ? { includeArchived: "true" } : undefined })),
  createLocation: async (input: Omit<CiLocation, "id" | "active">) => unwrap<CiLocation>(await axiosClient.post(`${BASE}/locations`, input)),
  updateLocation: async (id: string, patch: Partial<Omit<CiLocation, "id">>) => unwrap<CiLocation>(await axiosClient.patch(`${BASE}/locations/${encodeURIComponent(id)}`, patch)),

  getSettings: async () => unwrap<CiSettings>(await axiosClient.get(`${BASE}/settings`)),
  saveSettings: async (input: Partial<CiSettings>) => unwrap<CiSettings>(await axiosClient.put(`${BASE}/settings`, input)),

  listSessions: async (params: { from: string; to: string; program?: CiProgram; employeeId?: string; locationId?: string }, signal?: AbortSignal) =>
    unwrap<CiSession[]>(await axiosClient.get(`${BASE}/sessions`, { params, signal })),
  getSession: async (id: string, signal?: AbortSignal) => unwrap<CiSession>(await axiosClient.get(`${BASE}/sessions/${encodeURIComponent(id)}`, { signal })),
  createSession: async (input: CreateCiSessionInput) => {
    const response = await axiosClient.post<
      Envelope<CiSession> & {
        warnings: CiWarning[];
        shiftTemplate: CiShiftTemplate;
        clientServiceCodes?: Record<string, string>;
        staffAnchors?: Record<string, CiStaffAnchor>;
      }
    >(`${BASE}/sessions`, input);
    return {
      session: response.data.data,
      warnings: response.data.warnings || [],
      shiftTemplate: response.data.shiftTemplate,
      clientServiceCodes: response.data.clientServiceCodes || {},
      staffAnchors: response.data.staffAnchors || {},
    };
  },
  updateSession: async (id: string, patch: Partial<Omit<CreateCiSessionInput, "program" | "date" | "clientIds">> & { addClientIds?: string[]; removeClientIds?: string[] }) =>
    unwrap<CiSession>(await axiosClient.patch(`${BASE}/sessions/${encodeURIComponent(id)}`, patch)),
  /** `guests`, when given, replaces the outing's guest list. */
  saveAttendance: async (id: string, marks: CiAttendanceMark[], guests?: CiGuest[], staff?: CiStaffMarkInput[]) =>
    unwrap<CiSession>(await axiosClient.put(`${BASE}/sessions/${encodeURIComponent(id)}/attendance`, { marks, ...(guests ? { guests } : {}), ...(staff?.length ? { staff } : {}) })),
  completeSession: async (id: string) => unwrap<CiSession>(await axiosClient.post(`${BASE}/sessions/${encodeURIComponent(id)}/complete`)),
  cancelSession: async (id: string, reason: string) => unwrap<CiSession>(await axiosClient.post(`${BASE}/sessions/${encodeURIComponent(id)}/cancel`, { reason })),
  deleteSession: async (id: string) => unwrap<{ id: string; deleted: boolean }>(await axiosClient.delete(`${BASE}/sessions/${encodeURIComponent(id)}`)),

  programShifts: async (params: { program: CiProgram; from: string; to: string; employeeId?: string }, signal?: AbortSignal) =>
    unwrap<CiProgramShift[]>(await axiosClient.get(`${BASE}/attendance/shifts`, { params, signal })),
  /** Did not attend on a one-to-one shift, or "scheduled" to undo it. */
  markShiftAttendance: async (shiftId: string, mark: { attendance: "absent" | "scheduled"; absenceReasonCode?: CiAbsenceReason | null; absenceReason?: string | null }) =>
    unwrap<{ shiftId: string; attendanceOutcome: string | null; absenceReason: string | null; absenceReasonCode: CiAbsenceReason | null }>(await axiosClient.put(`${BASE}/attendance/shifts/${encodeURIComponent(shiftId)}`, mark)),

  rosterSuggestions: async (params: { date: string; dates?: string; program: CiProgram; locationId?: string }, signal?: AbortSignal) =>
    unwrap<CiRosterSuggestion[]>(await axiosClient.get(`${BASE}/roster-suggestions`, { params, signal })),
  clientGoals: async (clientId: string, program: CiProgram = "ci", signal?: AbortSignal) =>
    unwrap<CiClientGoals>(await axiosClient.get(`${BASE}/clients/${encodeURIComponent(clientId)}/goals`, { params: { program }, signal })),
  approveGoals: async (documentId: string) => unwrap<{ documentId: string; version: number }>(await axiosClient.post(`${BASE}/goals/${encodeURIComponent(documentId)}/approve`)),

  weeklyStatus: async (params: { weekStart?: string; program?: CiProgram; clientId?: string; employeeId?: string; state?: CiWeekState }, signal?: AbortSignal) =>
    unwrap<CiWeek>(await axiosClient.get(`${BASE}/weekly-status`, { params, signal })),
  dashboard: async (params: { weekStart?: string; program?: CiProgram }, signal?: AbortSignal) =>
    unwrap<CiDashboard>(await axiosClient.get(`${BASE}/dashboard`, { params, signal })),
  exportCsv: async (params: { from: string; to: string; program?: CiProgram }) => {
    const response = await axiosClient.get<Blob>(`${BASE}/export`, { params: { ...params, format: "csv" }, responseType: "blob" });
    return response.data;
  },
};

// ---------- Display helpers ----------

export const DAY_CELL_LABELS: Record<CiDayCell, string> = {
  none: "No service",
  not_marked: "Attendance not marked",
  did_not_attend: "Did not attend",
  missing: "Log missing",
  draft: "Log in draft",
  submitted: "Log submitted",
  approved: "Log approved",
};

export const WEEK_STATE_LABELS: Record<CiWeekState, string> = {
  on_track: "On track",
  due_soon: "Due soon",
  overdue: "Overdue",
  complete: "Complete",
};

export const FLAG_LABELS: Record<string, string> = {
  attended_without_log: "Attended without a log",
  note_needs_review: "Activity log needs review",
  row_without_location: "Log entry without a location",
  row_without_library_location: "Log entry without a saved place",
  row_without_goal: "Log entry without a goal",
  goal_not_approved: "Goal not on the approved list",
  no_approved_goals: "No approved goals",
  attendance_not_marked: "Attendance not marked",
  roster_without_shift: "On the outing without a shift",
};

export const ATTENDANCE_LABELS: Record<CiAttendance, string> = {
  scheduled: "Not marked",
  attended: "Attended",
  late: "Arrived late",
  left_early: "Left early",
  absent: "Did not attend",
};

/** Display name for a roster entry: the client's name for agency users, the short reference for staff. */
export const rosterLabel = (entry: { clientName?: string; clientRef: string }) => entry.clientName || entry.clientRef;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** "HH:mm" → "9:05 AM". */
/** "04:30" → "04:30:AM": the clock format every other shift is stored in. */
export function shiftClockText(value: string): string {
  const minutes = clockMinutes(value);
  if (minutes === null) return value;
  const hours = Math.floor(minutes / 60);
  return `${String(hours % 12 || 12).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:${hours >= 12 ? "PM" : "AM"}`;
}

export function formatClock(value?: string | null): string {
  if (!value) return "";
  // Shifts store "HH:mm" or "06:59:AM"; read both.
  const minutes = clockMinutes(value);
  if (minutes === null) return value;
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

export function formatCivilDate(date: string, options: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export function todayCivil(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function nowClock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string; error?: string } } })?.response?.data;
  return data?.message || data?.error || fallback;
}

/** One outing's shift fields, from the create response or rebuilt from the outing. */
export function shiftTemplateFor(session: CiSession): CiShiftTemplate {
  const program = CI_PROGRAMS[session.program] ?? CI_PROGRAMS.ci;
  return {
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    serviceCode: session.serviceCode,
    notesType: program.notesType,
    goalsType: program.goalsType,
    location: session.location?.name || null,
  };
}

export interface OutingShiftResult {
  clientId: string;
  ok: boolean;
  shift?: Shift;
  error?: string;
  /** The server's current assignment check when it refused the shift (e.g. requirements changed). */
  assignmentDecisions?: Record<string, AssignmentDecision>;
  /** Server ASSIGNMENT_* error code when POST /shifts refused the shift for an assignment-policy reason. */
  assignmentErrorCode?: string;
  /** True when POST /shifts refused for an assignment-policy reason without returning a decision payload. */
  assignmentUnavailable?: boolean;
}

export interface SupportShiftResult {
  employeeId: string;
  ok: boolean;
  shift?: Shift;
  error?: string;
  assignmentDecisions?: Record<string, AssignmentDecision>;
  assignmentErrorCode?: string;
  assignmentUnavailable?: boolean;
}

/**
 * The acknowledgments for one shift: those keyed to its own id and client. POST /shifts refuses
 * a key it didn't evaluate, so a key for another shift (or a stale anchor) is never sent.
 */
export function acknowledgmentsForShift(acks: AssignmentAcknowledgment[] | undefined, shiftId: string | undefined, clientId: string): AssignmentAcknowledgment[] {
  if (!shiftId || !acks?.length) return [];
  return acks.filter((ack) => {
    try {
      const key = JSON.parse(ack.contextKey) as unknown[];
      return key[1] === clientId && key[5] === shiftId;
    } catch {
      return false;
    }
  });
}

async function createOutingShift(body: Parameters<typeof createShift>[0], acks: AssignmentAcknowledgment[] | undefined) {
  try {
    const response = await createShift({ ...body, assignmentAcknowledgments: acknowledgmentsForShift(acks, body.id, body.clientId || "") }, { agencyId: body.agencyId });
    return { ok: true, shift: response?.shift } as const;
  } catch (error) {
    const conflict = assignmentDecisionError(error);
    const decisions = conflict?.assignmentDecisions && Object.keys(conflict.assignmentDecisions).length ? conflict.assignmentDecisions : undefined;
    return {
      ok: false,
      error: apiErrorMessage(error, "The shift could not be created."),
      ...(decisions ? { assignmentDecisions: decisions } : {}),
      ...(conflict ? { assignmentErrorCode: conflict.code, ...(decisions ? {} : { assignmentUnavailable: true }) } : {}),
    } as const;
  }
}

/**
 * Create one ordinary shift per client for an outing, through POST /shifts with
 * `ciSessionId`, so every assignment, payroll and conflict check still applies.
 * Runs one at a time so a failure names its client and the others still go through.
 */
export async function createOutingShifts(args: {
  agencyId: string;
  sessionId: string;
  employeeId: string;
  template: CiShiftTemplate;
  clientIds: string[];
  /** Each client's own SDR code; the template's code is the fallback. */
  serviceCodes?: Record<string, string | null | undefined>;
  /** Pre-chosen shift ids by client, so previewed assignment checks match the saved shifts. */
  shiftIds?: Record<string, string>;
  assignmentAcknowledgments?: AssignmentAcknowledgment[];
}): Promise<OutingShiftResult[]> {
  const results: OutingShiftResult[] = [];
  for (const clientId of args.clientIds) {
    const id = args.shiftIds?.[clientId];
    results.push({ clientId, ...(await createOutingShift({
      ...(id ? { id } : {}),
      agencyId: args.agencyId,
      employeeId: args.employeeId,
      clientId,
      ciSessionId: args.sessionId,
      date: args.template.date,
      startTime: shiftClockText(args.template.startTime),
      endTime: shiftClockText(args.template.endTime),
      location: args.template.location || "Community",
      serviceCode: args.serviceCodes?.[clientId] || args.template.serviceCode,
      notesType: args.template.notesType ?? undefined,
      ...(args.template.goalsType ? { goalsType: args.template.goalsType } : {}),
      status: ShiftStatus.PENDING,
      type: ShiftType.AUTOMATIC,
      submissionStatus: SubmissionStatus.DRAFT,
    }, args.assignmentAcknowledgments)) });
  }
  return results;
}

/**
 * One shift per support staff member, so the outing is on their own dashboard and their
 * sign-in and sign-out reach payroll. Tied to the outing's anchor client; never billed.
 * Per-staff outings also create the lead's single shift here with `ciRole: "lead"`;
 * the server fills `clientIds` from the roster.
 */
export async function createSupportShifts(args: {
  agencyId: string;
  sessionId: string;
  employeeIds: string[];
  template: CiShiftTemplate;
  clientId: string;
  serviceCode?: string | null;
  /** Per-staff outings: each staff member's own assigned anchor client/service row. */
  staffAnchors?: Record<string, CiStaffAnchor>;
  ciRole?: "support" | "lead";
  /** Pre-chosen shift ids by staff member, so previewed assignment checks match the saved shifts. */
  shiftIds?: Record<string, string>;
  assignmentAcknowledgments?: AssignmentAcknowledgment[];
}): Promise<SupportShiftResult[]> {
  const results = [];
  for (const employeeId of args.employeeIds) {
    const anchor = args.staffAnchors?.[employeeId];
    const id = args.shiftIds?.[employeeId];
    results.push({ employeeId, ...(await createOutingShift({
      ...(id ? { id } : {}),
      agencyId: args.agencyId,
      employeeId,
      clientId: anchor?.clientId || args.clientId,
      ciSessionId: args.sessionId,
      ciRole: args.ciRole || "support",
      date: args.template.date,
      startTime: shiftClockText(args.template.startTime),
      endTime: shiftClockText(args.template.endTime),
      location: args.template.location || "Community",
      serviceCode: anchor?.serviceCode || args.serviceCode || args.template.serviceCode,
      ...(anchor?.serviceAuthorizationId ? { serviceAuthorizationId: anchor.serviceAuthorizationId } : {}),
      status: ShiftStatus.PENDING,
      type: ShiftType.AUTOMATIC,
      submissionStatus: SubmissionStatus.DRAFT,
    }, args.assignmentAcknowledgments)) });
  }
  return results;
}

/** Every DSP in the agency, paged 100 at a time (the API's limit), for staff pickers. */
export async function listProgramStaff(agencyId: string | undefined, signal?: AbortSignal): Promise<Employee[]> {
  const staff: Employee[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page += 1) {
    const res = await listEmployees({ agencyId, role: "dsp", limit: 100, cursor, signal });
    staff.push(...res.employees);
    cursor = res.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return staff;
}

/** A client's goals document of this type (approved first, then submitted, then a draft), or null. */
export async function findProgramGoalsDocument(clientId: string, goalsType: string): Promise<GoalDocument | null> {
  const { documents = [] } = await getDocumentsByClient(clientId, goalsType as DocumentType);
  const rank = (d: GoalDocument) => (d.approval?.status === "approved" ? 0 : d.status === GoalStatus.SUBMITTED ? 1 : 2);
  return [...documents].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/**
 * Community inclusion, day program and prevoc goals live in one Individualized Goals document per
 * client (not one per shift). Starts a draft on Goals & documents for each client that has
 * none yet, so the agency sees what still needs writing. Returns how many drafts it started.
 */
export async function ensureProgramGoalsDocuments(
  agencyId: string,
  program: CiProgram,
  clients: { id: string; name: string }[],
): Promise<number> {
  if (!CI_PROGRAMS[program].goalsType) return 0;
  const goalsType = CI_PROGRAMS[program].goalsType as DocumentType;
  const results = await Promise.allSettled(clients.map(async (client) => {
    if (await findProgramGoalsDocument(client.id, goalsType)) return false;
    await createGoalDocument({ agencyId, clientId: client.id, documentType: goalsType, status: GoalStatus.DRAFT, metadata: { name: client.name } as never });
    return true;
  }));
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}

/** Whether the client's authorization lets this staff member work every day asked about. */
export function authorizationAllows(
  suggestion: Pick<CiRosterSuggestion, "assignedDspLists"> | undefined,
  staff: { id?: string; uid?: string; userId?: string },
): boolean {
  const ids = [staff.id, staff.uid, staff.userId].filter(Boolean);
  return (suggestion?.assignedDspLists ?? []).every((list) => list.some((id) => ids.includes(id)));
}

/**
 * Whether at least one selected client authorizes this staff member for this specific
 * service on every day asked about.
 */
export function authorizationAllowsAnyClient(
  suggestions: Pick<CiRosterSuggestion, "assignedDspLists">[],
  staff: { id?: string; uid?: string; userId?: string },
): boolean {
  if (!suggestions.length) return false;
  const ids = [staff.id, staff.uid, staff.userId].filter(Boolean);
  if (!ids.length) return false;
  const days = Math.max(...suggestions.map((s) => s.assignedDspLists?.length ?? 0), 0);
  if (days === 0) return false;
  for (let day = 0; day < days; day += 1) {
    const allowedToday = suggestions.some((s) => {
      const list = s.assignedDspLists?.[day];
      return Array.isArray(list) && list.some((id) => ids.includes(id));
    });
    if (!allowedToday) return false;
  }
  return true;
}
