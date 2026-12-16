import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AssignmentDecision, assignmentAcknowledgments, type AssignmentConsentDrafts } from "@/components/AssignmentDecision";
import { CHECKS_UNAVAILABLE, getAssignmentDecision, type AssignmentDecision as Decision, type DecisionSelection } from "@/lib/api/assignment-decision";
import { format, parseISO } from "date-fns";
import { Check, ChevronDown, Clock, Loader2, Search, X } from "lucide-react";
import TimePicker from "@/components/TimePicker";
import CustomDatePicker from "@/components/ui/datePicker";
import { DrawerNote, DrawerSection, DRAWER_ERROR, DRAWER_FIELD, DRAWER_HINT, DRAWER_LABEL, DRAWER_PRIMARY, DRAWER_SECONDARY } from "@/components/agency/ScheduleDrawerParts";
import { getNoteTitle } from "@/lib/notes/noteTypes";
import { APP_TIME_ZONE, shiftDateTime, zoneAbbreviation } from "@/lib/shift-time";
import { cn } from "@/lib/utils";
import { formatDuration, scheduledMinutes } from "@/pages/agency/scheduling/shift-board";
import { useToast } from "@/hooks/use-toast";
import type { Employee } from "@/lib/api/employees";
import { PlaceSearchInput } from "@/components/ci/PlaceSearchInput";
import type { Shift } from "@/lib/api/shifts";
import {
  ciApi,
  apiErrorMessage,
  createOutingShifts,
  createSupportShifts,
  ensureProgramGoalsDocuments,
  CI_LOCATION_CATEGORIES,
  CI_PROGRAMS,
  CI_PROGRAM_KEYS,
  groupOutingLabel,
  groupPrograms,
  listProgramStaff,
  authorizationAllowsAnyClient,
  formatCivilDate,
  todayCivil,
  type CiLocation,
  type CiAddress,
  type CiLocationCategory,
  type CiProgram,
  type CiRosterSuggestion,
  type CiSession,
  type CiSettings,
  type CiShiftTemplate,
  type CiStaffAnchor,
} from "@/lib/api/ci-tracker";

const MAX_ROSTER = 30;
/** Longest multi-day outing, in days (two weeks). */
const MAX_OUTING_DAYS = 14;
/** Maximum assignment-decision preview requests in flight at once. */
const MAX_CHECK_CONCURRENCY = 6;

