import { useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  ClipboardCheck,
  FileText,
  Home,
  UserRound,
  Users,
} from "lucide-react";

import { AgencyPageHeader, AgencyStatCard } from "@/components/agency/AgencyShell";
import { agencyOutlineButton } from "@/components/agency/AgencyListKit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  useGetAttendanceReportQuery,
  useGetShiftStatsQuery,
  useGetSuperAdminStatsQuery,
} from "./api";
import NetworkComplianceSection from "./components/NetworkComplianceSection";

const EMPTY_STATS = {
  totalAgencies: 0,
  totalStaff: 0,
  totalClients: 0,
  ongoingIncidents: 0,
  scheduledIncidents: 0,
  pendingNotes: 0,
  pendingTimesheets: 0,
};

function DashboardPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function SectionHeader({
  id,
  title,
  description,
}: {
  id: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <h2 id={id} className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
        {title}
      </h2>
      <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{description}</p>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div
      data-testid="dashboard-overview-skeleton"
      className="rounded-[16px] border border-[#e4e7ea] bg-white p-2 dark:border-white/10 dark:bg-[#1b232b]"
    >
      <div className="rounded-[12px] bg-[#f4f5f6] px-4 pb-4 pt-3.5 dark:bg-white/5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="mt-4 h-8 w-20" />
      </div>
      <Skeleton className="mx-2 mb-1 mt-3 h-3 w-4/5" />
    </div>
  );
}

function WorkloadSkeleton() {
  return (
    <DashboardPanel className="p-5" >
      <div data-testid="workload-skeleton">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-5 h-10 w-full rounded-xl" />
        <Skeleton className="mt-3 h-10 w-full rounded-xl" />
      </div>
    </DashboardPanel>
  );
}

function ShiftSkeleton() {
  return (
    <div data-testid="shift-skeleton">
      <Skeleton className="h-5 w-44" />
      <Skeleton className="mt-3 h-4 w-64 max-w-full" />
      <div className="mt-7 flex h-[180px] items-end gap-3">
        {[42, 68, 53, 84, 61, 76].map((height, index) => (
          <Skeleton
            key={index}
            className="flex-1 rounded-lg"
            style={{ height: height + "%" }}
          />
        ))}
      </div>
    </div>
  );
}

function AttendanceSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3, 4].map((item) => (
        <div
          key={item}
          data-testid="attendance-skeleton-row"
          className="flex items-center gap-3"
        >
          <Skeleton className="h-4 w-20" />
          <div className="grid flex-1 grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={index} className="h-9 rounded-lg" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function WorkloadRow({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between border-b border-[#eceef0] py-3 last:border-b-0 dark:border-white/10">
      <span className="flex items-center gap-2 text-sm text-[#4b535b] dark:text-[#9aa4a8]">
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: color }}
        />
        {label}
      </span>
      <span className="text-2xl font-medium tabular-nums text-[#10141a] dark:text-[#f4f6f7]">
        {value.toLocaleString("en-US")}
      </span>
    </div>
  );
}

function PanelError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex min-h-32 flex-col items-start justify-between gap-4 rounded-[16px] border border-[#f5c2c0] bg-[#fdf2f1] p-5 sm:flex-row sm:items-center dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#b42318] dark:text-[#ffb4ad]" />
        <p className="text-sm font-medium text-[#8a1c14] dark:text-[#ffb4ad]">{message}</p>
      </div>
      <button
        type="button"
        aria-label={retryLabel}
        onClick={onRetry}
        className={agencyOutlineButton}
      >
        Try again
      </button>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-40 items-center justify-center rounded-[12px] bg-[#f4f5f6] px-5 text-center dark:bg-white/5">
      <p className="text-sm font-medium text-[#4b535b] dark:text-[#9aa4a8]">{message}</p>
    </div>
  );
}

function attendanceColor(value: number) {
  if (value <= 0) return "bg-[#e4e7ea] dark:bg-white/10";
  if (value === 1) return "bg-[#bfe3e2]";
  if (value === 2) return "bg-[#5fb8b6]";
  return "bg-[#0f7e7d]";
}

