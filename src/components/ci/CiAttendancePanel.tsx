import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Navigation, Plus, UserRound } from "lucide-react";
import { Link } from "react-router";
import { useToast } from "@/hooks/use-toast";
import { clockIn, clockOut } from "@/lib/api/shifts";
import { Routes } from "@/routes/constants";
import { PANEL_BODY, SidePanel, StatusPill, type Tone } from "@/pages/userPanel/records/RecordsKit";
import MileageMap from "@/pages/userPanel/mileage/components/MileageMap";
import { shiftDateTime, shiftTimeZone, shiftTimesIn, viewerTimeZone, zoneAbbreviation } from "@/lib/shift-time";
import { formatDurationMinutes, formatMiles, minutesSince, type Movement } from "@/lib/api/movements";
import { useAuth } from "@/utils/auth/context/AuthContext";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ciApi,
  addDays,
  apiErrorMessage,
  formatCivilDate,
  formatClock,
  todayCivil,
  ABSENCE_REASONS,
  absenceReasonLabel,
  groupPrograms,
  MAX_GUESTS,
  newGuestId,
  CI_PROGRAMS,
  CI_NOTE_LABEL,
  type CiAbsenceReason,
  type CiAttendanceMark,
  type CiProgram,
  type CiSettings,
  type CiRosterEntry,
  type CiGuest,
  type CiSession,
  type CiStaffMark,
  type CiStaffMarkInput,
  type CiWeek,
} from "@/lib/api/ci-tracker";
import { CiWeekList } from "@/components/ci/CiWeeklyLogGrid";
import type { CareView } from "@/components/ci/carePanel";
import { useTripPanel } from "@/components/movements/tripPanel";
import { useOpenNote } from "@/pages/userPanel/notes/useOpenNote";
import { setLiveTrip, useLiveTrip } from "@/components/movements/liveTrip";

const BUTTON = "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#e3e8ea] bg-white px-3 text-[13px] font-semibold text-[#10141a] hover:bg-[#f3f5f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5";
const PRIMARY = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#003839] px-4 text-[14px] font-semibold text-white hover:bg-[#00494a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00a3a7] dark:text-[#06292a]";
const FIELD = "h-10 w-full rounded-[8px] border border-[#e3e8ea] bg-white px-2 text-[14px] text-[#10141a] disabled:opacity-50 dark:border-white/10 dark:bg-[#141b21] dark:text-[#f4f6f7]";
const SUB = "text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]";
const TITLE = "text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]";
const CARD = "rounded-[12px] bg-[#f5f8f8] px-4 py-3 dark:bg-white/5";
const LINK = "cursor-pointer text-[13px] font-medium underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const LINK_OK = "text-[#007679] dark:text-[#7fe0e2]";
const LINK_BAD = "text-[#b42318] dark:text-[#ffb4a9]";
const TRIP = "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[8px] border px-2.5 text-[13px] font-semibold sm:px-3";
const TRIP_IDLE = "border-[#007679] bg-transparent text-[#007679] hover:bg-[#007679]/5 dark:border-[#7fe0e2] dark:text-[#7fe0e2] dark:hover:bg-white/5";
const TRIP_LIVE = "border-[#007679] bg-[#007679] text-white hover:bg-[#00686b] dark:border-[#7fe0e2] dark:bg-[#7fe0e2] dark:text-[#06292a]";
const TABLE = "overflow-hidden rounded-[12px] border border-[#e8edef] dark:border-white/10";
// Phone: two lines per row (name and status, then the times) with the action underneath.
const ROW = "grid grid-cols-2 items-center gap-x-3 gap-y-2 border-t border-[#e8edef] px-3 py-3 first:border-t-0 dark:border-white/10 sm:grid-cols-[minmax(140px,1.5fr)_112px_112px_112px_120px] sm:px-4 sm:py-2.5";
const HEAD = cn(ROW, "hidden bg-[#f5f8f8] text-[11.5px] font-bold uppercase tracking-wide text-[#5d6b73] sm:grid sm:py-2 dark:bg-white/5 dark:text-[#9aa4a8]");
const SECTION = "text-[12px] font-bold uppercase tracking-wide text-[#5d6b73] dark:text-[#9aa4a8]";
const AVATAR = "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e8edef] text-[11px] font-bold text-[#10141a] dark:bg-white/10 dark:text-[#f4f6f7]";
const TAG = "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold";

type Draft = Record<string, CiAttendanceMark>;
type SheetHeader = { title: string; description: ReactNode; canTrip?: boolean; tripDisabledReason?: string };

function position(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Location is not available on this device."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      () => reject(new Error("Allow location access to clock in.")),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

const hhmm = (at: Date, timeZone: string) => at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
/** Outing clock text ("HH:mm", kept in the agency's zone) on this device's clock. */
const toDeviceClock = (date: string, clock: string | null | undefined) => {
  const at = clock ? shiftDateTime(date, clock, shiftTimeZone()) : null;
  return at ? hhmm(at, viewerTimeZone()) : "";
};
/** A time typed on this device, as the outing clock text the server keeps. */
const toOutingClock = (date: string, clock: string) => {
  const at = clock ? shiftDateTime(date, clock, viewerTimeZone()) : null;
  return at ? hhmm(at, shiftTimeZone()) : null;
};
const outingNow = () => hhmm(new Date(), shiftTimeZone());
const deviceClock = (iso: string | null | undefined) => (iso ? hhmm(new Date(iso), viewerTimeZone()) : "");
const shortTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: viewerTimeZone() });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function useTicker(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [on]);
  return now;
}

type ClientState = "none" | "in" | "out" | "absent";
const STATES: Record<ClientState, { label: string; tone: Tone }> = {
  none: { label: "Not arrived", tone: "amber" },
  in: { label: "Signed in", tone: "green" },
  out: { label: "Signed out", tone: "neutral" },
  absent: { label: "Did not attend", tone: "red" },
};

/**
 * Care & support panel for community inclusion and day program, over the current page:
 * take attendance for an outing (sign the group in or out, did not attend) and see how
 * this week's logs stand. Clients appear only by their short reference.
 */
