import { useCallback, useEffect, useState } from "react";
import { UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  ABSENCE_REASONS,
  absenceReasonLabel,
  apiErrorMessage,
  ciApi,
  CI_PROGRAMS,
  rosterLabel,
  formatClock,
  type CiAbsenceReason,
  type CiProgram,
  type CiProgramShift,
} from "@/lib/api/ci-tracker";

const SMALL = "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#dcdfe2] bg-white px-2.5 text-[13px] font-medium text-[#10141a] hover:bg-[#f4f5f6] disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-[#f4f6f7]";
const PILL: Record<string, string> = {
  green: "bg-[#e3f6ec] text-[#0f7a43] dark:bg-[#0f3523] dark:text-[#7fe0aa]",
  amber: "bg-[#fff4d6] text-[#8a5a00] dark:bg-[#3d2f0a] dark:text-[#ffd27a]",
  neutral: "bg-[#eef1f3] text-[#3d4a50] dark:bg-white/10 dark:text-[#c9d3d6]",
};
const NOTE: Record<string, [string, string]> = {
  approved: ["Approved", "green"], submitted: ["Submitted", "green"], draft: ["Draft", "amber"], needs_correction: ["Needs correction", "amber"],
  missing: ["Not started", "neutral"], not_due: ["Not started", "neutral"], not_applicable: ["Not needed", "neutral"],
};

function Pill({ label, tone }: { label: string; tone: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium", PILL[tone])}><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>;
}

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null);

/**
 * A program's one-to-one shifts on a day (not on an outing): sign-in and sign-out come
 * from the shift itself (EVV clock or client sign-in), so they match billing. Before a
 * sign-in the agency can mark Did not attend with a quick-pick reason.
 */
