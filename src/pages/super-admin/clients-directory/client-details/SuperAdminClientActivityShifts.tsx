import { useMemo, useState } from "react";
import { CalendarDays, List } from "lucide-react";
import { format, subDays } from "date-fns";
import { useLocation, useNavigate } from "react-router";
import ShiftsListPage from "@/pages/agency/scheduling/shifts";
import { useOperationalAgency } from "@/lib/operational-agency/OperationalAgencyProvider";
import SuperAdminShiftsCalendar from "@/pages/super-admin/shift-management/SuperAdminShiftsCalendar";
import { SuperAdminShiftScope } from "@/pages/super-admin/shift-management/SuperAdminShiftList";
import type { NormalizedCalendarShift } from "@/pages/super-admin/shift-management/calendarModel";
import type { ShiftPageLoader } from "@/lib/api/shifts";

interface SuperAdminSubjectActivityShiftsProps {
  clientId?: string;
  employeeId?: string;
  agencyId: string;
  subjectLabel: "Client" | "Staff";
  loadPage?: ShiftPageLoader;
}

function ScopedSubjectShiftViews({ clientId, employeeId, subjectLabel, loadPage }: Omit<SuperAdminSubjectActivityShiftsProps, "agencyId">) {
  const navigate = useNavigate();
  const location = useLocation();
  const { agency, agencyId, mode, routes } = useOperationalAgency();
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const initialDateRange = useMemo(() => {
    const end = new Date();
    return {
      startDate: format(subDays(end, 30), "yyyy-MM-dd"),
      endDate: format(end, "yyyy-MM-dd"),
    };
  }, []);
  const [dateRange, setDateRange] = useState(initialDateRange);
  const selectedMode = mode ?? agency.supportedClientTypes[0] ?? "ddd";

  const openShiftDetails = (shift: NormalizedCalendarShift) => {
    const params = new URLSearchParams({
      agencyId: shift.agencyId || agencyId,
      returnTo: `${location.pathname}${location.search}`,
    });
    navigate(routes.details(shift.id, params.toString()));
  };

  return (
    <section className="space-y-4" aria-label={`${subjectLabel} shifts`}>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="group" aria-label={`${subjectLabel} shift view`} className="flex w-fit rounded-[12px] bg-[#f4f5f6] p-1 dark:bg-white/5">
          <button
            type="button"
            aria-label="Calendar view"
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-[9px] px-3 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] ${view === "calendar" ? "bg-[#003839] font-medium text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] dark:bg-[#0f7e7d]" : "text-[#4b535b] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]"}`}
          >
            <CalendarDays aria-hidden="true" className="h-4 w-4" />Calendar
          </button>
          <button
            type="button"
            aria-label="List view"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-[9px] px-3 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] ${view === "list" ? "bg-[#003839] font-medium text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] dark:bg-[#0f7e7d]" : "text-[#4b535b] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]"}`}
          >
            <List aria-hidden="true" className="h-4 w-4" />List
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5 text-[12px] font-medium text-[#4b535b] dark:text-[#9aa4a8]">
          From
          <input
            type="date"
            value={dateRange.startDate}
            max={dateRange.endDate}
            onChange={(event) => {
              if (event.target.value) setDateRange((current) => ({ ...current, startDate: event.target.value }));
            }}
            className="h-10 rounded-[10px] border border-[#dcdfe2] bg-white px-3 text-[14px] text-[#10141a] outline-none focus:border-[#007679] focus:ring-2 focus:ring-[#007679]/15 dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7]"
          />
        </label>
        <label className="grid gap-1.5 text-[12px] font-medium text-[#4b535b] dark:text-[#9aa4a8]">
          To
          <input
            type="date"
            value={dateRange.endDate}
            min={dateRange.startDate}
            onChange={(event) => {
              if (event.target.value) setDateRange((current) => ({ ...current, endDate: event.target.value }));
            }}
            className="h-10 rounded-[10px] border border-[#dcdfe2] bg-white px-3 text-[14px] text-[#10141a] outline-none focus:border-[#007679] focus:ring-2 focus:ring-[#007679]/15 dark:border-white/15 dark:bg-[#151c22] dark:text-[#f4f6f7]"
          />
        </label>
        </div>
      </div>

      {view === "calendar" ? <SuperAdminShiftsCalendar
        agencies={[agency]}
        clientId={clientId}
        employeeId={employeeId}
        lockAgency
        dateRange={dateRange}
        mode={selectedMode}
        onSelectionChange={() => undefined}
        onOpenShift={openShiftDetails}
        loadPage={loadPage}
      /> : <ShiftsListPage clientId={clientId} employeeId={employeeId} dateRange={dateRange} readOnly={true} embedded loadPage={loadPage} />}
    </section>
  );
}

function SuperAdminSubjectActivityShifts({ clientId, employeeId, agencyId, subjectLabel, loadPage }: SuperAdminSubjectActivityShiftsProps) {
  if ((!clientId && !employeeId) || !agencyId) {
    return <p role="status" className="rounded-[16px] border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] px-4 py-6 text-sm text-[#4b535b] dark:text-[#9aa4a8]">Shift activity is unavailable until this {subjectLabel.toLowerCase()} member is assigned to an agency.</p>;
  }

  return (
    <SuperAdminShiftScope agencyId={agencyId}>
      <ScopedSubjectShiftViews clientId={clientId} employeeId={employeeId} subjectLabel={subjectLabel} loadPage={loadPage} />
    </SuperAdminShiftScope>
  );
}

export function SuperAdminStaffActivityShifts({ employeeId, agencyId, loadPage }: { employeeId: string; agencyId: string; loadPage: ShiftPageLoader }) {
  return <SuperAdminSubjectActivityShifts employeeId={employeeId} agencyId={agencyId} subjectLabel="Staff" loadPage={loadPage} />;
}

export default function SuperAdminClientActivityShifts({ clientId, agencyId }: { clientId: string; agencyId: string }) {
  return <SuperAdminSubjectActivityShifts clientId={clientId} agencyId={agencyId} subjectLabel="Client" />;
}