export function CiAttendancePanel({ program, date, view, sessionId, onClose, onSwitchProgram }: {
  program: CiProgram | null;
  date: string | null;
  view: CareView;
  /** The outing the sheet was opened for: it is selected and the program switcher is hidden. */
  sessionId?: string | null;
  onClose: () => void;
  /** Switch the panel to another program's sheet. */
  onSwitchProgram?: (program: CiProgram) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<CiSettings | null>(null);
  useEffect(() => {
    if (!program) return;
    const controller = new AbortController();
    ciApi.getSettings().then(setSettings).catch(() => undefined);
    return () => controller.abort();
  }, [program]);
  const programs = groupPrograms(settings);
  const [dirty, setDirty] = useState(false);
  const [footer, setFooter] = useState<ReactNode>(null);
  const [header, setHeader] = useState<SheetHeader | null>(null);
  // The attendance tab says whether a client is signed in; the logs tab keeps the last answer for this sheet.
  const sheetKey = `${program}:${date ?? ""}:${view}:${sessionId ?? ""}`;
  const [trippable, setTrippable] = useState<{ key: string; value: boolean; reason?: string }>({ key: sheetKey, value: false });
  const canTrip = trippable.key === sheetKey && trippable.value;
  const tripDisabledReason = trippable.key === sheetKey && trippable.reason ? trippable.reason : "Sign in a client to start a trip";
  const onHeader = useCallback((next: SheetHeader | null) => {
    setHeader(next);
    if (next) setTrippable({ key: sheetKey, value: !!next.canTrip, reason: next.tripDisabledReason });
  }, [sheetKey]);
  const tripPanel = useTripPanel();
  const { trip } = useLiveTrip();
  const now = useTicker(!!trip);
  const label = program ? CI_PROGRAMS[program].label : "";
  const requestClose = () => {
    if (dirty && !window.confirm("Close without saving this attendance?")) return;
    setDirty(false);
    onClose();
  };
  const tripButton = trip ? (
    <button type="button" className={cn(TRIP, TRIP_LIVE)} onClick={tripPanel.open}>
      <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", trip.status === "active" ? "animate-pulse bg-[#3fe0a0]" : "bg-[#ffd27a]")} />
      Trip · {formatDurationMinutes(minutesSince(trip.startedAt, now))}
    </button>
  ) : (
    <button type="button" aria-label="Start trip" aria-disabled={!canTrip} title={canTrip ? "Start trip" : tripDisabledReason}
      className={cn(TRIP, TRIP_IDLE, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")} onClick={() => canTrip && tripPanel.open()}>
      <Navigation aria-hidden="true" className="h-4 w-4" /><span className="hidden sm:inline">Start trip</span>
    </button>
  );
  return (
    <SidePanel wide open={program !== null} onOpenChange={(open) => { if (!open) requestClose(); }} busy={busy}
      title={header?.title || label} description={header?.description ?? ""} actions={tripButton} footer={footer}>
      {program && onSwitchProgram && !sessionId && programs.length > 1 && (
        <div role="tablist" aria-label="Program" className="mx-5 mb-3 flex shrink-0 flex-wrap gap-1.5">
          {programs.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={p === program} disabled={dirty || busy}
              title={dirty ? "Save or undo this attendance first" : undefined}
              onClick={() => onSwitchProgram(p)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-60 ${p === program ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] text-[#10141a] dark:border-white/10 dark:text-[#f4f6f7]"}`}>
              {CI_PROGRAMS[p].label}
            </button>
          ))}
        </div>
      )}
      {program && <PanelTabs key={sheetKey} program={program} initialDate={date ?? todayCivil()} initialView={view} sessionId={sessionId ?? null}
        onBusy={setBusy} onDirty={setDirty} onFooter={setFooter} onHeader={onHeader} />}
    </SidePanel>
  );
}

function PanelTabs({ program, initialDate, initialView, sessionId, onBusy, onDirty, onFooter, onHeader }: {
  program: CiProgram;
  initialDate: string;
  initialView: CareView;
  sessionId: string | null;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onFooter: (node: ReactNode) => void;
  onHeader: (header: SheetHeader | null) => void;
}) {
  const weekly = CI_PROGRAMS[program].weeklyLog;
  const [tab, setTab] = useState<CareView>(weekly ? initialView : "attendance");
  const tabs: { value: CareView; label: string }[] = [{ value: "attendance", label: "Attendance" }, { value: "week", label: "This week's logs" }];
  return (
    <>
      {weekly && (
        <div role="tablist" aria-label="View" className="mx-5 mb-4 flex shrink-0 gap-1 rounded-[10px] bg-[#f0f4f5] p-1 dark:bg-white/5">
          {tabs.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
              className={`h-9 flex-1 cursor-pointer rounded-[8px] text-[13px] font-semibold ${tab === t.value ? "bg-white text-[#10141a] shadow-sm dark:bg-[#26313a] dark:text-[#f4f6f7]" : "text-[#5d6b73] dark:text-[#9aa4a8]"}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      {tab === "attendance"
        ? <AttendanceBody program={program} initialDate={initialDate} pinnedSessionId={sessionId} onBusy={onBusy} onDirty={onDirty} onFooter={onFooter} onHeader={onHeader} />
        : <WeekBody program={program} initialDate={initialDate} onFooter={onFooter} />}
    </>
  );
}

function WeekBody({ program, initialDate, onFooter }: { program: CiProgram; initialDate: string; onFooter: (node: ReactNode) => void }) {
  const [date, setDate] = useState(initialDate);
  const [week, setWeek] = useState<CiWeek | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setWeek(null);
    ciApi.weeklyStatus({ weekStart: date, program }, controller.signal)
      .then(setWeek)
      .catch(() => { if (!controller.signal.aborted) setWeek({ weekStart: date, weekEnd: date, dueAt: null, rows: [] }); });
    return () => controller.abort();
  }, [date, program]);
  useEffect(() => {
    onFooter(
      <div className="flex items-center justify-between gap-3">
        <p className={SUB}>Write each log from the shift in Notes.</p>
        <Link to={Routes.userPanel.notes.index} className={PRIMARY}>Open Notes</Link>
      </div>,
    );
    return () => onFooter(null);
  }, [onFooter]);
  return (
    <div className={PANEL_BODY}>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous week" className={BUTTON} onClick={() => setDate((d) => addDays(week?.weekStart ?? d, -7))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
        <span className="flex-1 text-center text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Week of {formatCivilDate(week?.weekStart || date, { day: "numeric", month: "short" })}</span>
        <button type="button" aria-label="Next week" className={BUTTON} onClick={() => setDate((d) => addDays(week?.weekStart ?? d, 7))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
      </div>
      <CiWeekList week={week} />
    </div>
  );
}

const isLockIn = (entry: CiRosterEntry) => entry.shift?.signInMethod !== "attendance" && !!entry.shift?.clockedInAt;
const isLockOut = (entry: CiRosterEntry) => entry.shift?.signInMethod !== "attendance" && !!entry.shift?.clockedOutAt;

function clientState(
  cur: { attendance: string; signIn: string | null; signOut: string | null },
  entry: CiRosterEntry,
  mark?: CiAttendanceMark,
): ClientState {
  if (cur.attendance === "absent") return "absent";
  const lockOut = isLockOut(entry);
  const hasOut = lockOut || (mark?.signOut !== undefined ? !!mark.signOut : Boolean(cur.signOut || entry.shift?.clockedOutAt));
  if (hasOut) return "out";
  const lockIn = isLockIn(entry);
  const hasIn = lockIn || (mark?.signIn !== undefined ? !!mark.signIn : Boolean(cur.signIn || entry.shift?.clockedInAt));
  if (hasIn) return "in";
  return "none";
}

function AttendanceBody({ program, initialDate, pinnedSessionId, onBusy, onDirty, onFooter, onHeader }: {
  program: CiProgram;
  initialDate: string;
  pinnedSessionId: string | null;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onFooter: (node: ReactNode) => void;
  onHeader: (header: SheetHeader | null) => void;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [date, setDate] = useState(initialDate);
  const [sessions, setSessions] = useState<CiSession[] | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(pinnedSessionId);
  const [draft, setDraft] = useState<Draft>({});
  // Guests (people who aren't clients); null until changed, then the whole new list.
  const [guestDraft, setGuestDraft] = useState<CiGuest[] | null>(null);
  const [guestName, setGuestName] = useState("");
  const [absentFor, setAbsentFor] = useState<string | null>(null);
  const [absentReason, setAbsentReason] = useState("");
  const [absentCode, setAbsentCode] = useState<CiAbsenceReason | "">("");
  const [saving, setSaving] = useState(false);
  const [clocking, setClocking] = useState(false);
  const tripPanel = useTripPanel();
  const live = useLiveTrip();
  const now = useTicker(!!live.trip);
  const [error, setError] = useState("");
  const label = CI_PROGRAMS[program].label;

  useEffect(() => {
    const controller = new AbortController();
    setSessions(null);
    setError("");
    ciApi.listSessions({ from: date, to: date, program }, controller.signal)
      .then((list) => {
        const active = list.filter((s) => s.status !== "cancelled");
        setSessions(active);
        setSessionId((prev) => (active.some((s) => s.id === prev) ? prev : active[0]?.id ?? null));
      })
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err, "Outings could not be loaded.")); });
    return () => controller.abort();
  }, [date, program]);

  const session = sessions?.find((s) => s.id === sessionId) ?? null;
  useEffect(() => { setDraft({}); setGuestDraft(null); setGuestName(""); setAbsentFor(null); }, [sessionId]);
  const viewerIds = [user?.profile?.id, user?.uid].filter((id): id is string => !!id);
  const viewerIsLead = !!session && viewerIds.includes(session.leadEmployeeId);
  // A completed outing is locked; only the lead signs clients and guests in or out.
  const completed = session?.status === "completed";
  const canEditClients = viewerIsLead && !completed;
  const { open: openNote, startingShift } = useOpenNote();
  const [completing, setCompleting] = useState(false);
  useEffect(() => { onBusy(saving || clocking || completing); }, [saving, clocking, completing, onBusy]);

  const savedGuests = useMemo(() => session?.guests ?? [], [session]);
  const guests = guestDraft ?? savedGuests;
  const dirty = Object.keys(draft).length > 0 || guestDraft !== null;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const changeDate = useCallback((next: string) => {
    if (next === date) return;
    if (dirtyRef.current && !window.confirm("Leave without saving this attendance?")) return;
    setDraft({});
    setGuestDraft(null);
    setGuestName("");
    setAbsentFor(null);
    setDate(next);
  }, [date]);
  const selectSession = (next: string) => {
    if (next === sessionId) return;
    if (dirtyRef.current && !window.confirm("Leave without saving this attendance?")) return;
    setDraft({});
    setGuestDraft(null);
    setGuestName("");
    setAbsentFor(null);
    setSessionId(next);
  };
  const guestChanges = guestDraft
    ? guestDraft.filter((g) => JSON.stringify(g) !== JSON.stringify(savedGuests.find((o) => o.id === g.id))).length
      + savedGuests.filter((o) => !guestDraft.some((g) => g.id === o.id)).length
    : 0;
  const changes = Object.keys(draft).length + guestChanges;
  const editGuest = (id: string, patch: Partial<CiGuest>) => setGuestDraft(guests.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const addGuest = () => {
    const name = guestName.trim();
    if (!name || guests.length >= MAX_GUESTS) return;
    setGuestDraft([...guests, { id: newGuestId(), name, present: true, signIn: outingNow(), signOut: null }]);
    setGuestName("");
  };
  const undo = () => { setDraft({}); setGuestDraft(null); };
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);
  const effective = (entry: CiRosterEntry, mark?: CiAttendanceMark) => ({
    attendance: mark?.attendance ?? entry.attendance,
    signIn: mark?.signIn !== undefined ? mark.signIn : entry.signIn,
    signOut: mark?.signOut !== undefined ? mark.signOut : entry.signOut,
    absenceReason: mark?.absenceReason !== undefined ? mark.absenceReason : entry.absenceReason,
    absenceReasonCode: mark?.absenceReasonCode !== undefined ? mark.absenceReasonCode : entry.absenceReasonCode ?? null,
  });
  const edit = (entry: CiRosterEntry, patch: Partial<CiAttendanceMark>) =>
    setDraft((prev) => {
      const current = effective(entry, prev[entry.clientId]);
      return { ...prev, [entry.clientId]: { ...(prev[entry.clientId] ?? { clientId: entry.clientId, attendance: current.attendance, absenceReason: current.absenceReason, absenceReasonCode: current.absenceReasonCode }), ...patch } as CiAttendanceMark };
    });

  async function save() {
    if (!session || !dirty) return;
    setSaving(true);
    try {
      const updated = await ciApi.saveAttendance(session.id, Object.values(draft), guestDraft ?? undefined);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      undo();
      const ratio = updated.warnings?.find((w) => w.code === "RATIO_EXCEEDED");
      toast(ratio
        ? { title: "Attendance saved", description: `${ratio.clientCount ?? "More"} people are here, more than your staff ratio allows (${ratio.allowed}). Let your agency know if you need help.` }
        : { title: "Attendance saved" });
    } catch (err) {
      toast({ title: "Attendance not saved", description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  /** Lead only, once everyone is signed out. Attendance is locked from then on. */
  async function complete() {
    if (!session) return;
    setCompleting(true);
    try {
      const updated = await ciApi.completeSession(session.id);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      toast({ title: "Shift completed" });
    } catch (err) {
      toast({ title: "Shift not completed", description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setCompleting(false);
    }
  }

  const dropDraft = (clientIds: string[]) =>
    setDraft((prev) => {
      if (!clientIds.some((id) => id in prev)) return prev;
      const next = { ...prev };
      for (const id of clientIds) delete next[id];
      return next;
    });

  /**
   * Sign one or more clients in or out: roster marks on per-staff outings, or each client's
   * own shift on legacy outings (EVV clock with location, or attendance-only with no location).
   * The shift keeps the times, so billing and payroll read the same values.
   */
  async function clockClients(targets: CiRosterEntry[], direction: "in" | "out", staffCount = 0) {
    if (!session || !targets.length) return;
    const verb = direction === "in" ? "Signed in" : "Signed out";
    const successTitle = (clientCount: number) =>
      staffCount > 0 ? `${verb} ${staffCount + clientCount} people` : `${verb} ${plural(clientCount, "client")}`;
    if (perStaff || (direction === "out" && targets.every((r) => !r.shiftId))) {
      // Per-staff outings (and shiftless legacy sign-outs): clients have no shift; their sign-in/out is a roster mark.
      const now = outingNow();
      const marks: CiAttendanceMark[] = targets.map((r) => {
        const cur = effective(r, draft[r.clientId]);
        const signInTime = direction === "in" ? now : (cur.signIn ?? (r.shift?.clockedInAt ? hhmm(new Date(r.shift.clockedInAt), shiftTimeZone()) : null));
        const signOutTime = direction === "in" ? null : (signInTime && now < signInTime ? signInTime : now);
        return {
          clientId: r.clientId,
          attendance: direction === "in" ? "attended" : (["late", "left_early"].includes(cur.attendance) ? cur.attendance : "attended"),
          absenceReason: null,
          absenceReasonCode: null,
          signIn: signInTime,
          signOut: signOutTime,
        };
      });
      setClocking(true);
      try {
        const updated = await ciApi.saveAttendance(session.id, marks);
        setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
        dropDraft(targets.map((r) => r.clientId));
        if (absentFor && targets.some((r) => r.clientId === absentFor)) setAbsentFor(null);
        toast({ title: successTitle(marks.length) });
      } catch (err) {
        toast({ title: `Couldn't sign ${direction}`, description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
      } finally {
        setClocking(false);
      }
      return;
    }
    setClocking(true);
    try {
      const needsLocation = targets.some((r) => r.shift?.signInMethod !== "attendance");
      const coords = needsLocation ? await position() : null;
      const succeeded: string[] = [];
      const failed: string[] = [];
      for (const entry of targets) {
        const attendanceOnly = entry.shift?.signInMethod === "attendance";
        try {
          await (direction === "in" ? clockIn : clockOut)(entry.shiftId!, attendanceOnly ? { attendance: true } : coords!);
          succeeded.push(entry.clientId);
        } catch (err) {
          failed.push(`${entry.clientRef}: ${apiErrorMessage(err, "failed")}`);
        }
      }
      if (failed.length) {
        const total = staffCount + targets.length;
        toast({ title: `${verb} ${total - failed.length} of ${total}`, description: failed.join("; "), variant: "destructive" });
      } else {
        toast({ title: successTitle(targets.length) });
      }
      const fresh = await ciApi.getSession(session.id).catch(() => null);
      if (fresh) setSessions((prev) => prev?.map((s) => (s.id === fresh.id ? fresh : s)) ?? prev);
      if (succeeded.length) {
        dropDraft(succeeded);
        if (absentFor && succeeded.includes(absentFor)) setAbsentFor(null);
      }
    } catch (err) {
      toast({ title: `Couldn't sign ${direction}`, description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setClocking(false);
    }
  }

  async function clockAll(direction: "in" | "out", staffCount = 0) {
    if (!session) return;
    const targets = perStaff
      ? openClients.filter((r) => (direction === "in" ? !r.signIn : !!r.signIn && !r.signOut))
      : session.roster.filter((r) => r.shiftId && r.attendance !== "absent"
        && (direction === "in" ? !r.shift?.clockedInAt : !!r.shift?.clockedInAt && !r.shift?.clockedOutAt));
    if (!targets.length) {
      if (staffCount > 0) {
        const verb = direction === "in" ? "Signed in" : "Signed out";
        toast({ title: staffCount === 1 ? verb : `${verb} ${staffCount} staff` });
      } else if (!perStaff) {
        toast({ title: direction === "in" ? "Everyone is already signed in" : "No one is signed in to sign out" });
      }
      return;
    }
    await clockClients(targets, direction, staffCount);
  }

  async function undoClientSignIn(entry: CiRosterEntry) {
    if (!session) return;
    setClocking(true);
    try {
      const updated = await ciApi.saveAttendance(session.id, [{
        clientId: entry.clientId,
        attendance: "scheduled",
        absenceReason: null,
        absenceReasonCode: null,
        signIn: null,
        signOut: null,
      }]);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      dropDraft([entry.clientId]);
    } catch (err) {
      toast({ title: "Couldn't undo sign-in", description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setClocking(false);
    }
  }

  async function undoClientSignOut(entry: CiRosterEntry) {
    if (!session) return;
    const cur = effective(entry, draft[entry.clientId]);
    const signIn = cur.signIn ?? (entry.shift?.clockedInAt ? hhmm(new Date(entry.shift.clockedInAt), shiftTimeZone()) : null);
    setClocking(true);
    try {
      const updated = await ciApi.saveAttendance(session.id, [{
        clientId: entry.clientId,
        attendance: ["late", "left_early"].includes(cur.attendance) ? cur.attendance : "attended",
        absenceReason: null,
        absenceReasonCode: null,
        signIn,
        signOut: null,
      }]);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      dropDraft([entry.clientId]);
    } catch (err) {
      toast({ title: "Couldn't undo sign-out", description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
    } finally {
      setClocking(false);
    }
  }

  function markPresent(entry: CiRosterEntry) {
    if (entry.attendance !== "absent") {
      dropDraft([entry.clientId]);
      return;
    }
    edit(entry, { attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null });
  }

  function confirmAbsent() {
    const entry = session?.roster.find((r) => r.clientId === absentFor);
    if (!entry || !absentCode || (absentCode === "other" && !absentReason.trim())) return;
    edit(entry, { attendance: "absent", absenceReasonCode: absentCode, absenceReason: absentReason.trim() || null, signIn: null, signOut: null });
    setAbsentFor(null);
    setAbsentReason("");
    setAbsentCode("");
  }

  const times = session ? shiftTimesIn(session, viewerTimeZone()) : null;
  const viewerZone = times?.converted ? zoneAbbreviation(times.start ?? new Date(), viewerTimeZone()) : null;
  const staffIds = session ? [...new Set([session.leadEmployeeId, ...session.employeeIds])].filter(Boolean) : [];
  const clientIn = !!session && session.roster.some((entry) => {
    const mark = draft[entry.clientId];
    const cur = effective(entry, mark);
    const state = clientState(cur, entry, mark);
    return state === "in" || (state === "none" && ["attended", "late", "left_early"].includes(cur.attendance));
  });
  const canStartTrip = !completed && viewerIsLead && clientIn;
  const tripDisabledReason = completed
    ? "Outing is completed"
    : session && !viewerIsLead
      ? "Only the lead can start a trip"
      : "Sign in a client to start a trip";

  useEffect(() => {
    onHeader({
      title: session?.location?.name || label,
      description: (
        <div className="mt-1.5 flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous day" className={cn(BUTTON, "h-8 w-8 px-0")} onClick={() => changeDate(addDays(date, -1))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
            <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} className={cn(FIELD, "h-8 w-auto text-[13px]")} />
            <button type="button" aria-label="Next day" className={cn(BUTTON, "h-8 w-8 px-0")} onClick={() => changeDate(addDays(date, 1))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
          </div>
          {!sessions && !error && (
            <div aria-hidden="true" className="flex flex-wrap gap-1.5">
              {["w-28", "w-24", "w-14", "w-32"].map((w) => <Skeleton key={w} className={cn("h-6 rounded-full motion-reduce:animate-none dark:bg-white/10", w)} />)}
            </div>
          )}
          {session && times && (
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="neutral" label={`${times.startLabel} – ${times.endLabel}${viewerZone ? ` ${viewerZone}` : ""}`} />
              <StatusPill tone="neutral" label={`Group · ${plural(session.roster.length, "client")}${guests.length ? ` · ${plural(guests.length, "guest")}` : ""}`} />
              <StatusPill tone="neutral" label={`${staffIds.length} staff`} />
              <StatusPill tone="neutral" label={label} />
              {viewerZone && <StatusPill tone="neutral" label={`Times in ${viewerZone}`} />}
            </div>
          )}
        </div>
      ),
      canTrip: canStartTrip,
      tripDisabledReason,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, sessions, error, date, changeDate, guests.length, label, onHeader, canStartTrip, tripDisabledReason, viewerZone]);
  useEffect(() => () => onHeader(null), [onHeader]);

  // The footer lives in the panel shell; keep it in step with this body's state.
  const footer = useMemo(() => (
    <div className="flex items-center justify-between gap-3">
      <p className={SUB}>{changes ? plural(changes, "unsaved change") : "No changes yet"}</p>
      <div className="flex gap-2">
        {dirty && <button type="button" className={cn(BUTTON, "h-10")} disabled={saving} onClick={undo}>Undo changes</button>}
        {canEditClients && <button type="button" className={PRIMARY} disabled={!session || !dirty || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save attendance"}</button>}
        {viewerIsLead && !completed && (
          <button type="button" className={PRIMARY} disabled={!session?.readyToComplete || dirty || completing}
            title={dirty ? "Save attendance first" : session?.readyToComplete ? undefined : "Sign out the lead, present clients, and any signed-in support staff first"} onClick={() => void complete()}>
            {completing ? "Completing…" : "Complete shift"}
          </button>
        )}
      </div>
    </div>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [dirty, saving, session, draft, guestDraft, changes, completing, viewerIsLead, completed]);
  useEffect(() => { onFooter(footer); }, [footer, onFooter]);
  useEffect(() => () => onFooter(null), [onFooter]);

  const onOuting = (m: Movement | null): m is Movement => !!m && !!session
    && (m.sessionId ? m.sessionId === session.id : m.clients.some((c) => session.roster.some((r) => r.clientId === c.clientId)));
  const staffMarks = session?.staffAttendance ?? {};
  // Each staff member signs only themselves: their hours feed payroll.
  const canSignStaff = (employeeId: string) => !completed && viewerIds.includes(employeeId);
  const perStaff = session?.shiftModel === "perStaff";
  const openClients = canEditClients ? session?.roster.filter((r) => (perStaff || r.shiftId) && r.attendance !== "absent") ?? [] : [];
  const clientsToIn = openClients.filter((r) => !(perStaff ? r.signIn : r.shift?.clockedInAt)).length;
  const clientsToOut = openClients.filter((r) => (perStaff ? r.signIn && !r.signOut : r.shift?.clockedInAt && !r.shift?.clockedOutAt)).length;
  const staffToIn = staffIds.filter((id) => canSignStaff(id) && !staffMarks[id]?.signIn);
  const staffToOut = staffIds.filter((id) => canSignStaff(id) && staffMarks[id]?.signIn && !staffMarks[id]?.signOut);
  const anyoneIn = !!session?.roster.some((r) => (perStaff ? r.signIn : r.shift?.clockedInAt)) || staffIds.some((id) => staffMarks[id]?.signIn);
  const toIn = clientsToIn + staffToIn.length;
  // Support staff only ever sign themselves, so their button says just that.
  const action: SignAction | null = !viewerIsLead
    ? staffToIn.length ? { label: "Sign in", direction: "in" } : staffToOut.length ? { label: "Sign out", direction: "out" } : null
    : toIn ? { label: anyoneIn ? `Sign in the other ${toIn}` : "Sign everyone in", direction: "in" }
    : clientsToOut + staffToOut.length ? { label: "Sign out everyone", direction: "out" } : null;

  async function signStaff(rows: CiStaffMarkInput[]) {
    if (!session) return false;
    setClocking(true);
    try {
      const updated = await ciApi.saveAttendance(session.id, [], undefined, rows);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      return true;
    } catch (err) {
      toast({ title: "Staff times not saved", description: apiErrorMessage(err, "Please try again."), variant: "destructive" });
      return false;
    } finally {
      setClocking(false);
    }
  }

  /** Staff the viewer may sign, then the clients' own shifts. */
  async function signEveryone(direction: "in" | "out") {
    const now = outingNow();
    const rows: CiStaffMarkInput[] = direction === "in"
      ? staffToIn.map((id) => ({ employeeId: id, signIn: now, signOut: null }))
      : staffToOut.map((id) => {
        const signIn = staffMarks[id]!.signIn!;
        return { employeeId: id, signIn, signOut: now < signIn ? signIn : now };
      });
    if (rows.length && !(await signStaff(rows))) return;
    if (direction === "in" ? clientsToIn : clientsToOut) {
      await clockAll(direction, rows.length);
    } else if (rows.length) {
      const verb = direction === "in" ? "Signed in" : "Signed out";
      toast({ title: rows.length === 1 ? verb : `${verb} ${rows.length} staff` });
    }
  }

  return (
    <div className={PANEL_BODY}>
      {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
      {!sessions && !error && <OutingSkeleton />}
      {!error && sessions && sessions.length === 0 && (
        <p className={`rounded-[12px] border border-[#e8edef] px-4 py-6 text-center dark:border-white/10 ${SUB}`}>You have no {label.toLowerCase()} outings on {formatCivilDate(date)}.</p>
      )}

      {sessions && sessions.length > 1 && (
        <div role="tablist" aria-label="Outings" className="flex flex-wrap gap-2">
          {sessions.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={s.id === sessionId} onClick={() => selectSession(s.id)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-[13px] font-medium ${s.id === sessionId ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] text-[#10141a] dark:border-white/10 dark:text-[#f4f6f7]"}`}>
              {shiftTimesIn(s, viewerTimeZone()).startLabel} · {s.location?.name || "No place"}
            </button>
          ))}
        </div>
      )}

      {session && times && (
        <>
          <Progress session={session} states={session.roster.map((entry) => clientState(effective(entry, draft[entry.clientId]), entry, draft[entry.clientId]))} staffStates={staffIds.map((id) => staffState(staffMarks[id]))}
            startLabel={times.startLabel} zoneLabel={viewerZone} busy={clocking} action={completed ? null : action} onAction={(direction) => void signEveryone(direction)} />
          {onOuting(live.trip) ? (
            <LiveTripCard trip={live.trip} now={now} position={live.position} path={live.path} gpsNote={live.gpsNote} onOpen={tripPanel.open} />
          ) : onOuting(live.ended) ? (
            <TripReportCard trip={live.ended} completed={completed} canAnother={canStartTrip} disabledReason={tripDisabledReason} onAnother={() => { setLiveTrip({ ended: null }); tripPanel.open(); }} />
          ) : null}

          <StaffTable session={session} ids={staffIds} viewerIds={viewerIds} busy={clocking} canSign={canSignStaff} onSign={(row) => void signStaff([row])} />

          <section aria-labelledby="ci-clients" className="flex flex-col gap-2">
            <h3 id="ci-clients" className={SECTION}>Clients · {session.roster.length}</h3>
            <div className={TABLE}>
              <div role="table" aria-label="Clients">
                <div role="row" className={HEAD}>
                  <span role="columnheader">Client</span><span role="columnheader">Status</span><span role="columnheader">Sign in</span><span role="columnheader">Sign out</span><span role="columnheader"><span className="sr-only">Action</span></span>
                </div>
                {session.roster.map((entry) => {
                  const mark = draft[entry.clientId];
                  const cur = effective(entry, mark);
                  const state = clientState(cur, entry, mark);
                  const absent = state === "absent";
                  const name = `Client ${entry.clientRef}`;
                  const lockIn = isLockIn(entry);
                  const lockOut = isLockOut(entry);
                  const nonEvv = perStaff || !entry.shift || entry.shift.signInMethod === "attendance";
                  const canUndoIn = !lockIn && nonEvv;
                  const canUndoOut = !lockOut && nonEvv;
                  const signIn = !lockIn && mark?.signIn !== undefined ? toDeviceClock(session.date, mark.signIn) : deviceClock(entry.shift?.clockedInAt) || toDeviceClock(session.date, cur.signIn);
                  const signOut = !lockOut && mark?.signOut !== undefined ? toDeviceClock(session.date, mark.signOut) : deviceClock(entry.shift?.clockedOutAt) || toDeviceClock(session.date, cur.signOut);
                  return [
                    <div key={entry.clientId} role="row" className={ROW}>
                      <div role="cell" className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className={AVATAR}>{entry.clientRef.slice(0, 2)}</span>
                        <span className="min-w-0">
                          <span className={cn(TITLE, "block truncate")}>{name}</span>
                          {absent && <span className={cn(SUB, "block truncate text-[12px]")}>{absenceReasonLabel(cur)}</span>}
                          {mark && <span className="block text-[12px] text-[#a15c00] dark:text-[#f7c46b]">Not saved</span>}
                        </span>
                      </div>
                      <div role="cell" className="justify-self-end sm:justify-self-start"><StatusPill {...STATES[state]} /></div>
                      <TimeCell label="Sign in" who={name} value={absent ? null : signIn} locked={lockIn} />
                      <TimeCell label="Sign out" who={name} value={absent ? null : signOut} locked={lockOut} />
                      <div role="cell" className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:col-span-1 sm:justify-end">
                        {completed && <OutingNote entry={entry} absent={absent} lead={viewerIsLead} starting={startingShift === entry.noteShiftId}
                          onOpen={(shiftId) => void openNote({ shiftId, noteType: CI_PROGRAMS[session.program].notesType, activityLogId: null })} />}
                        {canEditClients && (
                          state === "none" ? (
                            <>
                              {(perStaff || (!!entry.shiftId && entry.attendance !== "absent")) ? (
                                <button type="button" disabled={clocking || saving} aria-label={`Sign in ${name}`} className={cn(LINK, LINK_OK)}
                                  onClick={() => void clockClients([entry], "in")}>
                                  Sign in
                                </button>
                              ) : !perStaff && !!entry.shiftId && entry.attendance === "absent" ? (
                                <span className={cn(SUB, "text-[12px]")}>Save to sign in</span>
                              ) : null}
                              {absentFor !== entry.clientId && (
                                <button type="button" disabled={clocking || saving} className={cn(LINK, LINK_BAD)}
                                  onClick={() => { setAbsentFor(entry.clientId); setAbsentReason(""); setAbsentCode(""); }}>
                                  Did not attend
                                </button>
                              )}
                            </>
                          ) : state === "in" ? (
                            <>
                              <button type="button" disabled={clocking || saving} aria-label={`Sign out ${name}`} className={cn(LINK, LINK_OK)}
                                onClick={() => void clockClients([entry], "out")}>
                                Sign out
                              </button>
                              {canUndoIn && (
                                <button type="button" disabled={clocking || saving} aria-label={`Undo sign-in for ${name}`} className={cn(LINK, LINK_BAD)}
                                  onClick={() => void undoClientSignIn(entry)}>
                                  Undo sign-in
                                </button>
                              )}
                            </>
                          ) : state === "out" ? (
                            canUndoOut && (
                              <button type="button" disabled={clocking || saving} aria-label={`Undo sign-out for ${name}`} className={cn(LINK, LINK_BAD)}
                                onClick={() => void undoClientSignOut(entry)}>
                                Undo sign-out
                              </button>
                            )
                          ) : (
                            <button type="button" disabled={clocking || saving} className={cn(LINK, LINK_OK)}
                              onClick={() => markPresent(entry)}>
                              Mark present
                            </button>
                          )
                        )}
                      </div>
                    </div>,
                    absentFor === entry.clientId && (
                      <div key={`${entry.clientId}-reason`} role="row" className="border-t border-[#e8edef] bg-[#f5f8f8] px-3 py-3 sm:px-4 dark:border-white/10 dark:bg-white/5">
                        <div role="cell" className="flex flex-col gap-2">
                          <fieldset>
                            <legend className="mb-1.5 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Why didn't {name} attend?</legend>
                            <div className="flex flex-wrap gap-1.5">
                              {ABSENCE_REASONS.map((r) => (
                                <label key={r.value} className={`cursor-pointer rounded-full border px-3 py-1 text-[13px] ${absentCode === r.value ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] bg-white text-[#10141a] dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7]"}`}>
                                  <input type="radio" className="sr-only" name={`absent-${entry.clientId}`} checked={absentCode === r.value} onChange={() => setAbsentCode(r.value)} />{r.label}
                                </label>
                              ))}
                            </div>
                          </fieldset>
                          <div className="flex flex-wrap items-end gap-2">
                            <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                              {absentCode === "other" ? "Reason" : "Note (optional)"}
                              <input value={absentReason} maxLength={300} onChange={(e) => setAbsentReason(e.target.value)} className={`${FIELD} px-3`} />
                            </label>
                            <button type="button" className={cn(BUTTON, "h-10")} onClick={() => setAbsentFor(null)}>Cancel</button>
                            <button type="button" className={PRIMARY} disabled={clocking || saving || !absentCode || (absentCode === "other" && !absentReason.trim())} onClick={confirmAbsent}>Mark did not attend</button>
                          </div>
                        </div>
                      </div>
                    ),
                  ];
                })}
                {guests.map((guest) => (
                  <div key={guest.id} role="row" className={ROW}>
                    <div role="cell" className="flex min-w-0 items-center gap-2.5">
                      <span aria-hidden="true" className={cn(AVATAR, "border border-dashed border-[#c5d0d4] bg-transparent dark:border-white/20 dark:bg-transparent")}>{guest.name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0">
                        <span className={cn(TITLE, "block truncate")}>{guest.name}</span>
                        <span className={cn(SUB, "block text-[12px]")}>Guest</span>
                      </span>
                    </div>
                    <div role="cell" className="justify-self-end sm:justify-self-start">
                      <StatusPill {...(guest.present ? STATES[guest.signOut ? "out" : "in"] : { label: "Not here", tone: "neutral" as Tone })} />
                    </div>
                    <TimeCell label="Sign in" who={guest.name} value={guest.present ? toDeviceClock(session.date, guest.signIn) : null}
                      onChange={canEditClients ? (v) => editGuest(guest.id, { signIn: toOutingClock(session.date, v) }) : undefined} />
                    <TimeCell label="Sign out" who={guest.name} value={guest.present ? toDeviceClock(session.date, guest.signOut) : null}
                      onChange={canEditClients ? (v) => editGuest(guest.id, { signOut: toOutingClock(session.date, v) }) : undefined} />
                    {canEditClients && <div role="cell" className="col-span-2 flex gap-4 sm:col-span-1 sm:justify-end">
                      <button type="button" className={cn(LINK, LINK_OK)}
                        onClick={() => editGuest(guest.id, guest.present ? { present: false, signIn: null, signOut: null } : { present: true, signIn: outingNow() })}>
                        {guest.present ? "Not here" : "Mark here"}
                      </button>
                      <button type="button" aria-label={`Remove guest ${guest.name}`} className={cn(LINK, LINK_BAD)}
                        onClick={() => setGuestDraft(guests.filter((g) => g.id !== guest.id))}>Remove</button>
                    </div>}
                  </div>
                ))}
              </div>
              {!canEditClients ? null : guests.length < MAX_GUESTS ? (
                <form className="flex flex-wrap items-center gap-2 border-t border-[#e8edef] px-3 py-2.5 sm:px-4 dark:border-white/10" onSubmit={(e) => { e.preventDefault(); addGuest(); }}>
                  <Plus aria-hidden="true" className="h-4 w-4 shrink-0 text-[#007679] dark:text-[#7fe0e2]" />
                  <input aria-label="Guest name" placeholder="Add a guest" value={guestName} maxLength={80} onChange={(e) => setGuestName(e.target.value)} className={cn(FIELD, "h-9 min-w-0 flex-1 px-3")} />
                  <button type="submit" className={BUTTON} disabled={!guestName.trim()}>Add guest</button>
                  <span className={cn(SUB, "w-full text-[12px] sm:w-auto")}>Counts toward group size only</span>
                </form>
              ) : <p className={cn(SUB, "border-t border-[#e8edef] px-4 py-2.5 dark:border-white/10")}>An outing can have up to {MAX_GUESTS} guests.</p>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

const NOTE_ACTION: Record<string, string> = { missing: "Write note", not_due: "Write note", draft: "Continue note", needs_correction: "Correct note" };

/** A completed outing's note status for one client; the lead also gets the button to write it. */
function OutingNote({ entry, absent, lead, starting, onOpen }: {
  entry: CiRosterEntry; absent: boolean; lead: boolean; starting: boolean; onOpen: (shiftId: string) => void;
}) {
  if (absent) return <span className={cn(SUB, "text-[12px]")}>Not needed</span>;
  const state = entry.noteState ?? "missing";
  const note = CI_NOTE_LABEL[state] ?? { label: state, tone: "neutral" as const };
  const action = NOTE_ACTION[state];
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:justify-end">
      <StatusPill label={note.label} tone={note.tone} />
      {lead && action && entry.noteShiftId && (
        <button type="button" className={cn(LINK, LINK_OK)} disabled={starting} onClick={() => onOpen(entry.noteShiftId!)}
          aria-label={`${action} for Client ${entry.clientRef}`}>
          {starting ? "Opening…" : action}
        </button>
      )}
    </span>
  );
}

function TimeCell({ label, who, value, locked, onChange }: { label: string; who: string; value: string | null; locked?: boolean; onChange?: (value: string) => void }) {
  return (
    <div role="cell">
      <span className="mb-1 block text-[11px] font-semibold text-[#5d6b73] sm:hidden dark:text-[#9aa4a8]">{label}</span>
      {value === null || (!onChange && !value)
        ? <span className={cn(SUB, "block")}>—</span>
        : !onChange
        ? <span title={locked ? "Correct EVV times with a manual timesheet" : undefined} className={cn(TITLE, "block font-medium tabular-nums")}>{formatClock(value)}{locked && <span className="sr-only">. Correct EVV times with a manual timesheet</span>}</span>
        : <input type="time" aria-label={`${label} time for ${who}`} className={cn(FIELD, "h-9 tabular-nums")} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

type StaffState = "none" | "in" | "out";
const staffState = (mark?: CiStaffMark | null): StaffState => (mark?.signOut ? "out" : mark?.signIn ? "in" : "none");
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
type SignAction = { label: string; direction: "in" | "out" };

/** Staff and clients signed in, a bar, and the one action that fits where the group is. */
function Progress({ session, states, staffStates, startLabel, zoneLabel, busy, action, onAction }: {
  session: CiSession;
  states: ClientState[];
  staffStates: StaffState[];
  startLabel: string;
  zoneLabel: string | null;
  busy: boolean;
  action: SignAction | null;
  onAction: (direction: "in" | "out") => void;
}) {
  const absent = states.filter((s) => s === "absent").length;
  const present = states.length - absent + staffStates.length;
  const signedIn = states.filter((s) => s === "in" || s === "out").length + staffStates.filter((s) => s !== "none").length;
  const everyoneOut = present > 0 && states.every((s) => s === "absent" || s === "out") && staffStates.every((s) => s === "out");
  const status: { label: string; tone: Tone } = session.status === "completed" ? { label: "Completed", tone: "green" }
    : signedIn === 0 ? { label: "Upcoming", tone: "amber" } : { label: "In progress", tone: "blue" };
  const sub = absent ? `${absent} did not attend` : everyoneOut ? "Everyone signed out" : present && signedIn === present ? "Everyone signed in" : `Starts at ${startLabel}`;
  return (
    <section aria-label="Progress" className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={TITLE}>{signedIn} of {present} signed in</p>
          <p className={SUB}>{sub}</p>
        </div>
        <StatusPill {...status} />
      </div>
      <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#dfe6e8] dark:bg-white/10">
        <div className="h-full rounded-full bg-[#007679] dark:bg-[#7fe0e2]" style={{ width: `${present ? Math.round((signedIn / present) * 100) : 0}%` }} />
      </div>
      {session.notes && <p className="mt-2 text-[13px] text-[#2a3138] dark:text-[#c9d1d4]">{session.notes}</p>}
      {session.status === "completed" && session.completedAt && (
        <p className="mt-2 text-[13px] text-[#2a3138] dark:text-[#c9d1d4]">
          Completed at {formatClock(hhmm(new Date(session.completedAt), viewerTimeZone()))}{zoneLabel ? ` ${zoneAbbreviation(new Date(session.completedAt), viewerTimeZone())}` : ""}. Attendance is locked.
        </p>
      )}
      <button type="button" className={cn(PRIMARY, "mt-3 w-full")} disabled={busy || !action} onClick={() => action && onAction(action.direction)}>
        {busy ? "Working…" : action?.label ?? (everyoneOut ? "Everyone signed out" : "Sign everyone in")}
      </button>
    </section>
  );
}

/** Lead and supporting staff. Each signs only themselves in or out. */
function StaffTable({ session, ids, viewerIds, busy, canSign, onSign }: {
  session: CiSession;
  ids: string[];
  viewerIds: string[];
  busy: boolean;
  canSign: (employeeId: string) => boolean;
  onSign: (row: CiStaffMarkInput) => void;
}) {
  return (
    <section aria-labelledby="ci-staff" className="flex flex-col gap-2">
      <h3 id="ci-staff" className={SECTION}>Staff · {ids.length}</h3>
      <div className={TABLE}>
        <div role="table" aria-label="Staff">
          <div role="row" className={HEAD}>
            <span role="columnheader">Staff</span><span role="columnheader">Status</span><span role="columnheader">Sign in</span><span role="columnheader">Sign out</span><span role="columnheader"><span className="sr-only">Action</span></span>
          </div>
          {ids.map((id) => {
            const you = viewerIds.includes(id);
            const lead = id === session.leadEmployeeId;
            const mark = session.staffAttendance?.[id] ?? null;
            const state = staffState(mark);
            const name = session.staffNames?.[id] || "Staff member";
            const label = state === "none" ? "Sign in" : state === "in" ? "Sign out" : "Undo sign-out";
            // The time is read on the tap, not when the row was drawn.
            const row = (): CiStaffMarkInput => {
              const now = outingNow();
              if (state === "none") return { employeeId: id, signIn: now, signOut: null };
              if (state === "in") return { employeeId: id, signIn: mark!.signIn, signOut: now < mark!.signIn! ? mark!.signIn : now };
              return { employeeId: id, signIn: mark!.signIn, signOut: null };
            };
            return (
              <div key={id} role="row" className={ROW}>
                <div role="cell" className="flex min-w-0 items-center gap-2.5">
                  <span aria-hidden="true" className={AVATAR}>{session.staffNames?.[id] ? initials(name) : <UserRound className="h-4 w-4" />}</span>
                  <span className="min-w-0">
                    <span className={cn(TITLE, "block truncate")} title={name}>{name}</span>
                    <span className={cn(SUB, "mt-0.5 flex items-center gap-1.5 text-[12px]")}>
                      <span className={cn(TAG, lead ? "bg-[#003839] text-white dark:bg-[#00a3a7] dark:text-[#06292a]" : "bg-[#eef1f2] text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]")}>{lead ? "Lead" : "Support"}</span>
                      {you && <span>You</span>}
                    </span>
                  </span>
                </div>
                <div role="cell" className="justify-self-end sm:justify-self-start"><StatusPill {...STATES[state]} /></div>
                <TimeCell label="Sign in" who={name} value={toDeviceClock(session.date, mark?.signIn)} />
                <TimeCell label="Sign out" who={name} value={toDeviceClock(session.date, mark?.signOut)} />
                <div role="cell" className="col-span-2 sm:col-span-1 sm:text-right">
                  {canSign(id) && (
                    <button type="button" disabled={busy} className={cn(LINK, state === "out" ? LINK_BAD : LINK_OK)} onClick={() => onSign(row())}>{label}</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[10px] bg-white px-3 py-2 dark:bg-[#1b232b]">
      <p className="text-[18px] font-semibold leading-tight text-[#10141a] tabular-nums dark:text-[#f4f6f7]">{value}</p>
      <p className={cn(SUB, "text-[12px]")}>{label}</p>
    </div>
  );
}

const BONE = "motion-reduce:animate-none dark:bg-white/10";

function TableSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className={cn("h-3.5 w-20", BONE)} />
      <div className={TABLE}>
        <div className={cn(HEAD, "py-3")}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className={cn("h-3 w-14", BONE)} />)}</div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={ROW}>
            <div className="flex items-center gap-2.5"><Skeleton className={cn("h-8 w-8 shrink-0 rounded-full", BONE)} /><Skeleton className={cn("h-4 w-28", BONE)} /></div>
            <Skeleton className={cn("h-6 w-20 justify-self-end rounded-full sm:justify-self-start", BONE)} />
            <Skeleton className={cn("h-9 w-full", BONE)} />
            <Skeleton className={cn("h-9 w-full", BONE)} />
            <Skeleton className={cn("col-span-2 h-4 w-20 sm:col-span-1 sm:justify-self-end", BONE)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Placeholder in the shape of an outing: outing tabs, the progress card and the Staff and Clients tables. */
function OutingSkeleton() {
  return (
    <div role="status" aria-label="Loading outings" className="flex flex-col gap-4">
      <div className="flex gap-2">{["w-40", "w-36"].map((w) => <Skeleton key={w} className={cn("h-8 rounded-full", w, BONE)} />)}</div>
      <div className={cn(CARD, "flex flex-col gap-3")}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-2"><Skeleton className={cn("h-4 w-28", BONE)} /><Skeleton className={cn("h-3.5 w-24", BONE)} /></div>
          <Skeleton className={cn("h-6 w-20 rounded-full", BONE)} />
        </div>
        <Skeleton className={cn("h-1.5 w-full rounded-full", BONE)} />
        <Skeleton className={cn("h-10 w-full", BONE)} />
      </div>
      <TableSkeleton rows={1} />
      <TableSkeleton rows={2} />
      <span className="sr-only">Loading outings…</span>
    </div>
  );
}

const tripLine = (trip: Movement) => [trip.purposeLabel, trip.destination?.name].filter(Boolean).join(" · ");

/** The running trip on the trip panel's live map; Pause, End trip and Drop off stay in that panel. */
function LiveTripCard({ trip, now, position: at, path, gpsNote, onOpen }: {
  trip: Movement;
  now: number;
  position: { lat: number; lng: number } | null;
  path: { lat: number; lng: number }[];
  gpsNote: string | null;
  onOpen: () => void;
}) {
  const paused = trip.status === "paused";
  const onTrip = trip.clients.filter((c) => !c.droppedOffAt).length;
  return (
    <section aria-label="Trip" className={CARD}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#007679] text-white dark:bg-[#7fe0e2] dark:text-[#06292a]"><Navigation className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className={TITLE}>{paused ? "Trip paused" : "Trip in progress"}</p>
          <p className={cn(SUB, "truncate")}>{[tripLine(trip), `${plural(onTrip, "client")} on the trip`].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" className={BUTTON} onClick={onOpen}>Open trip</button>
      </div>
      <MileageMap position={at} path={path} live={!paused} locationNote={gpsNote} className="mt-3 h-[170px] overflow-hidden rounded-[12px]" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Tile value={formatDurationMinutes(minutesSince(trip.startedAt, now))} label="Time" />
        <Tile value={formatMiles(trip.distanceMeters)} label="Distance" />
      </div>
    </section>
  );
}

function TripReportCard({ trip, completed, canAnother, disabledReason, onAnother }: {
  trip: Movement;
  completed: boolean;
  canAnother: boolean;
  disabledReason?: string;
  onAnother: () => void;
}) {
  const ended = trip.endedAt ? new Date(trip.endedAt).getTime() : Date.now();
  return (
    <section aria-label="Trip report" className={CARD}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e6f6ed] text-[15px] font-bold text-[#16924f] dark:bg-[#20a35c]/15 dark:text-[#7fd6a3]">✓</span>
        <div className="min-w-0 flex-1">
          <p className={TITLE}>Trip ended</p>
          <p className={cn(SUB, "truncate")}>{tripLine(trip)}</p>
        </div>
        <StatusPill tone="neutral" label={`${shortTime(new Date(trip.startedAt).getTime())} – ${shortTime(ended)}`} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Tile value={formatDurationMinutes(minutesSince(trip.startedAt, ended))} label="Time" />
        <Tile value={formatMiles(trip.distanceMeters)} label="Distance" />
        <Tile value={String(trip.clients.length)} label={trip.clients.length === 1 ? "Client" : "Clients"} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className={SUB}>Report attached to the shift's notes</span>
        {!completed && (
          <button type="button" disabled={!canAnother} title={!canAnother ? disabledReason : undefined}
            className={cn(LINK, LINK_OK, "whitespace-nowrap")} onClick={onAnother}>
            Start another trip
          </button>
        )}
      </div>
    </section>
  );
}

export default CiAttendancePanel;
