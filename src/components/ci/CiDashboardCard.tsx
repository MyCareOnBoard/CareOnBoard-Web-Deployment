import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { formatShiftLocation, type Shift } from "@/lib/api/shifts";
import { useCarePanel } from "@/components/ci/carePanel";
import { viewerShiftRange } from "@/lib/shift-time";
import { outingClientCount } from "@/pages/agency/scheduling/shift-board";
import { ciApi, CI_NOTE_TYPES, CI_PROGRAMS, formatCivilDate, knownOutingProgram, outingShiftProgram, type CiProgram, type CiWeek } from "@/lib/api/ci-tracker";

/** Staff dashboard: the next group outing and how this week's outing logs stand. */
/** `upcoming` is in start order; `all` is every loaded shift, for counting the group. */
export function CiDashboardCard({ upcoming, all }: { upcoming: Shift[]; all: Shift[] }) {
  // Outing shifts by their outing's program. Legacy shifts keep their note-type rule; per-staff
  // staff shifts carry ciProgram, and only those sent without it read their outing.
  const [fetched, setFetched] = useState<Map<string, CiProgram | null>>(new Map());
  useEffect(() => {
    const controller = new AbortController();
    const unknown = [...new Map(upcoming.filter((s) => knownOutingProgram(s) === undefined).map((s) => [s.ciSessionId!, s])).values()];
    if (!unknown.length) return;
    Promise.all(unknown.map((s) => outingShiftProgram(s, controller.signal).catch(() => null).then((p) => [s.ciSessionId!, p] as const)))
      .then((pairs) => { if (!controller.signal.aborted) setFetched(new Map(pairs)); });
    return () => controller.abort();
  }, [upcoming]);
  const programOf = (s: Shift) => { const known = knownOutingProgram(s); return known !== undefined ? known : fetched.get(s.ciSessionId!) ?? null; };
  const outingShifts = upcoming.filter((s) => {
    if (!s.ciSessionId) return false;
    if (!s.clientIds?.length) return CI_NOTE_TYPES.includes(s.notesType || "");
    const p = programOf(s);
    return !!p && CI_PROGRAMS[p].weeklyLog;
  });
  const [week, setWeek] = useState<CiWeek | null>(null);
  const carePanel = useCarePanel();
  const enabled = outingShifts.length > 0;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    ciApi.weeklyStatus({}, controller.signal).then(setWeek).catch(() => undefined);
    return () => controller.abort();
  }, [enabled]);
  if (!enabled) return null;

  const next = outingShifts[0];
  const groupSize = outingClientCount([...new Map(all.filter((s) => s.ciSessionId === next.ciSessionId).map((s) => [s.id, s])).values()]) || 1;
  const outstanding = week?.rows.reduce((sum, r) => sum + r.missingDates.length + r.incompleteDates.length, 0) ?? 0;
  const program = programOf(next)!;

  return (
    <section aria-label="Group outings" className="rounded-[20px] bg-white p-5 shadow-[0_1px_2px_rgba(16,40,44,0.06)] dark:bg-[#1b232b]">
      <h2 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Group outings</h2>
      <div className="mt-3 flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e6f4f4] text-[#007679] dark:bg-white/10 dark:text-[#7fe0e2]"><Users aria-hidden="true" className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{formatCivilDate(next.date, { weekday: "short", day: "numeric", month: "short" })} · {viewerShiftRange(next)}</p>
          <p className="text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">Group · {groupSize} client{groupSize === 1 ? "" : "s"}{formatShiftLocation(next.location) ? ` · ${formatShiftLocation(next.location)}` : ""}</p>
        </div>
      </div>
      {week && (
        <p className="mt-3 text-[13px] text-[#34434c] dark:text-[#dbe3e6]">
          {outstanding ? `${outstanding} outing log${outstanding === 1 ? "" : "s"} to finish this week.` : "Outing logs are up to date this week."}
        </p>
      )}
      <button type="button" onClick={() => carePanel.open(program, { date: next.date })} className="mt-3 inline-block cursor-pointer text-[13px] font-semibold text-[#007679] underline underline-offset-2 dark:text-[#7fe0e2]">Take attendance</button>
    </section>
  );
}

export default CiDashboardCard;