export function CiOneToOneSheet({ program, date, staffNames, canMark, onChanged }: { program: CiProgram; date: string; staffNames: Map<string, string>; canMark: boolean; onChanged?: () => void }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<CiProgramShift[] | null>(null);
  const [error, setError] = useState("");
  const [absentFor, setAbsentFor] = useState<string | null>(null);
  const [code, setCode] = useState<CiAbsenceReason | "">("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      setRows(await ciApi.programShifts({ program, from: date, to: date }, signal));
    } catch (err) {
      if (!signal?.aborted) { setRows([]); setError(apiErrorMessage(err, "Couldn't load shifts.")); }
    }
  }, [program, date]);
  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const mark = async (row: CiProgramShift, attendance: "absent" | "scheduled") => {
    setSaving(true);
    try {
      await ciApi.markShiftAttendance(row.shiftId, attendance === "absent" ? { attendance, absenceReasonCode: code || null, absenceReason: reason.trim() || null } : { attendance });
      setAbsentFor(null);
      setCode("");
      setReason("");
      onChanged?.();
      await load();
    } catch (err) {
      toast({ title: "Couldn't save", description: apiErrorMessage(err, "Try again."), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (rows && !rows.length && !error) return null;
  return (
    <section aria-labelledby="one-to-one" className="overflow-hidden rounded-[14px] border border-[#e4e7ea] dark:border-white/10">
      <h3 id="one-to-one" className="border-b border-[#f0f1f3] px-4 py-3 text-sm font-semibold text-[#10141a] dark:border-white/5 dark:text-[#f4f6f7]">
        One-to-one {CI_PROGRAMS[program].label} shifts
      </h3>
      {error && <p role="alert" className="px-4 py-3 text-sm text-[#b42318]">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="bg-[#f7f8f9] text-left text-xs text-[#5b636b] dark:bg-white/5 dark:text-[#9aa4a8]">
              {["Client", "Service", "Scheduled", "Sign in", "Sign out", "Staff", "Status", "Note", ""].map((h, i) => <th key={i} scope="col" className="px-3 py-2.5 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {!rows ? <tr><td colSpan={9} className="px-4 py-6 text-center text-[#5b636b]">Loading…</td></tr> : rows.map((r) => {
              const absent = r.attendanceOutcome === "absent";
              const method = r.signInMethod === "attendance" ? "Client sign-in" : "EVV clock in";
              const note = r.noteState ? NOTE[r.noteState] ?? [r.noteState, "neutral"] : null;
              return (
                <tr key={r.shiftId} className="border-t border-[#f0f1f3] align-top dark:border-white/5">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium text-[#10141a] dark:text-[#f4f6f7]">{rosterLabel(r)}</th>
                  <td className="px-3 py-2.5 text-[#2a3138] dark:text-[#c9d1d4]">{r.serviceCode || "—"}<span className="block text-xs text-[#5b636b]">{method}</span></td>
                  <td className="px-3 py-2.5 text-[#2a3138] dark:text-[#c9d1d4]">{formatClock(r.startTime)}–{formatClock(r.endTime)}
                    {r.manual && <span className="block text-xs text-[#5b636b]">Manual timesheet · {r.approved ? "Approved" : "Awaiting approval"}</span>}</td>
                  <td className="px-3 py-2.5">{absent ? "—" : time(r.clockedInAt) || "—"}</td>
                  <td className="px-3 py-2.5">{absent ? "—" : time(r.clockedOutAt) || "—"}</td>
                  <td className="px-3 py-2.5 text-[#2a3138] dark:text-[#c9d1d4]">{(r.employeeId && staffNames.get(r.employeeId)) || "Staff"}</td>
                  <td className="px-3 py-2.5">
                    {absent ? <Pill label="Did not attend" tone="neutral" /> : r.clockedOutAt ? <Pill label="Signed out" tone="green" /> : r.clockedInAt ? <Pill label="Signed in" tone="neutral" /> : <Pill label="Not arrived" tone="amber" />}
                    {absent && <span className="mt-1 block text-xs text-[#5b636b]">{absenceReasonLabel(r)}</span>}
                  </td>
                  <td className="px-3 py-2.5">{absent ? <span className="text-xs text-[#5b636b]">Not needed</span> : note ? <Pill label={note[0]} tone={note[1]} /> : <Pill label="Not started" tone="neutral" />}</td>
                  <td className="px-3 py-2.5 text-right">
                    {canMark && !r.clockedInAt && (absent
                      ? <button type="button" className="cursor-pointer text-xs font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]" disabled={saving} onClick={() => void mark(r, "scheduled")}>Undo</button>
                      : absentFor === r.shiftId ? null
                      : <button type="button" className="cursor-pointer text-xs font-medium text-[#0b5c5d] underline underline-offset-2 dark:text-[#7fd3d3]" onClick={() => { setAbsentFor(r.shiftId); setCode(""); setReason(""); }}>Did not attend</button>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {absentFor && rows?.some((r) => r.shiftId === absentFor) && (
        <div role="group" aria-label="Did not attend" className="flex flex-wrap items-end gap-3 border-t border-[#f0f1f3] p-4 dark:border-white/5">
          <fieldset className="flex min-w-[260px] flex-1 flex-col gap-2 text-sm">
            <legend className="mb-1 font-medium"><UserX aria-hidden="true" className="mr-1 inline h-4 w-4" />Why didn't {rosterLabel(rows.find((r) => r.shiftId === absentFor)!)} attend?</legend>
            <div className="flex flex-wrap gap-1.5">
              {ABSENCE_REASONS.map((o) => (
                <label key={o.value} className={cn("cursor-pointer rounded-full border px-3 py-1 text-[13px]", code === o.value ? "border-[#003839] bg-[#003839] text-white" : "border-[#dcdfe2] dark:border-white/15")}>
                  <input type="radio" name="one-to-one-absent" className="sr-only" checked={code === o.value} onChange={() => setCode(o.value)} />{o.label}
                </label>
              ))}
            </div>
            <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={code === "other" ? "Reason" : "Note (optional)"} aria-label="Reason" className="h-10 rounded-[8px] border border-[#dcdfe2] px-3 dark:border-white/15 dark:bg-[#141b21]" />
          </fieldset>
          <button type="button" className={SMALL} onClick={() => setAbsentFor(null)}>Cancel</button>
          <button type="button" className={SMALL} disabled={saving || !code || (code === "other" && !reason.trim())} onClick={() => void mark(rows.find((r) => r.shiftId === absentFor)!, "absent")}>Mark did not attend</button>
        </div>
      )}
    </section>
  );
}

export default CiOneToOneSheet;