/** Every civil date from start to end, inclusive (YYYY-MM-DD). */
export function outingDates(start: string, end: string, skipWeekends = false): string[] {
  if (!start) return [];
  if (!end || end <= start) return [start];
  const out: string[] = [];
  const day = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (day <= last && out.length <= MAX_OUTING_DAYS) {
    const weekday = day.getUTCDay();
    if (!skipWeekends || (weekday !== 0 && weekday !== 6)) out.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

const NEW_PLACE = "__new__";

/** Staff dropdown styled like "Assign DSP" on the One client tab. `multiple` keeps it open and ticks picks. */
function StaffDropdown({ label, placeholder, options, selected, onPick, multiple = false }: {
  label: string;
  placeholder: string;
  options: Employee[];
  selected: string[];
  onPick: (id: string) => void;
  multiple?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const names = options.filter((e) => selected.includes(e.id!)).map((e) => e.fullName || e.email).join(", ");
  return (
    <div
      className="relative"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}
      onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); } }}
    >
      <button type="button" aria-label={`${label}: ${names || placeholder}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cn(DRAWER_FIELD, "cursor-pointer")}>
        <span className={cn("flex-1 truncate", !names && "text-[#8a979d]")}>{names || placeholder}</span>
        <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-[200px] overflow-y-auto rounded-[10px] border border-[#dcdfe2] bg-white shadow-lg dark:border-white/15 dark:bg-[#1b232b]">
          {options.map((e) => (
            <button
              key={e.id}
              type="button"
              aria-pressed={selected.includes(e.id!)}
              // Keeps focus on the trigger, so the blur above doesn't close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { onPick(e.id!); if (!multiple) setOpen(false); }}
              className="flex w-full cursor-pointer items-center gap-2 px-4 py-3 text-left text-[14px] text-[#10141a] hover:bg-gray-50 dark:text-[#f4f6f7] dark:hover:bg-white/5"
            >
              <span className="flex-1">{e.fullName || e.email}</span>
              {selected.includes(e.id!) && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0b8a8c]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const DATE_FIELD = "h-11 min-h-11 rounded-[10px] border-[#dcdfe2]";

/** One staff shift POST /shifts will check: the staff member, the day and the anchor client createSession picks. */
type OutingCheck = { shiftId: string; employeeId: string; day: string; selection: DecisionSelection | null; unavailable?: boolean };

/** Already-saved session and shifts for one day, so a retry after a shift refusal doesn't recreate them. */
type SavedDayProgress = {
  session: CiSession;
  shiftTemplate: CiShiftTemplate;
  clientServiceCodes: Record<string, string>;
  staffAnchors: Record<string, CiStaffAnchor>;
  perStaff: boolean;
  createdEmployeeIds: Set<string>;
  createdClientIds: Set<string>;
};

/**
 * Mirrors createSession's staff anchor (ci-store assertStaffAssigned): the first roster client, in the
 * order sent, whose service row on that day names the staff member. The row's id and code are the
 * ones the saved shift links to, so the preview's context key and fingerprint match POST /shifts.
 */
export function outingStaffAnchor(roster: CiRosterSuggestion[], day: string, staff: { id?: string; uid?: string; userId?: string }) {
  const ids = [staff.id, staff.uid, staff.userId].filter(Boolean);
  for (const s of roster) {
    const i = s.dayServices?.findIndex((d) => d.date === day) ?? -1;
    const row = s.dayServices?.[i];
    if (row?.serviceCode && s.assignedDspLists?.[i]?.some((id) => ids.includes(id))) {
      return { clientId: s.clientId, serviceCode: row.serviceCode, serviceAuthorizationId: row.serviceAuthorizationId };
    }
  }
  return null;
}

/**
 * Group outing form inside "Add new Schedule": one outing per day (a single date, or
 * every day from the start to the optional end date), one shift per staff member per day.
 * Shifts stay pending until the clients are signed in. Every shift goes through the
 * normal shift checks; a client whose shift fails stays on the roster and is listed
 * so the agency can fix it.
 */
export function CiOutingForm({ agencyId, kindSwitch, onCancel, onCreated }: {
  agencyId: string;
  /** The One client | Group outing switch, shown at the top of the first section. */
  kindSwitch?: ReactNode;
  onCancel: () => void;
  /** `close` is false when some shifts failed, so the form stays open to list them. */
  onCreated: (shifts: Shift[], close: boolean) => void;
}) {
  const { toast } = useToast();
  const [program, setProgram] = useState<CiProgram>("ci");
  const [date, setDate] = useState(todayCivil());
  // Optional: an outing that runs every day up to this date (like a week on a manual timesheet).
  const [endDate, setEndDate] = useState("");
  const [skipWeekends, setSkipWeekends] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("14:00");
  const [places, setPlaces] = useState<CiLocation[]>([]);
  const [placeId, setPlaceId] = useState("");
  const [newPlace, setNewPlace] = useState<{ name: string; category: CiLocationCategory; address: CiAddress | null }>({ name: "", category: "library", address: null });
  const [staff, setStaff] = useState<Employee[]>([]);
  const [leadId, setLeadId] = useState("");
  const [otherStaff, setOtherStaff] = useState<Set<string>>(new Set());
  const [suggestions, setSuggestions] = useState<CiRosterSuggestion[] | null>(null);
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [clients, setClients] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<CiSettings | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState<{ name: string; error: string }[]>([]);
  const [failuresPerStaff, setFailuresPerStaff] = useState(true);
  const [partialSaveKey, setPartialSaveKey] = useState<string | null>(null);
  const savedProgressRef = useRef(new Map<string, SavedDayProgress>());
  const pendingCreatedPlaceIdRef = useRef<string | null>(null);
  // Shift ids chosen before saving (keyed by full assignment tuple): each assignment check is keyed to its shift.
  const shiftIds = useRef(new Map<string, string>());
  const shiftIdFor = (
    day: string,
    employeeId: string,
    anchor: { clientId: string; serviceCode: string; serviceAuthorizationId: string | null },
  ) => {
    const key = [agencyId, program, anchor.clientId, employeeId, anchor.serviceAuthorizationId || "", anchor.serviceCode, day, startTime, endTime].join("|");
    if (!shiftIds.current.has(key)) shiftIds.current.set(key, crypto.randomUUID());
    return shiftIds.current.get(key)!;
  };
  const [checkRun, setCheckRun] = useState(0);
  const [checked, setChecked] = useState<{ key: string; byShift: Record<string, { decision: Decision | null; error: string | null }> }>({ key: "", byShift: {} });
  // The server's newer decision when it refused a shift on save (e.g. requirements changed since the preview).
  const [decisionOverrides, setDecisionOverrides] = useState<Record<string, Decision>>({});
  const [consentDrafts, setConsentDrafts] = useState<AssignmentConsentDrafts>({});

  const clientsKey = [...clients].join(",");
  const otherStaffKey = [...otherStaff].sort().join(",");
  const placeInputKey = placeId === NEW_PLACE
    ? `${NEW_PLACE}:${newPlace.name}:${newPlace.category}:${newPlace.address?.address || ""}`
    : placeId;
  const outingKeyFor = (placeKey: string) =>
    JSON.stringify([agencyId, program, date, endDate, skipWeekends, startTime, endTime, clientsKey, leadId, otherStaffKey, placeKey]);
  const outingInputsKey = outingKeyFor(placeInputKey);
  const hasPartialSave = partialSaveKey !== null;
  const partialSaveEdited = hasPartialSave && outingInputsKey !== partialSaveKey;
  const prevOutingInputsRef = useRef({ key: outingInputsKey, placeId });
  useEffect(() => {
    const prev = prevOutingInputsRef.current;
    prevOutingInputsRef.current = { key: outingInputsKey, placeId };
    if (prev.key === outingInputsKey) return;
    if (prev.placeId === NEW_PLACE && pendingCreatedPlaceIdRef.current && placeId === pendingCreatedPlaceIdRef.current) {
      pendingCreatedPlaceIdRef.current = null;
      return;
    }
    pendingCreatedPlaceIdRef.current = null;
    if (savedProgressRef.current.size > 0) return;
    setFailures((f) => (f.length ? [] : f));
  }, [outingInputsKey, placeId]);

  useEffect(() => {
    const controller = new AbortController();
    ciApi.listLocations().then(setPlaces).catch(() => undefined);
    ciApi.getSettings().then(setSettings).catch(() => undefined);
    listProgramStaff(agencyId, controller.signal)
      .then((employees) => setStaff(employees.filter((e) => e.workAvailability !== false)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [agencyId]);

  const spanDays = endDate && endDate > date ? Math.round((Date.parse(`${endDate}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86400000) + 1 : 1;
  const rangeValid = !endDate || (endDate >= date && spanDays <= MAX_OUTING_DAYS);
  const days = rangeValid ? outingDates(date, endDate, skipWeekends) : [];
  const dayList = days.join(",");

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setSuggestions(null);
    ciApi.rosterSuggestions({ date, dates: dayList, program, locationId: placeId && placeId !== NEW_PLACE ? placeId : undefined }, controller.signal)
      .then((list) => {
        setSuggestions(list);
        // Drop picks that aren't authorized for the new date or program.
        setClients((prev) => new Set([...prev].filter((id) => list.some((s) => s.clientId === id))));
      })
      .catch(() => { if (!controller.signal.aborted) setSuggestions([]); });
    return () => controller.abort();
  }, [date, dayList, program, placeId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (suggestions || [])
      .filter((s) => !q || s.clientName.toLowerCase().includes(q) || s.clientRef.toLowerCase().includes(q))
      .sort((a, b) => Number(!!b.regularAtLocation) - Number(!!a.regularAtLocation) || a.clientName.localeCompare(b.clientName));
  }, [suggestions, query]);
  const nameOf = (id: string) => suggestions?.find((s) => s.clientId === id)?.clientName || (suggestions ? id : "Loading…");
  const withoutGoals = [...clients].filter((id) => suggestions?.find((s) => s.clientId === id)?.goalsApproved === false).length;
  const timesValid = !!startTime && !!endTime && endTime > startTime;
  const placeRequired = !!settings?.requireLibraryLocation;
  const placeValid = placeId === NEW_PLACE ? newPlace.name.trim().length > 0 : !placeRequired || !!placeId;
  // Only DSPs assigned to this specific service for at least one picked client are offered.
  const selectedSuggestions = useMemo(() => {
    if (!suggestions || !clients.size) return [];
    return [...clients]
      .map((id) => suggestions.find((s) => s.clientId === id))
      .filter((s): s is CiRosterSuggestion => !!s);
  }, [suggestions, clients]);
  const eligibleLeads = useMemo(
    () => staff.filter((e) => authorizationAllowsAnyClient(selectedSuggestions, e)),
    [staff, selectedSuggestions],
  );
  const lead = eligibleLeads.find((e) => e.id === leadId);
  const leadBlocked = !!leadId && !!suggestions && staff.length > 0 && !lead;
  useEffect(() => { if (leadBlocked) setLeadId(""); }, [leadBlocked]);
  const otherOptions = eligibleLeads.filter((e) => e.id !== leadId);
  // Derived, so a pick that stops qualifying is neither counted nor saved.
  const others = otherOptions.filter((e) => otherStaff.has(e.id!)).map((e) => e.id!);
  const staffCount = (leadId ? 1 : 0) + others.length;
  const ratio = settings?.staffRatio ?? null;
  const overRatio = ratio != null && staffCount > 0 && clients.size > ratio * staffCount;
  const staffUnavailable = !clients.size ? "Add clients first to choose staff."
    : !suggestions || !staff.length ? "Loading staff…"
    : !eligibleLeads.length ? "No staff member is assigned to this service for any of these clients. Assign staff in client management."
    : null;
  // Assignment checks for every staff shift the save creates: each staff member on each day.
  const checks: OutingCheck[] = !lead || !timesValid || !days.length
    ? []
    : days.flatMap((day) => [lead, ...otherOptions.filter((e) => others.includes(e.id!))].map((e) => {
      const anchor = outingStaffAnchor(selectedSuggestions, day, e);
      if (!anchor) {
        return { shiftId: `${day}|${e.id!}|missing`, employeeId: e.id!, day, selection: null, unavailable: true };
      }
      const shiftId = shiftIdFor(day, e.id!, anchor);
      return {
        shiftId,
        employeeId: e.id!,
        day,
        selection: {
          agencyId,
          clientId: anchor.clientId,
          input: {
            program: "ddd" as const,
            kind: "shift" as const,
            employeeId: e.id!,
            shiftId,
            date: day,
            startTime,
            endTime,
            serviceCode: anchor.serviceCode,
            ...(anchor.serviceAuthorizationId ? { serviceAuthorizationId: anchor.serviceAuthorizationId } : {}),
          },
        },
      };
    }));
  const fetchableChecks = checks.filter((c): c is OutingCheck & { selection: DecisionSelection } => c.selection !== null);
  const checksKey = fetchableChecks.length ? `${checkRun}:${JSON.stringify(fetchableChecks.map((c) => c.selection))}` : "";
  useEffect(() => {
    if (!fetchableChecks.length) {
      setChecked((prev) => (prev.key || Object.keys(prev.byShift).length ? { key: "", byShift: {} } : prev));
      return;
    }
    const controller = new AbortController();
    const rows: (readonly [string, { decision: Decision | null; error: string | null }])[] = new Array(fetchableChecks.length);
    let nextIndex = 0;
    const worker = async () => {
      while (!controller.signal.aborted) {
        const index = nextIndex++;
        if (index >= fetchableChecks.length) return;
        const c = fetchableChecks[index];
        rows[index] = await getAssignmentDecision(c.selection, controller.signal).then(
          (decision) => [c.shiftId, { decision, error: decision.state === "unavailable" ? CHECKS_UNAVAILABLE : null }] as const,
          () => [c.shiftId, { decision: null, error: CHECKS_UNAVAILABLE }] as const,
        );
      }
    };
    void Promise.all(Array.from({ length: Math.min(MAX_CHECK_CONCURRENCY, fetchableChecks.length) }, () => worker())).then(() => {
      if (!controller.signal.aborted) setChecked({ key: checksKey, byShift: Object.fromEntries(rows) });
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checksKey]);
  const checksLoading = fetchableChecks.length > 0 && checked.key !== checksKey;
  const checkFor = (c: OutingCheck) => {
    if (c.unavailable || !c.selection) return { decision: null, error: CHECKS_UNAVAILABLE };
    const override = decisionOverrides[c.shiftId];
    if (override) return { decision: override, error: override.state === "unavailable" ? CHECKS_UNAVAILABLE : null };
    return (!checksLoading && checked.byShift[c.shiftId]) || { decision: null, error: checksLoading ? null : CHECKS_UNAVAILABLE };
  };
  const decisions = Object.fromEntries(checks.flatMap((c) => { const d = checkFor(c).decision; return d ? [[d.contextKey, d]] : []; }));
  const acknowledgments = assignmentAcknowledgments(decisions, consentDrafts);
  const hasIssue = (c: OutingCheck) => {
    const { decision, error } = checkFor(c);
    return !decision || !!error || decision.state !== "ready" || decision.decision !== "CLEARED";
  };
  const needsAttention = (c: OutingCheck) => {
    const { decision, error } = checkFor(c);
    return !decision || !!error || decision.state !== "ready" || decision.decision === "BLOCKED"
      || (decision.decision === "WARNING" && !acknowledgments.some((a) => a.contextKey === decision.contextKey));
  };
  // Blocks saving until every check passes or its warnings are acknowledged, so no empty outing is saved first.
  const checksBlocked = checksLoading || checks.some(needsAttention);
  const allClear = !checks.some(hasIssue);
  const shownChecks = allClear ? checks.slice(0, 1) : checks.filter(hasIssue);
  const refreshChecks = () => { setDecisionOverrides({}); setCheckRun((n) => n + 1); };
  // Not while the client list reloads: the assignments aren't known yet.
  const canSave = !busy && !!suggestions && !!date && rangeValid && days.length > 0 && timesValid && placeValid && !!lead && clients.size > 0 && clients.size <= MAX_ROSTER && !checksBlocked;

  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  };

  async function save() {
    if (!canSave || partialSaveEdited) return;
    setBusy(true);
    setFailures([]);
    try {
      // A new place is saved to the agency's places first, so it can be picked again
      // and counts as a saved place when the agency requires one.
      let locationId = placeId === NEW_PLACE ? "" : placeId;
      if (placeId === NEW_PLACE) {
        const created = await ciApi.createLocation({ name: newPlace.name.trim(), category: newPlace.category, ...(newPlace.address ? { address: newPlace.address } : {}) });
        setPlaces((list) => [...list, created]);
        pendingCreatedPlaceIdRef.current = created.id;
        setPlaceId(created.id);
        locationId = created.id;
      }
      // One outing (session + a shift per staff member) for each day in the range. Each day's
      // shifts stay open until the clients are signed in; nothing is completed up front.
      const created: Shift[] = [];
      const failedRows: { name: string; error: string }[] = [];
      let daysSaved = 0;
      const savedDays: { perStaff: boolean }[] = [];
      let allAttemptedPerStaff = true;
      for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
        const day = days[dayIndex];
        try {
          let progress = savedProgressRef.current.get(day);
          const createdSessionNow = !progress;
          if (!progress) {
            const res = await ciApi.createSession({
              program,
              date: day,
              startTime,
              endTime,
              serviceCode: program === "se" ? "H2023-GROUP" : CI_PROGRAMS[program].serviceCodes[0],
              ...(locationId ? { locationId } : {}),
              leadEmployeeId: leadId,
              employeeIds: [leadId, ...others],
              clientIds: [...clients],
              notes: notes.trim() || undefined,
            });
            progress = {
              session: res.session,
              shiftTemplate: res.shiftTemplate,
              clientServiceCodes: res.clientServiceCodes,
              staffAnchors: res.staffAnchors,
              perStaff: res.session.shiftModel === "perStaff",
              createdEmployeeIds: new Set<string>(),
              createdClientIds: new Set<string>(),
            };
            savedProgressRef.current.set(day, progress);
          }
          if (!progress.perStaff) allAttemptedPerStaff = false;
          const { session, shiftTemplate, clientServiceCodes, staffAnchors } = progress;
          // Each client bills under their own SDR row (code and modifiers) for the service.
          const serviceCodes = Object.fromEntries([...clients].map((id) => [id, clientServiceCodes[id] || suggestions?.find((s) => s.clientId === id)?.serviceCode]));
          const label = days.length > 1 ? ` (${formatCivilDate(day)})` : "";
          const dayShiftIds = Object.fromEntries(checks.filter((c) => c.day === day).map((c) => [c.employeeId, c.shiftId]));
          let dayHadAssignmentRefusal = false;
          const recordAssignmentRefusals = (rows: { ok: boolean; employeeId: string; assignmentDecisions?: Record<string, Decision>; assignmentErrorCode?: string; assignmentUnavailable?: boolean }[]) => {
            // Show the server's current check (or unavailable state) in place of the preview.
            const overrides: [string, Decision][] = [];
            const resetContextKeys: string[] = [];
            for (const r of rows) {
              if (r.ok) continue;
              if (!r.assignmentDecisions && !r.assignmentErrorCode && !r.assignmentUnavailable) continue;
              dayHadAssignmentRefusal = true;
              const shiftId = dayShiftIds[r.employeeId];
              if (!shiftId) continue;
              const serverDecision = r.assignmentDecisions && Object.values(r.assignmentDecisions)[0];
              if (serverDecision) {
                overrides.push([shiftId, serverDecision]);
                resetContextKeys.push(serverDecision.contextKey);
              } else {
                overrides.push([shiftId, {
                  state: "unavailable",
                  policyRevision: null,
                  evaluatedAt: new Date().toISOString(),
                  contextKey: shiftId,
                  findings: [],
                  hasRestrictedFindings: false,
                  canAcknowledge: false,
                }]);
              }
            }
            if (overrides.length) setDecisionOverrides((prev) => ({ ...prev, ...Object.fromEntries(overrides) }));
            if (resetContextKeys.length) {
              setConsentDrafts((prev) => {
                let changed = false;
                const next = { ...prev };
                for (const key of resetContextKeys) {
                  if (next[key]?.consent) {
                    next[key] = { ...next[key], consent: false };
                    changed = true;
                  }
                }
                return changed ? next : prev;
              });
            }
          };
          const staffFailures = (rows: { ok: boolean; employeeId: string; error?: string; assignmentDecisions?: Record<string, Decision>; assignmentErrorCode?: string; assignmentUnavailable?: boolean }[]) => {
            recordAssignmentRefusals(rows);
            return rows.filter((r) => !r.ok).map((f) => {
              const member = staff.find((e) => e.id === f.employeeId);
              return { name: `${member?.fullName || member?.email || "Staff"}${label}`, error: f.error || "" };
            });
          };
          if (progress.perStaff) {
            // One shift per staff member covering the whole roster; each shift anchors on a client they're assigned to.
            const anchor = shiftTemplate.clientId || [...clients].find((id) => serviceCodes[id]) || [...clients][0];
            const shared = { agencyId, sessionId: session.id, template: shiftTemplate, clientId: anchor, serviceCode: serviceCodes[anchor], staffAnchors, shiftIds: dayShiftIds, assignmentAcknowledgments: acknowledgments };
            const pendingLead = progress.createdEmployeeIds.has(leadId) ? [] : [leadId];
            const pendingOthers = others.filter((id) => !progress.createdEmployeeIds.has(id));
            const leadRows = pendingLead.length ? await createSupportShifts({ ...shared, employeeIds: pendingLead, ciRole: "lead" }) : [];
            for (const r of leadRows) {
              if (r.ok) progress.createdEmployeeIds.add(r.employeeId);
            }
            const skipOthersBecauseLeadFailed = pendingLead.length > 0 && progress.createdEmployeeIds.size === 0;
            const supportRows = !skipOthersBecauseLeadFailed && pendingOthers.length
              ? await createSupportShifts({ ...shared, employeeIds: pendingOthers })
              : [];
            for (const r of supportRows) {
              if (r.ok) progress.createdEmployeeIds.add(r.employeeId);
            }
            const allRows = [...leadRows, ...supportRows];
            created.push(...allRows.flatMap((r) => (r.ok && r.shift ? [r.shift] : [])));
            failedRows.push(...staffFailures(allRows));
            if (skipOthersBecauseLeadFailed && pendingOthers.length > 0) {
              for (const id of pendingOthers) {
                const member = staff.find((e) => e.id === id);
                failedRows.push({
                  name: `${member?.fullName || member?.email || "Staff"}${label}`,
                  error: "Not attempted because the lead staff member's shift couldn't be created.",
                });
              }
            }
          } else {
            const pendingClients = [...clients].filter((id) => !progress.createdClientIds.has(id));
            const pendingOthers = others.filter((id) => !progress.createdEmployeeIds.has(id));
            const results = pendingClients.length
              ? await createOutingShifts({ agencyId, sessionId: session.id, employeeId: leadId, template: shiftTemplate, clientIds: pendingClients, serviceCodes, assignmentAcknowledgments: acknowledgments })
              : [];
            // Each other staff member gets their own shift, so the outing is on their dashboard.
            const firstClient = [...clients][0];
            const support = pendingOthers.length
              ? await createSupportShifts({ agencyId, sessionId: session.id, employeeIds: pendingOthers, template: shiftTemplate, clientId: firstClient, serviceCode: serviceCodes[firstClient], shiftIds: dayShiftIds, assignmentAcknowledgments: acknowledgments })
              : [];
            for (const r of results) {
              if (r.ok) progress.createdClientIds.add(r.clientId);
            }
            for (const r of support) {
              if (r.ok) progress.createdEmployeeIds.add(r.employeeId);
            }
            recordAssignmentRefusals(results.map((r) => ({ ...r, employeeId: leadId })));
            created.push(...[...results, ...support].flatMap((r) => (r.ok && r.shift ? [r.shift] : [])));
            failedRows.push(...results.filter((r) => !r.ok).map((f) => ({ name: `${nameOf(f.clientId)}${label}`, error: f.error || "" })));
            failedRows.push(...staffFailures(support));
          }
          const dayHasCreatedShifts = progress.perStaff
            ? progress.createdEmployeeIds.size > 0
            : (progress.createdClientIds.size > 0 || progress.createdEmployeeIds.size > 0);
          let sessionRemainsOnServer = true;
          if (createdSessionNow && !dayHasCreatedShifts) {
            try {
              await ciApi.deleteSession(session.id);
              savedProgressRef.current.delete(day);
              sessionRemainsOnServer = false;
            } catch (rollbackError) {
              failedRows.push({
                name: `Outing on ${formatCivilDate(day)}`,
                error: `Empty outing couldn't be removed automatically (${apiErrorMessage(rollbackError, "delete failed")}). Retry scheduling to reuse it, or cancel it on the Community inclusion page.`,
              });
            }
          }
          if (sessionRemainsOnServer) {
            daysSaved += 1;
            savedDays.push({ perStaff: progress.perStaff });
          }
          // Stop scheduling further days when a shift is refused for an assignment-policy reason.
          if (dayHadAssignmentRefusal) {
            const remainingDays = days.slice(dayIndex + 1).filter((d) => !savedProgressRef.current.has(d));
            if (remainingDays.length > 0) {
              failedRows.push({
                name: remainingDays.length === 1
                  ? `Remaining day (${formatCivilDate(remainingDays[0])})`
                  : `Remaining days (${formatCivilDate(remainingDays[0])} to ${formatCivilDate(remainingDays[remainingDays.length - 1])})`,
                error: "Not scheduled yet; resolve the refusal above and try scheduling again.",
              });
            }
            break;
          }
        } catch (error) {
          failedRows.push({ name: `Outing on ${formatCivilDate(day)}`, error: apiErrorMessage(error, "Not saved.") });
        }
      }
      if (created.length > 0) {
        // Start one draft Individualized Goals document per client that has
        // none yet, so Goals & documents shows what still needs writing.
        // Per-staff outings carry every client on one shift, so use the roster that was saved.
        const scheduledIds = savedDays.some((d) => d.perStaff)
          ? [...clients]
          : ([...new Set(created.map((shift) => shift.clientId).filter(Boolean))] as string[]);
        void ensureProgramGoalsDocuments(agencyId, program, scheduledIds.map((id) => ({ id, name: suggestions?.find((s) => s.clientId === id)?.clientName || "" }))).catch(() => undefined);
      }
      const hasSavedOutings = savedProgressRef.current.size > 0;
      if (failedRows.length > 0 && !hasSavedOutings) {
        setPartialSaveKey(null);
        setFailures(failedRows);
        setFailuresPerStaff(allAttemptedPerStaff);
        toast({
          title: "Outing not saved",
          description: failedRows[0]?.error || "The outing wasn't created because its shifts couldn't be created.",
          variant: "destructive",
        });
        return;
      }
      if (!daysSaved && !hasSavedOutings) {
        throw new Error(failedRows[0]?.error || "Please try again.");
      }
      const savedDayCount = Math.max(daysSaved, savedProgressRef.current.size);
      const when = days.length > 1 ? ` over ${savedDayCount} day${savedDayCount === 1 ? "" : "s"}` : "";
      const totalCreated = [...savedProgressRef.current.values()].reduce(
        (sum, p) => sum + (p.perStaff ? p.createdEmployeeIds.size : p.createdClientIds.size + p.createdEmployeeIds.size),
        0,
      );
      const totalExpected = days.length * ((savedDays[0]?.perStaff ?? true) ? 1 + others.length : clients.size + others.length);
      if (failedRows.length) {
        setPartialSaveKey(outingKeyFor(locationId));
        setFailures(failedRows);
        setFailuresPerStaff(savedDays.length ? savedDays.every((d) => d.perStaff) : allAttemptedPerStaff);
        toast({ title: `Outing saved${when}: ${totalCreated} of ${totalExpected} shifts created`, description: "The items below weren't created.", variant: "destructive" });
        onCreated(created, false);
        return;
      }
      savedProgressRef.current.clear();
      setPartialSaveKey(null);
      setDecisionOverrides({});
      toast({ title: "Outing scheduled", description: `${totalCreated} shift${totalCreated === 1 ? "" : "s"} created${when}.` });
      onCreated(created, true);
    } catch (error) {
      toast({ title: "Outing not saved", description: apiErrorMessage(error, "Please try again."), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  const program_ = CI_PROGRAMS[program];
  const available = groupPrograms(settings);
  const leadName = staff.find((e) => e.id === leadId)?.fullName;
  // New outings are per-staff: one shift per staff member (the lead counts before one is picked).
  const shiftsPerDay = 1 + others.length;
  const shiftCount = shiftsPerDay * Math.max(days.length, 1);
  const clientsCovered = clients.size === 1 ? "the client" : `all ${clients.size} clients`;
  const shiftHours = timesValid ? formatDuration(scheduledMinutes({ startTime, endTime }) ?? 0) : null;
  const tzAbbr = zoneAbbreviation(
    shiftDateTime(date, startTime || "12:00", APP_TIME_ZONE)
      ?? shiftDateTime(date, "12:00", APP_TIME_ZONE)
      ?? new Date(),
    APP_TIME_ZONE,
  );
  const pickable = visible.filter((s) => !clients.has(s.clientId));

  return (
    <>
      <div className="flex-1 overflow-y-auto border-t border-[#eceef0] dark:border-white/10">
        <DrawerSection title="Client and service">
          {kindSwitch}
          <div className="flex flex-col gap-1.5">
            <span className={DRAWER_LABEL}>Service</span>
            <select
              aria-label="Service"
              className={cn(DRAWER_FIELD, "cursor-pointer")}
              value={program}
              disabled={busy}
              onChange={(e) => setProgram(e.target.value as CiProgram)}
            >
              {CI_PROGRAM_KEYS.filter((key) => CI_PROGRAMS[key].groupOuting).map((key) => {
                const off = !available.includes(key);
                return <option key={key} value={key} disabled={off}>{groupOutingLabel(key)}{off ? " (turn on Allow group respite in Settings)" : ""}</option>;
              })}
            </select>
            <span className={DRAWER_HINT}>Each client is billed under their own SDR row for this service. Only clients authorized for it on the date are listed.</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className={DRAWER_LABEL}>Clients</span>
              <span className={clients.size > MAX_ROSTER ? DRAWER_ERROR : DRAWER_HINT}>{clients.size} of {MAX_ROSTER} max</span>
            </div>
            {clients.size > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Clients on this outing">
                {[...clients].map((id) => (
                  <li key={id} className="inline-flex items-center gap-1.5 rounded-full bg-[#e6eeee] py-1 pl-3 pr-1 text-[13px] text-[#0b3c3d] dark:bg-white/10 dark:text-[#d7eeee]">
                    {nameOf(id)}
                    <button
                      type="button"
                      onClick={() => setClients((c) => toggle(c, id))}
                      aria-label={`Remove ${nameOf(id)}`}
                      className="grid h-5 w-5 cursor-pointer place-items-center rounded-full hover:bg-black/10"
                    >
                      <X aria-hidden="true" className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a979d]" />
              <input
                className={`${DRAWER_FIELD} pl-10`}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPickerOpen(true); }}
                onFocus={() => setPickerOpen(true)}
                onBlur={() => window.setTimeout(() => setPickerOpen(false), 150)}
                placeholder={clients.size ? "Add another client" : "Add clients"}
                aria-label="Add a client to the outing"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-controls="ci-outing-client-options"
              />
              {pickerOpen && (
                <div id="ci-outing-client-options" role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-[10px] border border-[#dcdfe2] bg-white py-1 shadow-lg dark:border-white/15 dark:bg-[#1b232b]">
                  {!suggestions ? (
                    <p className="px-3.5 py-2.5 text-[13px] text-[#5b636b]">Loading clients…</p>
                  ) : pickable.length === 0 ? (
                    <p className="px-3.5 py-2.5 text-[13px] text-[#5b636b]">
                      {query ? "No clients match." : clients.size ? "Everyone authorized is already added." : "No clients are authorized for this service on this date."}
                    </p>
                  ) : pickable.map((s) => (
                    <button
                      key={s.clientId}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setClients((c) => toggle(c, s.clientId)); setQuery(""); }}
                      className="flex w-full cursor-pointer flex-col px-3.5 py-2 text-left hover:bg-[#f4f5f6] dark:hover:bg-white/5"
                    >
                      <span className="text-[14px] text-[#10141a] dark:text-[#f4f6f7]">{s.clientName}</span>
                      <span className="text-[12px] text-[#5b636b]">{s.clientRef}{s.serviceCode ? ` · ${s.serviceCode}` : ""}{s.regularAtLocation ? " · Has been here before" : ""}{s.goalsApproved === false ? " · Goals not approved" : ""}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {withoutGoals > 0 && (
            <DrawerNote tone="warning">
              {withoutGoals === 1 ? "1 client has" : `${withoutGoals} clients have`} no approved goals. Staff can't link log rows to goals until they're approved.
            </DrawerNote>
          )}
        </DrawerSection>

        <DrawerSection title="Place and staff">
          <label className="flex flex-col gap-1.5">
            <span className={DRAWER_LABEL}>Place</span>
            <select className={DRAWER_FIELD} value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
              <option value="">{placeRequired ? "Choose a place" : "No place yet"}</option>
              {places.filter((p) => p.active !== false).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value={NEW_PLACE}>New place…</option>
            </select>
          </label>
          {placeRequired && !placeId && <span className={DRAWER_HINT}>Your agency requires a saved place for each outing.</span>}
          {placeId === NEW_PLACE && (
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <PlaceSearchInput
                value={newPlace.name}
                placeholder="Search a place, e.g. Ocean County Library"
                onChange={(name) => setNewPlace((p) => ({ ...p, name, address: null }))}
                onPick={(picked) => setNewPlace((p) => ({ name: picked.name, category: picked.category ?? p.category, address: picked.address }))}
              />
              <select className={DRAWER_FIELD} value={newPlace.category} onChange={(e) => setNewPlace((p) => ({ ...p, category: e.target.value as CiLocationCategory }))} aria-label="Place type">
                {CI_LOCATION_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              {newPlace.address?.address && <span className={cn(DRAWER_HINT, "col-span-2")}>{newPlace.address.address}</span>}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <span className={DRAWER_LABEL}>Lead staff member</span>
            {staffUnavailable ? (
              <span className={DRAWER_HINT}>{staffUnavailable}</span>
            ) : (
              <>
                <StaffDropdown label="Lead staff member" placeholder="Select staff" options={eligibleLeads} selected={[leadId]} onPick={setLeadId} />
                <span className={DRAWER_HINT}>Every client's shift is assigned to the lead, who takes attendance.</span>
              </>
            )}
          </div>
          {!staffUnavailable && otherOptions.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className={DRAWER_LABEL}>Other staff on the outing (optional)</span>
              <StaffDropdown multiple label="Other staff on the outing" placeholder="Select staff" options={otherOptions} selected={others} onPick={(id) => setOtherStaff((s) => toggle(s, id))} />
            </div>
          )}
          {ratio != null && staffCount > 0 && clients.size > 0 && (
            overRatio ? (
              <DrawerNote tone="warning">
                {clients.size} clients with {staffCount} staff is over your ratio of {ratio} clients per staff member. You can still save.
              </DrawerNote>
            ) : (
              <p className={DRAWER_HINT}>{clients.size} clients with {staffCount} staff is within your ratio of {ratio} per staff member.</p>
            )
          )}
        </DrawerSection>

        <DrawerSection title="Notes and goals">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className={DRAWER_LABEL}>Notes type</span>
              <span className={cn(DRAWER_FIELD, "bg-[#f4f5f6] dark:bg-white/5")}>{program === "ci" ? "Community inclusion log" : getNoteTitle(program_.notesType)}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={DRAWER_LABEL}>Goals type</span>
              <span className={cn(DRAWER_FIELD, "bg-[#f4f5f6] dark:bg-white/5")}>{program_.goalsType ? "Individualized goals" : program === "respite" ? "None (attendance only)" : "ISP outcome on each note"}</span>
            </div>
          </div>
          <p className={`-mt-2 ${DRAWER_HINT}`}>{program_.weeklyLog ? "Set by the service. One log per client per day, due by the end of the week." : "Set by the service. Each client's note is due after their shift."}</p>
          <label className="flex flex-col gap-1.5">
            <span className={DRAWER_LABEL}>Notes for staff (optional)</span>
            <textarea className={`${DRAWER_FIELD} h-20 py-2.5`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
          </label>
        </DrawerSection>

        <DrawerSection title="When">
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              { label: "Start date", name: "Start date", value: date, set: setDate, invalid: false },
              { label: "End date (optional)", name: "End date", value: endDate, set: setEndDate, invalid: !rangeValid },
            ]).map((field) => (
              <div key={field.name} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className={DRAWER_LABEL}>{field.label}</span>
                  {field.name === "End date" && endDate && (
                    <button type="button" onClick={() => setEndDate("")} aria-label="Clear end date" className={cn(DRAWER_HINT, "cursor-pointer underline")}>Clear</button>
                  )}
                </div>
                <CustomDatePicker
                  date={field.value ? parseISO(field.value) : null}
                  setDate={(picked) => field.set(picked ? format(picked, "yyyy-MM-dd") : "")}
                  ariaLabel={`${field.name}${field.value ? `: ${formatCivilDate(field.value)}` : ""}`}
                  placeholder="Select date"
                  className={cn(DATE_FIELD, field.invalid && "border-[#b42318]")}
                  // The picker stops at the current month unless told otherwise.
                  endMonth={new Date(new Date().getFullYear() + 2, 11)}
                />
              </div>
            ))}
            {([
              { label: "Clock in", value: startTime, set: setStartTime, invalid: false },
              { label: "Clock out", value: endTime, set: setEndTime, invalid: !timesValid },
            ]).map((field) => (
              <div key={field.label} className="flex flex-col gap-1.5">
                <span className={DRAWER_LABEL}>{field.label}</span>
                <TimePicker value={field.value} onChange={field.set}>
                  <button
                    type="button"
                    aria-label={`${field.label} time${field.value ? `: ${field.value}` : ""}`}
                    className={cn(DRAWER_FIELD, "cursor-pointer", field.invalid && "border-[#b42318]")}
                  >
                    <Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-[#5b636b]" />
                    <span className={field.value ? "" : "text-[#8a979d]"}>{field.value || "Set time"}</span>
                  </button>
                </TimePicker>
              </div>
            ))}
          </div>
          <p className={`-mt-2 ${DRAWER_HINT}`}>Times are in Eastern time ({tzAbbr}).</p>
          {endDate && endDate > date && (
            <label className="-mt-1 flex cursor-pointer items-center gap-2 text-[13px] text-[#34434c] dark:text-[#c9d3d6]">
              <input type="checkbox" checked={skipWeekends} onChange={(e) => setSkipWeekends(e.target.checked)} />Skip Saturdays and Sundays
            </label>
          )}
          {!rangeValid && <p className={`-mt-2 ${DRAWER_ERROR}`}>{endDate < date ? "The end date must be on or after the start date." : `An outing can run for up to ${MAX_OUTING_DAYS} days.`}</p>}
          {rangeValid && endDate > date && !days.length && <p className={`-mt-2 ${DRAWER_ERROR}`}>Those dates are all weekend days.</p>}
          {!timesValid && <p className={`-mt-2 ${DRAWER_ERROR}`}>Clock out must be after clock in.</p>}
          {clients.size > 0 && timesValid && days.length > 0 && (
            <DrawerNote>
              {days.length > 1 ? <>
                <strong className="font-semibold">{days.length} outings, {shiftsPerDay * days.length} shifts</strong>: one outing a day from{" "}
                {formatCivilDate(days[0])} to {formatCivilDate(days[days.length - 1])}{skipWeekends ? " (weekdays)" : ""}, {startTime} to {endTime} ({shiftHours} each). One shift per staff member per day, covering {clientsCovered}{leadName ? `, led by ${leadName}` : ""}. Each day stays open until the clients are signed in.
              </> : <>
                <strong className="font-semibold">{shiftsPerDay} shift{shiftsPerDay === 1 ? "" : "s"} will be created as one outing</strong> on{" "}
                {formatCivilDate(days[0])}, {startTime} to {endTime} ({shiftHours} each). One shift per staff member, covering {clientsCovered}{leadName ? `, led by ${leadName}` : ""}.
              </>}
            </DrawerNote>
          )}

          {checks.length > 0 && (checksLoading
            ? <AssignmentDecision decision={null} loading refresh={refreshChecks} onChange={() => undefined} />
            : shownChecks.map((c) => {
              const { decision, error } = checkFor(c);
              const member = staff.find((e) => e.id === c.employeeId);
              return (
                <AssignmentDecision
                  key={c.shiftId}
                  decision={decision}
                  error={error}
                  refresh={refreshChecks}
                  employeeName={allClear ? `${staffCount} staff` : (member?.fullName || member?.email)}
                  date={allClear && days.length > 1 ? `${formatCivilDate(days[0])} to ${formatCivilDate(days[days.length - 1])}` : formatCivilDate(c.day)}
                  draft={decision ? consentDrafts[decision.contextKey] : undefined}
                  onChange={(draft) => decision && setConsentDrafts((prev) => ({ ...prev, [decision.contextKey]: draft }))}
                />
              );
            }))}

          {failures.length > 0 && (
            <div role="alert" className="rounded-[10px] bg-[#fde8e6] px-3.5 py-3 text-[13px] text-[#b42318]">
              <p className="font-semibold">
                {hasPartialSave
                  ? "The outing was saved, but these shifts weren't created:"
                  : "The outing wasn't created because these shifts couldn't be created:"}
              </p>
              <ul className="mt-1 list-disc pl-5">{failures.map((f, i) => <li key={`${f.name}:${i}`}>{f.name}: {f.error}</li>)}</ul>
              <p className="mt-1">
                {!hasPartialSave
                  ? "Resolve or acknowledge the requirements above, or adjust the details, then try scheduling again."
                  : partialSaveEdited
                    ? "An outing was already saved on the server for the previous details. Revert your changes to retry creating the missing shifts on that outing, or close this form and manage the outing on the Community inclusion page."
                    : failuresPerStaff
                      ? "Resolve or acknowledge the requirements above, then try scheduling again, or manage the outing on the Community inclusion page."
                      : "Use Add attendee on the Community inclusion page once the issue is fixed."}
              </p>
            </div>
          )}
        </DrawerSection>
      </div>

      <div className="flex shrink-0 gap-3 border-t border-[#eceef0] px-6 py-4 dark:border-white/10">
        <button type="button" onClick={onCancel} disabled={busy} className={DRAWER_SECONDARY}>
          {failures.length ? "Close" : "Cancel"}
        </button>
        <button type="button" onClick={save} disabled={!canSave || partialSaveEdited} className={DRAWER_PRIMARY}>
          {busy ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Scheduling…</> : `Schedule outing${clients.size ? ` (${shiftCount} shift${shiftCount === 1 ? "" : "s"})` : ""}`}
        </button>
      </div>
    </>
  );
}

export default CiOutingForm;
