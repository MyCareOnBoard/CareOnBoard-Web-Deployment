import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, MapPin, Navigation, Users } from "lucide-react";
import { Link } from "react-router";
import { useToast } from "@/hooks/use-toast";
import { clockIn, clockOut } from "@/lib/api/shifts";
import { Routes } from "@/routes/constants";
import { PANEL_BODY, SidePanel } from "@/pages/userPanel/records/RecordsKit";
import {
  ciApi,
  addDays,
  apiErrorMessage,
  formatCivilDate,
  formatClock,
  nowClock,
  todayCivil,
  ATTENDANCE_LABELS,
  ABSENCE_REASONS,
  absenceReasonLabel,
  groupPrograms,
  MAX_GUESTS,
  newGuestId,
  CI_PROGRAMS,
  type CiAbsenceReason,
  type CiAttendanceMark,
  type CiProgram,
  type CiSettings,
  type CiRosterEntry,
  type CiGuest,
  type CiSession,
  type CiWeek,
} from "@/lib/api/ci-tracker";
import { CiWeekList } from "@/components/ci/CiWeeklyLogGrid";
import type { CareView } from "@/components/ci/carePanel";
import { useTripPanel } from "@/components/movements/tripPanel";

const BUTTON = "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#e3e8ea] bg-white px-3 text-[13px] font-semibold text-[#10141a] hover:bg-[#f3f5f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5";
const PRIMARY = "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#003839] px-4 text-[14px] font-semibold text-white hover:bg-[#00494a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00a3a7] dark:text-[#06292a]";
const FIELD = "h-10 w-full rounded-[8px] border border-[#e3e8ea] bg-white px-2 text-[14px] text-[#10141a] disabled:opacity-50 dark:border-white/10 dark:bg-[#141b21] dark:text-[#f4f6f7]";
const SUB = "text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]";

type Draft = Record<string, CiAttendanceMark>;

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

/**
 * Care & support panel for community inclusion and day program, over the current page:
 * take attendance for an outing (clock the group in or out, did not attend) and see how
 * this week's logs stand. Clients appear only by their short reference.
 */