export default function SuperAdminDashboard() {
  const [hoveredShift, setHoveredShift] = useState<number | null>(null);
  const statsQuery = useGetSuperAdminStatsQuery();
  const shiftQuery = useGetShiftStatsQuery();
  const attendanceQuery = useGetAttendanceReportQuery();

  const stats = statsQuery.data?.stats ?? EMPTY_STATS;
  const shiftsData = shiftQuery.data?.buckets ?? [];
  const attendanceData = attendanceQuery.data?.data ?? [];
  const openWorkload =
    stats.ongoingIncidents +
    stats.pendingNotes +
    stats.pendingTimesheets;
  const maximumShiftValue = Math.max(
    1,
    ...shiftsData.map((shift) =>
      Math.max(shift.scheduled, shift.completed),
    ),
  );
  const statsLoading =
    statsQuery.isLoading || (statsQuery.isFetching && !statsQuery.data);
  const shiftsLoading =
    shiftQuery.isLoading || (shiftQuery.isFetching && !shiftQuery.data);
  const attendanceLoading =
    attendanceQuery.isLoading ||
    (attendanceQuery.isFetching && !attendanceQuery.data);

  return (
    <div className="space-y-7 pb-4">
      <AgencyPageHeader
        icon={Home}
        title="Dashboard"
        description="Live operational health across the CareOnboard network."
      />

      <section aria-labelledby="network-overview-title" className="space-y-4">
        <SectionHeader
          id="network-overview-title"
          title="Network overview"
          description="The people and workload currently active across the network."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statsQuery.isError ? (
            <div className="sm:col-span-2 xl:col-span-4">
              <PanelError
                message="We couldn't load the network overview."
                retryLabel="Retry network overview"
                onRetry={() => void statsQuery.refetch()}
              />
            </div>
          ) : statsLoading ? (
            [1, 2, 3, 4].map((item) => <OverviewSkeleton key={item} />)
          ) : (
            <>
              <AgencyStatCard
                icon={Building2}
                label="Total agencies"
                value={stats.totalAgencies.toLocaleString("en-US")}
                footnote="Active across the network"
              />
              <AgencyStatCard
                icon={Users}
                label="Total staff"
                value={stats.totalStaff.toLocaleString("en-US")}
                footnote="Registered care professionals"
              />
              <AgencyStatCard
                icon={UserRound}
                label="Total clients"
                value={stats.totalClients.toLocaleString("en-US")}
                footnote="People receiving care"
              />
              <AgencyStatCard
                icon={ClipboardCheck}
                label="Open workload"
                value={openWorkload.toLocaleString("en-US")}
                footnote="Incidents, notes, and timesheets"
              />
            </>
          )}
        </div>
      </section>

      <NetworkComplianceSection />

      <section aria-labelledby="operational-workload-title" className="space-y-4">
        <SectionHeader
          id="operational-workload-title"
          title="Operational workload"
          description="Network-wide incidents and administrative work requiring attention."
        />

        <div className="grid gap-4 lg:grid-cols-2">
          {statsQuery.isError ? (
            <div className="lg:col-span-2">
              <PanelError
                message="We couldn't load the operational workload."
                retryLabel="Retry operational workload"
                onRetry={() => void statsQuery.refetch()}
              />
            </div>
          ) : statsLoading ? (
            <>
              <WorkloadSkeleton />
              <WorkloadSkeleton />
            </>
          ) : (
            <>
              <DashboardPanel className="p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e0f3f3] text-[#007679] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">
                    <Activity aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      System-wide incidents
                    </p>
                    <p className="text-xs text-[#5b636b] dark:text-[#9aa4a8]">
                      Current and scheduled incident load
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <WorkloadRow
                    label="Ongoing"
                    value={stats.ongoingIncidents}
                    color="#0f7e7d"
                  />
                  <WorkloadRow
                    label="Scheduled"
                    value={stats.scheduledIncidents}
                    color="#8fd0ce"
                  />
                </div>
              </DashboardPanel>

              <DashboardPanel className="p-5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fcf5dc] text-[#7a5800] dark:bg-[#e0b400]/15 dark:text-[#f0cf6b]">
                    <FileText aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Pending work
                    </p>
                    <p className="text-xs text-[#5b636b] dark:text-[#9aa4a8]">
                      Documentation awaiting review
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <WorkloadRow
                    label="Pending notes"
                    value={stats.pendingNotes}
                    color="#e0b400"
                  />
                  <WorkloadRow
                    label="Pending timesheets"
                    value={stats.pendingTimesheets}
                    color="#f0d67a"
                  />
                </div>
              </DashboardPanel>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="shift-activity-title" className="space-y-4">
        <SectionHeader
          id="shift-activity-title"
          title="Shift activity"
          description="Scheduled and completed visits during the last 24 hours."
        />

        <DashboardPanel className="p-5 sm:p-6">
          {shiftQuery.isError ? (
            <PanelError
              message="We couldn't load shift activity."
              retryLabel="Retry shift activity"
              onRetry={() => void shiftQuery.refetch()}
            />
          ) : shiftsLoading ? (
            <ShiftSkeleton />
          ) : shiftsData.length === 0 ? (
            <EmptyState message="No shift activity in the last 24 hours." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-end gap-4 text-xs font-medium text-[#4b535b] dark:text-[#9aa4a8]">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0f7e7d]" />
                  Scheduled
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#9fd8d6]" />
                  Visit completed
                </span>
              </div>
              <div className="mt-6 flex h-[210px] items-end justify-between gap-3">
                {shiftsData.map((shift, index) => (
                  <div
                    key={shift.time + index}
                    role="img"
                    tabIndex={0}
                    aria-label={
                      shift.time +
                      ": " +
                      shift.scheduled +
                      " scheduled, " +
                      shift.completed +
                      " completed"
                    }
                    className="relative flex h-full flex-1 flex-col items-center justify-end rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679]"
                    onMouseEnter={() => setHoveredShift(index)}
                    onMouseLeave={() => setHoveredShift(null)}
                    onFocus={() => setHoveredShift(index)}
                    onBlur={() => setHoveredShift(null)}
                  >
                    {hoveredShift === index && (
                      <div className="absolute bottom-full z-10 mb-2 min-w-[170px] rounded-[12px] border border-[#e4e7ea] bg-white p-3 text-xs shadow-lg dark:border-white/10 dark:bg-[#1b232b]">
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          Report for {shift.time}
                        </p>
                        <p className="mt-2 flex justify-between gap-4 text-[#4b535b] dark:text-[#9aa4a8]">
                          <span>Scheduled</span>
                          <strong className="text-[#10141a] dark:text-[#f4f6f7]">
                            {shift.scheduled}
                          </strong>
                        </p>
                        <p className="mt-1 flex justify-between gap-4 text-[#4b535b] dark:text-[#9aa4a8]">
                          <span>Completed</span>
                          <strong className="text-[#10141a] dark:text-[#f4f6f7]">
                            {shift.completed}
                          </strong>
                        </p>
                      </div>
                    )}
                    <div className="flex h-full w-full items-end justify-center gap-1.5">
                      <div
                        className="min-h-2 flex-1 rounded-[6px] bg-[#0f7e7d]"
                        style={{
                          height:
                            (shift.scheduled / maximumShiftValue) * 100 + "%",
                        }}
                      />
                      <div
                        className="min-h-2 flex-1 rounded-[6px] bg-[#9fd8d6]"
                        style={{
                          height:
                            (shift.completed / maximumShiftValue) * 100 + "%",
                        }}
                      />
                    </div>
                    <p className="mt-2 whitespace-nowrap text-[11px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                      {shift.time}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </DashboardPanel>
      </section>

      <section aria-labelledby="attendance-report-title" className="space-y-4">
        <SectionHeader
          id="attendance-report-title"
          title="Attendance report"
          description="Attendance density and punctuality across the reporting day."
        />

        <DashboardPanel className="overflow-hidden p-5 sm:p-6">
          {attendanceQuery.isError ? (
            <PanelError
              message="We couldn't load the attendance report."
              retryLabel="Retry attendance report"
              onRetry={() => void attendanceQuery.refetch()}
            />
          ) : attendanceLoading ? (
            <AttendanceSkeleton />
          ) : attendanceData.length === 0 ? (
            <EmptyState message="No attendance activity is available." />
          ) : (
            <>
              <div className="mb-5 flex items-center justify-end gap-2">
                <span className="text-xs font-medium text-[#5b636b] dark:text-[#9aa4a8]">Less</span>
                {["#e4e7ea", "#bfe3e2", "#5fb8b6", "#0f7e7d"].map(
                  (color) => (
                    <span
                      key={color}
                      className="h-4 w-4 rounded"
                      style={{ backgroundColor: color }}
                    />
                  ),
                )}
                <span className="text-xs font-medium text-[#5b636b] dark:text-[#9aa4a8]">Full</span>
              </div>
              <div className="overflow-x-auto"><div className="min-w-[620px] space-y-2">
                {attendanceData.map((row) => (
                  <div key={row.time} className="flex items-center gap-3">
                    <span className="w-20 shrink-0 text-xs font-medium text-[#4b535b] dark:text-[#9aa4a8]">
                      {row.time}
                    </span>
                    <div className="grid flex-1 grid-cols-7 gap-2">
                      {row.days.map((value, dayIndex) => (
                        <div
                          key={dayIndex}
                          role="img"
                          aria-label={
                            row.time +
                            ", day " +
                            (dayIndex + 1) +
                            ": attendance level " +
                            value
                          }
                          className={
                            "h-10 rounded-lg " + attendanceColor(value)
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div></div>
            </>
          )}
        </DashboardPanel>
      </section>
    </div>
  );
}
