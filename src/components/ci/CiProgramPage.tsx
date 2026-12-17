import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import {
  AlertTriangle, ArrowLeft, ArrowRight, Building2, Clock, Download, FileClock, FileText, Loader2, LogIn, LogOut,
  Briefcase, HandHeart, Hammer, Home, MapPin, Search, Settings, UserPlus, UserRound, Users, UserX,
} from "lucide-react";
import { CiOneToOneSheet } from "@/components/ci/CiOneToOneSheet";
import { AgencyTrips } from "@/components/movements/AgencyTrips";
import { AgencyPageHeader, AgencyStatCard } from "@/components/agency/AgencyShell";
import { CiWeeklyLogGrid } from "@/components/ci/CiWeeklyLogGrid";
import { CiAddClientPanel } from "@/components/ci/CiAddClientPanel";
import { CiSettingsDialog } from "@/components/ci/CiSettingsDialog";
import { UserType } from "@/utils/auth/types";
import { useAuth } from "@/utils/auth";
import { useToast } from "@/hooks/use-toast";
import { useEffectiveAgencyMode } from "@/hooks/useEffectiveAgencyMode";
import { cn } from "@/lib/utils";
import { appClockFrom, appClockIn, shiftTimeZone, shiftTimesIn, viewerTimeZone, zoneAbbreviation } from "@/lib/shift-time";
import { Routes } from "@/routes/constants";
import {
  ABSENCE_REASONS, CI_NOTE_LABEL, CI_PROGRAMS, CI_PROGRAM_KEYS, absenceReasonLabel, addDays, apiErrorMessage, ciApi, formatCivilDate, formatClock, listProgramStaff, rosterLabel, todayCivil,
  type CiAbsenceReason, type CiAttendance, type CiAttendanceMark, type CiDashboard, type CiProgram, type CiRosterEntry, type CiSession,
} from "@/lib/api/ci-tracker";

const SubmittedNoteModal = lazy(() => import("@/pages/shared/notes/SubmittedNoteModal"));

const COPY: Record<CiProgram, { title: string; description: string; picker: string; icon: typeof MapPin; history: string; noun: string }> = {
  ci: { title: "Community inclusion", description: "Group outings and community activities. Record who came and for how long.", picker: "Outing", icon: MapPin, history: Routes.agency.communityInclusionHistory, noun: "outing" },
  day: { title: "Day program", description: "Day program attendance. Record who came and for how long.", picker: "Site", icon: Building2, history: Routes.agency.dayProgramHistory, noun: "day program" },
  prevoc: { title: "Prevocational training", description: "Prevocational training attendance, group and one-to-one.", picker: "Session", icon: Hammer, history: Routes.agency.communityInclusionHistory, noun: "session" },
  se: { title: "Supported employment", description: "Supported employment attendance: group outings and one-to-one shifts.", picker: "Group", icon: Briefcase, history: Routes.agency.communityInclusionHistory, noun: "group session" },
  respite: { title: "Respite", description: "Respite attendance. Times come from each client's shift.", picker: "Group", icon: Home, history: Routes.agency.communityInclusionHistory, noun: "group respite" },
  cbs: { title: "Community based supports", description: "Community based supports shifts and who was signed in.", picker: "Session", icon: HandHeart, history: Routes.agency.communityInclusionHistory, noun: "session" },
  is: { title: "Individual supports", description: "Individual supports shifts and who was signed in.", picker: "Session", icon: UserRound, history: Routes.agency.communityInclusionHistory, noun: "session" },
};

const TONE: Record<string, string> = {
  green: "bg-[#e3f6ec] text-[#0f7a43] dark:bg-[#0f3523] dark:text-[#7fe0aa]",
  amber: "bg-[#fff4d6] text-[#8a5a00] dark:bg-[#3d2f0a] dark:text-[#ffd27a]",
  red: "bg-[#fde8e6] text-[#b42318] dark:bg-[#4a1b17] dark:text-[#ffb4a9]",
  neutral: "bg-[#eef1f3] text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]",
};

function Pill({ label, tone }: { label: string; tone: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium", TONE[tone])}>
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

type Draft = Pick<CiAttendanceMark, "attendance" | "signIn" | "signOut" | "absenceReason" | "absenceReasonCode">;
const rosterClock = (date: Date) => date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: shiftTimeZone() });
const mergeAttendance = (entry: CiRosterEntry, draft?: Draft): CiRosterEntry => ({
  ...entry,
  signIn: entry.shift?.clockedInAt ? rosterClock(new Date(entry.shift.clockedInAt)) : entry.signIn,
  signOut: entry.shift?.clockedOutAt ? rosterClock(new Date(entry.shift.clockedOutAt)) : entry.signOut,
  ...draft,
});