export function CiAttendancePanel({ program, date, view, onClose, onSwitchProgram }: {
  program: CiProgram | null;
  date: string | null;
  view: CareView;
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
  const label = program ? CI_PROGRAMS[program].label : "";
  const requestClose = () => {
    if (dirty && !window.confirm("Close without saving this attendance?")) return;
    setDirty(false);
    onClose();
  };
  return (
    <SidePanel open={program !== null} onOpenChange={(open) => { if (!open) requestClose(); }} busy={busy}
      title={label} description="Clients are shown by reference number only." footer={footer}>
      {program && onSwitchProgram && programs.length > 1 && (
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
      {program && <PanelTabs key={`${program}:${date ?? ""}:${view}`} program={program} initialDate={date ?? todayCivil()} initialView={view} onBusy={setBusy} onDirty={setDirty} onFooter={setFooter} />}
    </SidePanel>
  );
}

function PanelTabs({ program, initialDate, initialView, onBusy, onDirty, onFooter }: {
  program: CiProgram;
  initialDate: string;
  initialView: CareView;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onFooter: (node: ReactNode) => void;
}) {
  const weekly = CI_PROGRAMS[program].weeklyLog;
  const [tab, setTab] = useState<CareView>(weekly ? initialView : "attendance");
  const tabs: { value: CareView; label: string }[] = weekly ? [{ value: "attendance", label: "Attendance" }, { value: "week", label: "This week's logs" }] : [{ value: "attendance", label: "Attendance" }];
  return (
    <>
      <div role="tablist" aria-label="View" className="mx-5 mb-4 flex shrink-0 gap-1 rounded-[10px] bg-[#f0f4f5] p-1 dark:bg-white/5">
        {tabs.map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
            className={`h-9 flex-1 cursor-pointer rounded-[8px] text-[13px] font-semibold ${tab === t.value ? "bg-white text-[#10141a] shadow-sm dark:bg-[#26313a] dark:text-[#f4f6f7]" : "text-[#5d6b73] dark:text-[#9aa4a8]"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "attendance"
        ? <AttendanceBody program={program} initialDate={initialDate} onBusy={onBusy} onDirty={onDirty} onFooter={onFooter} />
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
        <button type="button" aria-label="Previous week" className={BUTTON} onClick={() => setDate((d) => addDays(d, -7))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
        <span className="flex-1 text-center text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Week of {formatCivilDate(week?.weekStart || date, { day: "numeric", month: "short" })}</span>
        <button type="button" aria-label="Next week" className={BUTTON} onClick={() => setDate((d) => addDays(d, 7))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
      </div>
      <CiWeekList week={week} />
    </div>
  );
}

function AttendanceBody({ program, initialDate, onBusy, onDirty, onFooter }: {
  program: CiProgram;
  initialDate: string;
  onBusy: (busy: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onFooter: (node: ReactNode) => void;
}) {
  const { toast } = useToast();
  const [date, setDate] = useState(initialDate);
  const [sessions, setSessions] = useState<CiSession[] | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  // Guests (people who aren't clients); null until changed, then the whole new list.
  const [guestDraft, setGuestDraft] = useState<CiGuest[] | null>(null);
  const [guestName, setGuestName] = useState("");
  const [absentFor, setAbsentFor] = useState<string | null>(null);
  const [absentReason, setAbsentReason] = useState("");
  const [absentCode, setAbsentCode] = useState<CiAbsenceReason | "">("");
  const [saving, setSaving] = useState(false);
  const [clocking, setClocking] = useState(false);
  const trip = useTripPanel();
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
  useEffect(() => { onBusy(saving || clocking); }, [saving, clocking, onBusy]);

  const guests = guestDraft ?? session?.guests ?? [];
  const dirty = Object.keys(draft).length > 0 || guestDraft !== null;
  const editGuest = (id: string, patch: Partial<CiGuest>) => setGuestDraft(guests.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const addGuest = () => {
    const name = guestName.trim();
    if (!name || guests.length >= MAX_GUESTS) return;
    setGuestDraft([...guests, { id: newGuestId(), name, present: true, signIn: nowClock(), signOut: null }]);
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
      return { ...prev, [entry.clientId]: { clientId: entry.clientId, ...current, ...patch } as CiAttendanceMark };
    });

  const markAllPresent = () => {
    if (!session) return;
    const now = nowClock();
    setDraft((prev) => {
      const next = { ...prev };
      for (const entry of session.roster) {
        const cur = effective(entry, prev[entry.clientId]);
        if (cur.attendance === "absent") continue;
        next[entry.clientId] = { clientId: entry.clientId, ...cur, attendance: "attended", signIn: cur.signIn || now } as CiAttendanceMark;
      }
      return next;
    });
    if (guests.some((g) => g.present && !g.signIn)) setGuestDraft(guests.map((g) => (g.present && !g.signIn ? { ...g, signIn: now } : g)));
  };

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

  /**
   * Sign the group in or out on each client's own shift: EVV clock in/out with this
   * device's location, or (EVV-exempt services) a client sign-in/out with no location.
   * The shift keeps the times, so billing and payroll read the same values.
   */
  async function clockAll(direction: "in" | "out") {
    if (!session) return;
    const targets = session.roster.filter((r) => r.shiftId && r.attendance !== "absent"
      && (direction === "in" ? !r.shift?.clockedInAt : !!r.shift?.clockedInAt && !r.shift?.clockedOutAt));
    if (!targets.length) {
      toast({ title: direction === "in" ? "Everyone is already signed in" : "No one is signed in to sign out" });
      return;
    }
    setClocking(true);
    try {
      const needsLocation = targets.some((r) => r.shift?.signInMethod !== "attendance");
      const coords = needsLocation ? await position() : null;
      const failed: string[] = [];
      for (const entry of targets) {
        const attendanceOnly = entry.shift?.signInMethod === "attendance";
        try {
          await (direction === "in" ? clockIn : clockOut)(entry.shiftId!, attendanceOnly ? { attendance: true } : coords!);
        } catch (err) {
          failed.push(`${entry.clientRef}: ${apiErrorMessage(err, "failed")}`);
        }
      }
      const verb = direction === "in" ? "Signed in" : "Signed out";
      if (failed.length) {
        toast({ title: `${verb} ${targets.length - failed.length} of ${targets.length}`, description: failed.join("; "), variant: "destructive" });
      } else {
        toast({ title: `${verb} ${targets.length} client${targets.length === 1 ? "" : "s"}` });
      }
      const fresh = await ciApi.getSession(session.id).catch(() => null);
      if (fresh) setSessions((prev) => prev?.map((s) => (s.id === fresh.id ? fresh : s)) ?? prev);
    } catch (err) {
      toast({ title: `Couldn't sign ${direction}`, description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setClocking(false);
    }
  }

  function confirmAbsent() {
    const entry = session?.roster.find((r) => r.clientId === absentFor);
    if (!entry || !absentCode || (absentCode === "other" && !absentReason.trim())) return;
    edit(entry, { attendance: "absent", absenceReasonCode: absentCode, absenceReason: absentReason.trim() || null, signIn: null, signOut: null });
    setAbsentFor(null);
    setAbsentReason("");
    setAbsentCode("");
  }

  // The footer lives in the panel shell; keep it in step with this body's state.
  const footer = useMemo(() => (
    <div className="flex items-center justify-end gap-3">
      {dirty && <button type="button" className={BUTTON} disabled={saving} onClick={undo}>Undo changes</button>}
      <button type="button" className={PRIMARY} disabled={!session || !dirty || saving} onClick={() => void save()}>{saving ? "Saving…" : "Save attendance"}</button>
    </div>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [dirty, saving, session, draft, guestDraft]);
  useEffect(() => { onFooter(footer); }, [footer, onFooter]);
  useEffect(() => () => onFooter(null), [onFooter]);

  return (
    <div className={PANEL_BODY}>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous day" className={BUTTON} onClick={() => setDate((d) => addDays(d, -1))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></button>
        <input type="date" aria-label="Date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${FIELD} flex-1`} />
        <button type="button" aria-label="Next day" className={BUTTON} onClick={() => setDate((d) => addDays(d, 1))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></button>
      </div>

      {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
      {!sessions && !error && <p className={SUB}>Loading outings…</p>}
      {!error && sessions && sessions.length === 0 && (
        <p className={`rounded-[12px] border border-[#e8edef] px-4 py-6 text-center dark:border-white/10 ${SUB}`}>You have no {label.toLowerCase()} outings on {formatCivilDate(date)}.</p>
      )}

      {sessions && sessions.length > 1 && (
        <div role="tablist" aria-label="Outings" className="flex flex-wrap gap-2">
          {sessions.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={s.id === sessionId} onClick={() => setSessionId(s.id)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-[13px] font-medium ${s.id === sessionId ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] text-[#10141a] dark:border-white/10 dark:text-[#f4f6f7]"}`}>
              {formatClock(s.startTime)} · {s.location?.name || "No place"}
            </button>
          ))}
        </div>
      )}

      {session && (
        <>
          <div className="rounded-[12px] bg-[#f5f8f8] px-4 py-3 dark:bg-white/5">
            <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{formatClock(session.startTime)} – {formatClock(session.endTime)}</p>
            <p className={`mt-0.5 flex flex-wrap items-center gap-3 ${SUB}`}>
              <span className="inline-flex items-center gap-1"><MapPin aria-hidden="true" className="h-3.5 w-3.5" />{session.location?.name || "No place set"}</span>
              <span className="inline-flex items-center gap-1"><Users aria-hidden="true" className="h-3.5 w-3.5" />Group · {session.roster.length} client{session.roster.length === 1 ? "" : "s"}{guests.length ? ` · ${guests.length} guest${guests.length === 1 ? "" : "s"}` : ""}</span>
            </p>
            {session.notes && <p className="mt-1 text-[13px] text-[#2a3138] dark:text-[#c9d1d4]">{session.notes}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON} disabled={clocking} onClick={() => void clockAll("in")}>Sign in all</button>
            <button type="button" className={BUTTON} disabled={clocking} onClick={() => void clockAll("out")}>Sign out all</button>
            <button type="button" className={BUTTON} onClick={markAllPresent}>Mark all present</button>
            <button type="button" className={BUTTON} onClick={trip.open}><Navigation aria-hidden="true" className="h-4 w-4" />Start trip</button>
          </div>
          <p className={SUB}>Signing in records the time on each client's shift: an EVV clock in, or a client sign-in for EVV-exempt services.</p>

          <ul aria-label="Attendees" className="flex flex-col gap-3">
            {session.roster.map((entry) => {
              const mark = draft[entry.clientId];
              const cur = effective(entry, mark);
              const absent = cur.attendance === "absent";
              return (
                <li key={entry.clientId} className="rounded-[12px] border border-[#e8edef] p-3 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Client {entry.clientRef}</p>
                    <span className={SUB}>{ATTENDANCE_LABELS[cur.attendance]}{mark ? " (not saved)" : ""}</span>
                  </div>
                  {entry.shift?.clockedInAt && !absent && (
                    <p className={`mt-1 ${SUB}`}>
                      {entry.shift.signInMethod === "attendance" ? "Signed in" : "Clocked in"} {new Date(entry.shift.clockedInAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      {entry.shift.clockedOutAt ? `, out ${new Date(entry.shift.clockedOutAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""} on the shift
                    </p>
                  )}
                  {absent ? (
                    <p className={`mt-1 ${SUB}`}>{absenceReasonLabel(cur)}</p>
                  ) : (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Sign in
                        <input type="time" className={FIELD} value={cur.signIn || ""} onChange={(e) => edit(entry, { signIn: e.target.value || null, attendance: cur.attendance === "scheduled" ? "attended" : cur.attendance })} />
                      </label>
                      <label className="flex flex-col gap-1 text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Sign out
                        <input type="time" className={FIELD} value={cur.signOut || ""} onChange={(e) => edit(entry, { signOut: e.target.value || null })} />
                      </label>
                    </div>
                  )}
                  {absentFor === entry.clientId ? (
                    <div className="mt-2 flex flex-col gap-2">
                      <fieldset>
                        <legend className="mb-1.5 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Why didn't Client {entry.clientRef} attend?</legend>
                        <div className="flex flex-wrap gap-1.5">
                          {ABSENCE_REASONS.map((r) => (
                            <label key={r.value} className={`cursor-pointer rounded-full border px-3 py-1 text-[13px] ${absentCode === r.value ? "border-[#003839] bg-[#003839] text-white" : "border-[#e3e8ea] text-[#10141a] dark:border-white/10 dark:text-[#f4f6f7]"}`}>
                              <input type="radio" className="sr-only" name={`absent-${entry.clientId}`} checked={absentCode === r.value} onChange={() => setAbsentCode(r.value)} />{r.label}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <label className="flex flex-col gap-1 text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                        {absentCode === "other" ? "Reason" : "Note (optional)"}
                        <input value={absentReason} maxLength={300} onChange={(e) => setAbsentReason(e.target.value)} className={`${FIELD} px-3`} />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button type="button" className={BUTTON} onClick={() => setAbsentFor(null)}>Cancel</button>
                        <button type="button" className={BUTTON} disabled={!absentCode || (absentCode === "other" && !absentReason.trim())} onClick={confirmAbsent}>Mark did not attend</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className={`mt-2 cursor-pointer text-[13px] font-medium underline underline-offset-2 ${absent ? "text-[#007679] dark:text-[#7fe0e2]" : "text-[#b42318] dark:text-[#ffb4a9]"}`}
                      onClick={() => absent ? edit(entry, { attendance: "attended", absenceReason: null, absenceReasonCode: null }) : (setAbsentFor(entry.clientId), setAbsentReason(""), setAbsentCode(""))}>
                      {absent ? "Mark present" : "Did not attend"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <section aria-labelledby="ci-guests" className="flex flex-col gap-3">
            <div>
              <h3 id="ci-guests" className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Guests</h3>
              <p className={SUB}>People who aren't clients, like a family member or a peer. They count toward the group size only: no shift, log or billing.</p>
            </div>
            {guests.length > 0 && (
              <ul aria-label="Guests" className="flex flex-col gap-3">
                {guests.map((guest) => (
                  <li key={guest.id} className="rounded-[12px] border border-dashed border-[#d5dde0] p-3 dark:border-white/15">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{guest.name}</p>
                      <span className={SUB}>{guest.present ? "Here" : "Not here"}</span>
                    </div>
                    {guest.present && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Sign in
                          <input type="time" className={FIELD} value={guest.signIn || ""} onChange={(e) => editGuest(guest.id, { signIn: e.target.value || null })} />
                        </label>
                        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Sign out
                          <input type="time" className={FIELD} value={guest.signOut || ""} onChange={(e) => editGuest(guest.id, { signOut: e.target.value || null })} />
                        </label>
                      </div>
                    )}
                    <div className="mt-2 flex gap-4">
                      <button type="button" className="cursor-pointer text-[13px] font-medium text-[#007679] underline underline-offset-2 dark:text-[#7fe0e2]"
                        onClick={() => editGuest(guest.id, guest.present ? { present: false, signIn: null, signOut: null } : { present: true, signIn: nowClock() })}>
                        {guest.present ? "Not here" : "Mark here"}
                      </button>
                      <button type="button" aria-label={`Remove guest ${guest.name}`} className="cursor-pointer text-[13px] font-medium text-[#b42318] underline underline-offset-2 dark:text-[#ffb4a9]"
                        onClick={() => setGuestDraft(guests.filter((g) => g.id !== guest.id))}>Remove</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {guests.length < MAX_GUESTS ? (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addGuest(); }}>
                <input aria-label="Guest name" placeholder="Guest name" value={guestName} maxLength={80} onChange={(e) => setGuestName(e.target.value)} className={`${FIELD} flex-1 px-3`} />
                <button type="submit" className={`${BUTTON} h-10`} disabled={!guestName.trim()}>Add guest</button>
              </form>
            ) : <p className={SUB}>An outing can have up to {MAX_GUESTS} guests.</p>}
          </section>
        </>
      )}

    </div>
  );
}

export default CiAttendancePanel;