const BUTTON = "inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] border border-[#dcdfe2] bg-white px-3.5 text-sm font-medium text-[#10141a] transition-colors hover:bg-[#f4f5f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5";
const PRIMARY = "inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] bg-[#003839] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#00494a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00a3a7] dark:text-[#06292a]";
const SMALL = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#dcdfe2] bg-white px-2.5 text-[13px] font-medium text-[#10141a] hover:bg-[#f4f5f6] disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-[#f4f6f7]";
const TIME = "h-8 w-[104px] rounded-[7px] border border-[#dcdfe2] bg-white px-2 text-[13px] text-[#10141a] dark:border-white/15 dark:bg-[#141b21] dark:text-[#f4f6f7]";
const ROW_LINK = "cursor-pointer text-xs font-medium text-[#0b5c5d] underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 dark:text-[#7fd3d3]";
const safeDomId = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, (ch) => `_${ch.charCodeAt(0).toString(16)}_`);

/**
 * Agency Community inclusion / Day program page (new design): a day's outings, who came
 * and for how long, each client's activity log and goals, and this week's log grid.
 * Outings are scheduled in Shift management (Add schedule → Group outing).
 */
export function CiProgramPage({ program: defaultProgram }: { program: CiProgram }) {
  const idPrefix = useId();
  const mode = useEffectiveAgencyMode();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const agencyId = user?.agencyId || user?.agency?.id || "";
  // Settings are saved by the agency or its office staff (the API allows both).
  const canEditSettings = user?.userType === UserType.AGENCY || user?.userType === UserType.AGENCY_STAFF;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [params, setParams] = useSearchParams();
  // One page for every program's attendance sheet: ?program= switches it.
  const requestedProgram = params.get("program") as CiProgram | null;
  const program: CiProgram = requestedProgram && requestedProgram in CI_PROGRAMS ? requestedProgram : defaultProgram;
  const copy = COPY[program];
  const def = CI_PROGRAMS[program];
  const movementId = params.get("movementId");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? (params.get("date") as string) : todayCivil();
  const weekStartParam = params.get("weekStart");
  const [sessions, setSessions] = useState<CiSession[] | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(params.get("ciSessionId"));
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [absentFor, setAbsentFor] = useState<string | null>(null);
  const [absentReason, setAbsentReason] = useState("");
  const [absentCode, setAbsentCode] = useState<CiAbsenceReason | "">("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [week, setWeek] = useState<CiDashboard | null>(null);
  const [staffNames, setStaffNames] = useState<Map<string, string>>(new Map());
  const [addOpen, setAddOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadRef = useRef(0);
  const weekLoadRef = useRef(0);
  const weekAbortRef = useRef<AbortController | null>(null);

  const load = useCallback(async (options?: { preserveDrafts?: boolean }) => {
    const run = ++loadRef.current;
    setLoadError(null);
    try {
      const list = await ciApi.listSessions({ from: date, to: date, program });
      if (run !== loadRef.current) return;
      const active = list.filter((s) => s.status !== "cancelled");
      setSessions(active);
      setSessionId((current) => (current && active.some((s) => s.id === current) ? current : active[0]?.id ?? null));
      if (!options?.preserveDrafts) setDrafts({});
    } catch (error) {
      if (run === loadRef.current) {
        setSessions([]);
        setLoadError(apiErrorMessage(error, "Couldn't load outings."));
      }
    }
  }, [date, program]);

  const loadWeek = useCallback(async (options?: { clear?: boolean }) => {
    weekAbortRef.current?.abort();
    const run = ++weekLoadRef.current;
    if (!CI_PROGRAMS[program].weeklyLog) {
      weekAbortRef.current = null;
      setWeek(null);
      return;
    }
    if (options?.clear) setWeek(null);
    const controller = new AbortController();
    weekAbortRef.current = controller;
    try {
      const next = await ciApi.dashboard({ weekStart: weekStartParam || date, program }, controller.signal);
      if (run === weekLoadRef.current && !controller.signal.aborted) {
        setWeek(next);
      }
    } catch {
      if (run === weekLoadRef.current && !controller.signal.aborted && options?.clear) {
        setWeek(null);
      }
    }
  }, [date, program, weekStartParam]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void loadWeek({ clear: true });
    return () => { weekAbortRef.current?.abort(); };
  }, [loadWeek]);
  useEffect(() => {
    if (!agencyId) return;
    const controller = new AbortController();
    listProgramStaff(agencyId, controller.signal)
      .then((employees) => setStaffNames(new Map(employees.map((e) => [e.id, e.fullName?.trim() || "Staff member"]))))
      .catch(() => undefined);
    return () => controller.abort();
  }, [agencyId]);

  const session = sessions?.find((s) => s.id === sessionId) ?? null;
  const roster = useMemo(() => {
    const entries = (session?.roster ?? []).map((entry) => mergeAttendance(entry, drafts[entry.clientId]));
    const q = search.trim().toLowerCase();
    return q ? entries.filter((e) => rosterLabel(e).toLowerCase().includes(q)) : entries;
  }, [session, drafts, search]);
  const baseById = useMemo(() => new Map((session?.roster ?? []).map((r) => [r.clientId, r])), [session]);
  const all = useMemo(() => (session?.roster ?? []).map((entry) => mergeAttendance(entry, drafts[entry.clientId])), [session, drafts]);
  const counts = useMemo(() => ({
    expected: all.length,
    signedIn: all.filter((e) => e.attendance !== "absent" && !e.signOut && (!!e.signIn || ["attended", "late", "left_early"].includes(e.attendance))).length,
    signedOut: all.filter((e) => e.attendance !== "absent" && !!e.signOut).length,
    notArrived: all.filter((e) => e.attendance === "scheduled" && !e.signIn && !e.signOut).length,
    absent: all.filter((e) => e.attendance === "absent").length,
  }), [all]);
  const completed = session?.status === "completed";
  const dirty = Object.keys(drafts).length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (mode === "hha" || mode === "sc") return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      void loadWeek();
      // Preserve drafts in case the user starts editing while the visibility reload is in flight.
      if (!dirtyRef.current) void load({ preserveDrafts: true });
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [load, loadWeek, mode]);

  if (mode === "hha" || mode === "sc") return <Navigate to={Routes.agency.dashboard} replace />;

  const setProgram = (next: CiProgram) => {
    if (dirty && !window.confirm("Leave without saving this attendance?")) return;
    const p = new URLSearchParams(params);
    if (next === defaultProgram) p.delete("program"); else p.set("program", next);
    p.delete("ciSessionId");
    p.delete("weekStart");
    setSessionId(null);
    setParams(p, { replace: true });
  };
  const setMovement = (id: string | null) => {
    const p = new URLSearchParams(params);
    if (id) p.set("movementId", id); else p.delete("movementId");
    setParams(p, { replace: true });
  };
  const setDate = (next: string) => {
    if (next === date) return;
    if (dirty && !window.confirm("Leave without saving this attendance?")) return;
    setDrafts({});
    setAbsentFor(null);
    const p = new URLSearchParams(params);
    p.set("date", next);
    p.delete("ciSessionId");
    p.delete("weekStart");
    setParams(p, { replace: true });
  };
  const edit = (clientId: string, patch: Partial<Draft>) => {
    const base = session?.roster.find((r) => r.clientId === clientId);
    if (!base) return;
    setDrafts((prev) => {
      const current = prev[clientId] ?? { attendance: base.attendance, absenceReason: base.absenceReason, absenceReasonCode: base.absenceReasonCode ?? null };
      return { ...prev, [clientId]: { ...current, ...patch } };
    });
  };
  const signIn = (e: CiRosterEntry) => edit(e.clientId, { attendance: "attended", signIn: e.signIn || rosterClock(new Date()), absenceReason: null, absenceReasonCode: null });
  const signOut = (e: CiRosterEntry) => edit(e.clientId, { attendance: e.attendance === "scheduled" ? "attended" : e.attendance, signOut: rosterClock(new Date()) });
  const absentValid = !!absentCode && (absentCode !== "other" || !!absentReason.trim());
  const confirmAbsent = () => {
    if (!absentFor || !absentValid) return;
    edit(absentFor, { attendance: "absent", absenceReasonCode: absentCode || null, absenceReason: absentReason.trim() || null, signIn: null, signOut: null });
    setAbsentFor(null);
    setAbsentReason("");
    setAbsentCode("");
  };

  const save = async () => {
    if (!session || !dirty) return;
    const marks: CiAttendanceMark[] = Object.entries(drafts).map(([clientId, d]) => ({ clientId, attendance: d.attendance as CiAttendance, absenceReason: d.absenceReason, absenceReasonCode: d.absenceReasonCode ?? null, signIn: d.signIn, signOut: d.signOut }));
    setSaving(true);
    try {
      const updated = await ciApi.saveAttendance(session.id, marks);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      setDrafts({});
      toast({ title: "Attendance saved", description: "Each client's shift is now marked Attended or Did not attend." });
      void loadWeek();
    } catch (error) {
      toast({ title: "Couldn't save attendance", description: apiErrorMessage(error, "Try again."), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const complete = async () => {
    if (!session) return;
    setCompleting(true);
    try {
      const updated = await ciApi.completeSession(session.id);
      setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
      toast({ title: "Shift completed", description: "Attendance on this outing is now locked." });
      void loadWeek();
    } catch (error) {
      toast({ title: "Couldn't complete the shift", description: apiErrorMessage(error, "Try again."), variant: "destructive" });
    } finally {
      setCompleting(false);
    }
  };

  const exportWeek = async () => {
    if (!week) return;
    try {
      const blob = await ciApi.exportCsv({ from: week.weekStart, to: week.weekEnd, program });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${program === "ci" ? "community-inclusion" : program === "day" ? "day-program" : program}-${week.weekStart}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast({ title: "Export failed", description: apiErrorMessage(error, "Try again."), variant: "destructive" });
    }
  };

  const leadName = session ? staffNames.get(session.leadEmployeeId) || "Lead staff" : "";
  const staffIds = session ? [...new Set([session.leadEmployeeId, ...session.employeeIds])].filter(Boolean) : [];
  const staffCount = staffIds.length;
  // Outing times are stored in Eastern time; show them on the viewer's clock, like Trips.
  const viewerZone = viewerTimeZone();
  const times = session ? shiftTimesIn(session, viewerZone) : null;
  const zoneName = zoneAbbreviation(times?.start ?? new Date(), viewerZone);
  const showClock = (clock?: string | null) => formatClock((session && appClockIn(session.date, clock, viewerZone)) || clock);
  const isoClock = (iso: string) => formatClock(new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: viewerZone }));
  // Each staff member's own sign-in state (display only: support staff never block Complete).
  const staffStatus = (id: string) => {
    const mark = session?.staffAttendance?.[id];
    const shift = session?.staffShiftClock?.[id];
    if (mark?.signOut) return { label: `Signed out ${showClock(mark.signOut)}`, tone: "green" };
    if (shift?.clockedOutAt) return { label: `Signed out ${isoClock(shift.clockedOutAt)}`, tone: "green" };
    if (mark?.signIn) return { label: `Signed in ${showClock(mark.signIn)}`, tone: "neutral" };
    if (shift?.clockedInAt) return { label: `Signed in ${isoClock(shift.clockedInAt)}`, tone: "neutral" };
    return completed ? { label: "Did not sign in", tone: "neutral" } : { label: "Not arrived", tone: "amber" };
  };

  return (
    <div className="flex flex-col gap-5 px-4 py-2 sm:px-6">
      {canEditSettings && <CiSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => { void loadWeek(); }} />}
      <AgencyPageHeader
        icon={copy.icon}
        title={copy.title}
        description={copy.description}
        actions={
          <>
            {canEditSettings && (
              <button type="button" className={BUTTON} onClick={() => setSettingsOpen(true)}><Settings aria-hidden="true" className="h-4 w-4" />Settings</button>
            )}
            <button type="button" className={BUTTON} onClick={() => navigate(copy.history)}><FileClock aria-hidden="true" className="h-4 w-4" />History</button>
            {def.groupOuting && <button type="button" className={BUTTON} disabled={!session || session.status === "completed"} title={session?.status === "completed" ? "A completed outing can't take more attendees" : undefined} onClick={() => setAddOpen(true)}><UserPlus aria-hidden="true" className="h-4 w-4" />Add attendee</button>}
            {def.groupOuting && <button type="button" className={PRIMARY} disabled={!dirty || saving || session?.status === "completed"} title={session?.status === "completed" ? "Attendance is locked once the shift is completed" : undefined} onClick={save}>
              {saving && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}Save attendance
            </button>}
            {def.groupOuting && session && session.status !== "completed" && (
              <button type="button" className={PRIMARY} disabled={!session.readyToComplete || dirty || completing}
                title={dirty ? "Save attendance first" : session.readyToComplete ? undefined : "Sign out the lead, present clients, and any signed-in support staff first"} onClick={complete}>
                {completing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}Complete shift
              </button>
            )}
          </>
        }
      />

      <div role="tablist" aria-label="Program" className="flex flex-wrap gap-2">
        {CI_PROGRAM_KEYS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={key === program} onClick={() => setProgram(key)}
            className={cn("cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium",
              key === program ? "border-[#003839] bg-[#003839] text-white dark:border-[#00a3a7] dark:bg-[#00a3a7] dark:text-[#06292a]" : "border-[#dcdfe2] text-[#10141a] hover:bg-[#f4f5f6] dark:border-white/15 dark:text-[#f4f6f7]")}>
            {CI_PROGRAMS[key].label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" aria-label="Previous day" className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#dcdfe2] hover:bg-[#f4f5f6] dark:border-white/15" onClick={() => setDate(addDays(date, -1))}><ArrowLeft aria-hidden="true" className="h-4 w-4" /></button>
        <h2 className="text-xl font-medium text-[#10141a] dark:text-[#f4f6f7]">{formatCivilDate(date)}</h2>
        <button type="button" aria-label="Next day" className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#dcdfe2] hover:bg-[#f4f5f6] dark:border-white/15" onClick={() => setDate(addDays(date, 1))}><ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
        <input type="date" aria-label="Pick a date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-9 rounded-[8px] border border-[#dcdfe2] bg-white px-2 text-sm dark:border-white/15 dark:bg-[#141b21]" />
        <div className="ml-auto flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm text-[#5b636b] dark:text-[#9aa4a8]">
            <span>{copy.picker}</span>
            <select
              value={sessionId ?? ""}
              onChange={(e) => {
                const next = e.target.value || null;
                if (next === sessionId) return;
                if (dirty && !window.confirm("Leave without saving this attendance?")) return;
                setSessionId(next);
                setDrafts({});
                setAbsentFor(null);
              }}
              disabled={!sessions?.length}
              className="h-10 min-w-[220px] rounded-[8px] border border-[#dcdfe2] bg-white px-3 text-sm text-[#10141a] dark:border-white/15 dark:bg-[#141b21] dark:text-[#f4f6f7]"
            >
              {!sessions?.length && <option value="">None on this day</option>}
              {sessions?.map((s) => { const t = shiftTimesIn(s, viewerZone); return <option key={s.id} value={s.id}>{s.location?.name || copy.title} · {t.startLabel} {zoneAbbreviation(t.start ?? new Date(), viewerZone)}</option>; })}
            </select>
          </label>
          <label className="relative">
            <span className="sr-only">Search attendee</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a979d]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search attendee" className="h-10 w-[220px] rounded-[8px] border border-[#dcdfe2] bg-white pl-9 pr-3 text-sm dark:border-white/15 dark:bg-[#141b21]" />
          </label>
        </div>
      </div>

      {loadError && <p role="alert" className="rounded-[10px] bg-[#fde8e6] px-4 py-3 text-sm text-[#b42318]">{loadError}</p>}

      {def.groupOuting && (
        <>
      {session ? (
        <div className="rounded-[12px] border border-[#cfe6e6] bg-[#f2f9f9] text-sm text-[#10141a] dark:border-[#1f4d4e] dark:bg-[#0f2a2b] dark:text-[#e6eef0]">
          <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="flex items-start gap-1.5 font-medium"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#0b5c5d]" /><span>{session.location?.name || "No location"}{session.location?.address?.address ? <span className="font-normal text-[#5b636b] dark:text-[#9aa4a8]"> · {session.location.address.address}</span> : null}</span></span>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[#2a3138] dark:text-[#c9d1d4]">
                <span className="flex items-center gap-1.5"><Clock aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />{times?.startLabel} – {times?.endLabel} {zoneName}</span>
                <span className="flex items-center gap-1.5"><UserRound aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />Lead {leadName}</span>
                <span className="flex items-center gap-1.5"><Users aria-hidden="true" className="h-4 w-4 text-[#0b5c5d]" />{session.roster.length} clients{session.guests?.length ? ` · ${session.guests.length} guest${session.guests.length === 1 ? "" : "s"}` : ""} · {staffCount} staff</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5">
              <Link to={`${Routes.agency.scheduling}?date=${session.date}`} className="font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]">Open in Shift management</Link>
              {session.status === "completed" && <Link to={`${Routes.agency.notes}?ciSessionId=${encodeURIComponent(session.id)}`} className="font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]">Notes for this outing</Link>}
            </div>
          </div>
          {(staffIds.length > 0 || session.guests?.length) ? (
            <div className="flex flex-col gap-2 border-t border-[#cfe6e6] px-4 py-2.5 text-[13px] text-[#2a3138] dark:border-[#1f4d4e] dark:text-[#c9d1d4]">
              {staffIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="font-medium text-[#5b636b] dark:text-[#9aa4a8]">Staff</span>
                  {staffIds.map((id) => {
                    const state = staffStatus(id);
                    return (
                      <span key={id} className="inline-flex items-center gap-1.5">
                        {session.staffNames?.[id] || staffNames.get(id) || "Staff member"}{id === session.leadEmployeeId ? " (lead)" : ""}
                        <Pill label={state.label} tone={state.tone} />
                      </span>
                    );
                  })}
                </div>
              )}
              {session.guests?.length ? (
                <div>
                  <span className="font-medium text-[#5b636b] dark:text-[#9aa4a8]">Guests</span> (not clients, no shift or billing): {session.guests.map((g) => `${g.name}${g.present ? (g.signIn ? ` ${showClock(g.signIn)}${g.signOut ? `–${showClock(g.signOut)}` : ""}` : "") : " (not here)"}`).join(", ")}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : sessions && !loadError ? (
        <div className="rounded-[12px] border border-dashed border-[#cfd5d9] px-5 py-6 text-sm text-[#5b636b] dark:border-white/15 dark:text-[#9aa4a8]">
          No {copy.noun} on this day. Schedule one from{" "}
          <Link to={Routes.agency.scheduling} className="font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]">Shift management</Link>{" "}
          with Add schedule → Group outing, so every client gets their own shift and activity log.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AgencyStatCard icon={Users} label="Expected today" value={counts.expected} footnote={`Scheduled for this ${copy.noun}.`} />
        <AgencyStatCard
          icon={LogIn}
          label="Signed in"
          value={counts.signedIn}
          extra={counts.expected ? <span className="ml-2 h-1.5 flex-1 overflow-hidden rounded-full bg-[#dfe3e6]"><span className="block h-full rounded-full bg-[#00b4b8]" style={{ width: `${Math.round((counts.signedIn / counts.expected) * 100)}%` }} /></span> : null}
          footnote="Currently on site."
        />
        <AgencyStatCard icon={LogOut} label="Signed out" value={counts.signedOut} footnote="Left with a time recorded." />
        <AgencyStatCard icon={Clock} label="Not arrived" value={counts.notArrived} extra={counts.notArrived ? <Pill label="Follow up" tone="amber" /> : null} footnote={counts.absent ? `${counts.absent} did not attend.` : "No sign-in yet."} />
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[#e4e7ea] dark:border-white/10">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="bg-[#f7f8f9] text-left text-xs text-[#5b636b] dark:bg-white/5 dark:text-[#9aa4a8]">
                {["Attendee", `Attendance (${zoneName})`, "Staff", "Note", "Goals", ""].map((h, i) => (
                  <th key={i} scope="col" className="px-3 py-2.5 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!session ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#5b636b]">{sessions ? `Pick a day with an ${copy.noun}.` : "Loading…"}</td></tr>
              ) : roster.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#5b636b]">No attendees match.</td></tr>
              ) : roster.map((e) => {
                const baseEntry = baseById.get(e.clientId);
                const absent = e.attendance === "absent";
                const present = ["attended", "late", "left_early"].includes(e.attendance);
                const lockIn = e.shift?.signInMethod !== "attendance" && !!e.shift?.clockedInAt;
                const lockOut = e.shift?.signInMethod !== "attendance" && !!e.shift?.clockedOutAt;
                const signedIn = !!e.signIn;
                const signedOut = !!e.signOut;
                const savedSignedIn = Boolean(baseEntry?.signIn || baseEntry?.shift?.clockedInAt);
                const dnaHintId = `${idPrefix}-dna-hint-${safeDomId(e.clientId)}`;
                const note = e.noteState ? CI_NOTE_LABEL[e.noteState] ?? { label: e.noteState, tone: "neutral" } : null;
                return (
                  <tr key={e.clientId} className={cn("border-t border-[#f0f1f3] dark:border-white/5", drafts[e.clientId] && "bg-[#fbfcf3] dark:bg-white/[0.03]")}>
                    <th scope="row" className="px-3 py-2.5 text-left">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e2f2f2] text-xs font-semibold text-[#0b5c5d]">{rosterLabel(e).split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                        <span>
                          <span className="block font-medium text-[#10141a] dark:text-[#f4f6f7]">{rosterLabel(e)}</span>
                          <span className="block text-xs font-normal text-[#5b636b]">DDD client · {e.serviceCode || def.label}</span>
                          {e.shift?.signInMethod === "attendance" ? <span className="block text-xs font-normal text-[#5b636b]">EVV exempt: client sign-in</span> : null}
                        </span>
                      </span>
                    </th>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-col items-start gap-1.5">
                        {absent ? <span title={absenceReasonLabel(e)}><Pill label="Did not attend" tone="neutral" /></span> :
                          signedOut ? <Pill label="Signed out" tone="green" /> :
                          signedIn || present ? <Pill label={e.attendance === "late" ? "Arrived late" : "On site"} tone="neutral" /> :
                          <Pill label="Not arrived" tone="amber" />}
                        {!absent && (signedIn || !completed) && (
                          <span className="flex flex-wrap items-center gap-1.5 text-[#2a3138] dark:text-[#c9d1d4]">
                            {signedIn ? (
                              lockIn ? <span title="Correct EVV times with a manual timesheet">{showClock(e.signIn)}<span className="sr-only">. Correct EVV times with a manual timesheet</span></span>
                              : completed ? <span>{showClock(e.signIn)}</span>
                              : <input type="time" aria-label={`Sign in time for ${rosterLabel(e)}`} value={appClockIn(session.date, e.signIn, viewerZone) || e.signIn!} onChange={(ev) => { if (ev.target.value) edit(e.clientId, { signIn: appClockFrom(session.date, ev.target.value, viewerZone) ?? ev.target.value, attendance: present ? e.attendance : "attended" }); }} className={TIME} />
                            ) : (
                              <button type="button" className={cn(SMALL, "border-[#9fd6d7] text-[#0b5c5d]")} onClick={() => signIn(e)}><LogIn aria-hidden="true" className="h-3.5 w-3.5" />Sign in</button>
                            )}
                            {signedIn && (
                              <>
                                <span aria-hidden="true" className="text-[#9aa4a8]">–</span>
                                {signedOut ? (
                                  lockOut ? <span title="Correct EVV times with a manual timesheet">{showClock(e.signOut)}<span className="sr-only">. Correct EVV times with a manual timesheet</span></span>
                                  : completed ? <span>{showClock(e.signOut)}</span>
                                  : <input type="time" aria-label={`Sign out time for ${rosterLabel(e)}`} value={appClockIn(session.date, e.signOut, viewerZone) || e.signOut!} onChange={(ev) => { if (ev.target.value) edit(e.clientId, { signOut: appClockFrom(session.date, ev.target.value, viewerZone) ?? ev.target.value, attendance: present ? e.attendance : "attended" }); }} className={TIME} />
                                ) : completed ? <span>—</span> : (
                                  <button type="button" className={SMALL} onClick={() => signOut(e)}><LogOut aria-hidden="true" className="h-3.5 w-3.5" />Sign out</button>
                                )}
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#2a3138] dark:text-[#c9d1d4]">{leadName}</td>
                    <td className="px-3 py-2.5">
                      {absent ? <span className="text-xs text-[#5b636b]">Not needed</span> :
                        !e.shiftId && session?.shiftModel !== "perStaff" ? <Pill label="No shift" tone="red" /> : (
                        <div className="flex flex-col items-start gap-1.5">
                          {note ? <Pill label={note.label} tone={note.tone} /> : <Pill label="Not started" tone="neutral" />}
                          {note && e.noteSubmissionId ? (
                            <button
                              type="button"
                              aria-label={`View note for ${rosterLabel(e)}`}
                              onClick={() => setOpenNoteId(e.noteSubmissionId!)}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]"
                            >
                              <FileText aria-hidden="true" className="h-3.5 w-3.5" />View note
                            </button>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {e.goalsApproved === false ? (
                        canEditSettings ? (
                          <Link
                            to={`${Routes.agency.goalsAndDocuments.index}?clientId=${encodeURIComponent(e.clientId)}`}
                            title="Open this client's forms on Goals & documents"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#8a5a00] underline underline-offset-2 dark:text-[#ffd27a]"
                          >
                            <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />No approved goals
                          </Link>
                        ) : <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8a5a00] dark:text-[#ffd27a]"><AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />No approved goals</span>
                      ) : <span className="text-xs text-[#2a3138] dark:text-[#c9d1d4]">Approved</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!completed && (
                        absent ? (
                          <button type="button" className={ROW_LINK} onClick={() => edit(e.clientId, { attendance: "scheduled", absenceReason: null, absenceReasonCode: null, signIn: null, signOut: null })}>
                            Undo
                          </button>
                        ) : signedOut ? (
                          !lockOut && (
                            <button type="button" className={ROW_LINK} onClick={() => edit(e.clientId, { attendance: present ? e.attendance : "attended", signOut: null })}>
                              Undo sign-out
                            </button>
                          )
                        ) : signedIn ? (
                          !lockIn && (
                            <button type="button" className={ROW_LINK} onClick={() => edit(e.clientId, { attendance: "scheduled", signIn: null, signOut: null })}>
                              Undo sign-in
                            </button>
                          )
                        ) : !present ? (
                          savedSignedIn ? (
                            <span className="inline-flex flex-col items-end gap-0.5">
                              <button type="button" aria-disabled="true" aria-describedby={dnaHintId} className={ROW_LINK} onClick={(ev) => ev.preventDefault()}>
                                Did not attend
                              </button>
                              <span id={dnaHintId} className="text-[11px] text-[#5b636b] dark:text-[#9aa4a8]">
                                Save attendance to clear sign-in first
                              </span>
                            </span>
                          ) : (
                            <button type="button" className={ROW_LINK} onClick={() => { setAbsentFor(e.clientId); setAbsentReason(""); setAbsentCode(""); }}>
                              Did not attend
                            </button>
                          )
                        ) : null
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[#f0f1f3] px-4 py-2.5 text-xs text-[#5b636b] dark:border-white/5 dark:text-[#9aa4a8]">
          Changes stay a draft until you press Save attendance. Saving marks each client's shift Attended or Did not attend{def.weeklyLog ? ", and an attended client's activity log is then due by the end of the week" : ""}.
        </p>
      </div>

      {!completed && absentFor && (
        <div role="group" aria-label="Did not attend" className="flex flex-wrap items-end gap-3 rounded-[12px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
          <fieldset className="flex min-w-[260px] flex-1 flex-col gap-2 text-sm">
            <legend className="mb-1 font-medium"><UserX aria-hidden="true" className="mr-1 inline h-4 w-4" />Why didn't {rosterLabel(session?.roster.find((r) => r.clientId === absentFor) ?? { clientRef: "this client" })} attend?</legend>
            <div className="flex flex-wrap gap-1.5">
              {ABSENCE_REASONS.map((o) => (
                <label key={o.value} className={cn("cursor-pointer rounded-full border px-3 py-1 text-[13px]", absentCode === o.value ? "border-[#003839] bg-[#003839] text-white" : "border-[#dcdfe2] dark:border-white/15")}>
                  <input type="radio" name="outing-absent" className="sr-only" checked={absentCode === o.value} onChange={() => setAbsentCode(o.value)} />{o.label}
                </label>
              ))}
            </div>
            <input value={absentReason} maxLength={300} onChange={(e) => setAbsentReason(e.target.value)} onKeyDown={(e) => e.key === "Enter" && confirmAbsent()} aria-label="Reason" placeholder={absentCode === "other" ? "Reason" : "Note (optional)"} className="h-10 rounded-[8px] border border-[#dcdfe2] px-3 dark:border-white/15 dark:bg-[#141b21]" />
          </fieldset>
          <button type="button" className={BUTTON} onClick={() => setAbsentFor(null)}>Cancel</button>
          <button type="button" className={PRIMARY} disabled={!absentValid} onClick={confirmAbsent}>Mark did not attend</button>
        </div>
      )}

        </>
      )}

      <CiOneToOneSheet program={program} date={date} staffNames={staffNames} canMark={canEditSettings} onChanged={() => { void loadWeek(); }} />
      <AgencyTrips date={date} staffNames={staffNames} openId={movementId} onOpenChange={setMovement} />
      {openNoteId && (
        <Suspense fallback={null}>
          {/* Read-only: approve on the Notes page, which refreshes its own list. */}
          <SubmittedNoteModal isOpen submissionId={openNoteId} readOnly onClose={() => setOpenNoteId(null)} />
        </Suspense>
      )}

      {def.weeklyLog && (
        <>
          <div className="flex justify-end">
            <button type="button" className={BUTTON} disabled={!week} onClick={exportWeek}><Download aria-hidden="true" className="h-4 w-4" />Export week (CSV)</button>
          </div>
          <CiWeeklyLogGrid week={week} notesHref={Routes.agency.notes} />
        </>
      )}

      {session && (
        <CiAddClientPanel
          open={addOpen}
          onOpenChange={setAddOpen}
          session={session}
          agencyId={agencyId}
          onAdded={(updated) => { setSessions((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev); void loadWeek(); }}
        />
      )}
    </div>
  );
}

export default CiProgramPage;
