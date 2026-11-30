import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { agencyOutlineButton } from "@/components/agency/AgencyListKit";
import { Skeleton } from "@/components/ui/skeleton";
import { useAssignStaffClientsMutation, useAssignStaffCoordinatorsMutation, useGetStaffDetailQuery } from "@/lib/api/staff-directory";
import ClientAssignmentDrawer from "@/pages/agency/agency-settings/user-levels/ClientAssignmentDrawer";
import CoordinatorAssignmentDrawer from "@/pages/agency/agency-settings/user-levels/CoordinatorAssignmentDrawer";
import { useAuth } from "@/utils/auth";
import { UserType } from "@/utils/auth/types/user.types";
import { cn } from "@/lib/utils";
import { AdminBackHeader } from "@/pages/super-admin/components/AdminBackHeader";
import { Routes } from "@/routes/constants";
import { StaffDocumentsTab } from "./StaffDocumentsTab";
import { StaffProfileTab } from "./StaffProfileTab";
import { StaffShiftsTab } from "./StaffShiftsTab";

const ACCOUNT_TYPE_LABELS = {
  employee: "Employee",
  internal_user: "Agency Staff",
  agency_admin: "Agency Administrator",
} as const;

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
}

export default function SuperAdminStaffDetails() {
  const { staffId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const detail = useGetStaffDetailQuery(staffId, { skip: !staffId });
  const [showAssignments, setShowAssignments] = useState(false);
  const [assignStaffCoordinators] = useAssignStaffCoordinatorsMutation();
  const [showClientAssignments, setShowClientAssignments] = useState(false);
  const [assignStaffClients] = useAssignStaffClientsMutation();
  const { user } = useAuth();
  const staff = detail.data?.staff;
  const employee = staff?.accountType === "employee";
  const allowedTabs = employee ? ["profile", "shifts", "documents"] : ["profile"];
  const requestedTab = searchParams.get("tab") || "profile";
  const tab = allowedTabs.includes(requestedTab) ? requestedTab : "profile";
  const accountTypeLabel = staff ? ACCOUNT_TYPE_LABELS[staff.accountType] : "";
  const distinctRole = !employee && staff?.role?.trim() && staff.role.trim().toLowerCase() !== accountTypeLabel.toLowerCase()
    ? staff.role
    : null;

  const platformAdmin = staff?.accountType === "internal_user" && user?.userType === UserType.SUPER_ADMIN && user.profile?.roleTemplate === "platform_administrator";
  // DDD/HHA programs whose clients this staff member can be given (Client Management only).
  const clientModes = staff?.accessList?.includes("Client Management")
    ? (staff.clientTypes.length ? staff.clientTypes : (staff.agencyModes?.length ? staff.agencyModes : ["ddd", "hha"] as const).filter((mode): mode is "ddd" | "hha" => mode !== "sc"))
    : [];

  useEffect(() => {
    if (staff && requestedTab !== tab) setSearchParams({ tab }, { replace: true });
  }, [requestedTab, setSearchParams, staff, tab]);

  if (detail.isError || (!detail.isLoading && !staff)) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-[#5b636b] dark:text-[#9aa4a8]">Staff member not found.</p>
        <button type="button" className={cn(agencyOutlineButton, "mt-4")} onClick={() => navigate(Routes.superAdmin.staffDirectory)}>Back to staff directory</button>
      </div>
    );
  }

  return <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
    <AdminBackHeader
      title="Staff Details"
      description={staff ? staff.name : undefined}
      backLabel="Back to staff directory"
      onBack={() => navigate(Routes.superAdmin.staffDirectory)}
    />
    <section aria-label="Staff summary" className="flex flex-col gap-5 rounded-[16px] border border-[#e4e7ea] bg-white p-5 dark:border-white/10 dark:bg-[#1b232b] lg:flex-row lg:items-center lg:justify-between">
      {detail.isLoading || !staff ? (
        <div aria-label="Loading staff header" aria-busy="true" className="flex items-center gap-4">
          <Skeleton className="h-[88px] w-[88px] rounded-[12px]" />
          <div className="space-y-3"><Skeleton className="h-7 w-48 sm:w-56" /><Skeleton className="h-4 w-36" /><Skeleton className="h-5 w-20 rounded-[6px]" /></div>
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-4">
          <Avatar className="h-[88px] w-[88px] shrink-0 rounded-[12px]">
            {staff.avatarUrl ? <AvatarImage src={staff.avatarUrl} alt="" className="h-full w-full rounded-[12px] object-cover" /> : null}
            <AvatarFallback className="h-full w-full rounded-[12px] bg-[#003839] text-xl font-medium text-white dark:bg-[#0f7e7d]">{initials(staff.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h2 className="truncate text-[22px] font-semibold leading-tight text-[#10141a] dark:text-[#f4f6f7]">{staff.name}</h2>
            <div className="mt-1 flex flex-col gap-0.5 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">{distinctRole ? <span>{distinctRole}</span> : null}<span>{accountTypeLabel}</span></div>
            {staff.clientTypes.length ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Client types">
                {staff.clientTypes.map((type) => <span key={type} className="inline-flex h-6 items-center rounded-[6px] bg-[#e0f3f3] px-2 text-[12px] font-medium uppercase text-[#005c5e] dark:bg-[#0f7e7d]/20 dark:text-[#7fd3d3]">{type}</span>)}
              </div>
            ) : null}
          </div>
        </div>
      )}
      {staff && platformAdmin ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {clientModes.length > 0 && <button type="button" className={agencyOutlineButton} onClick={() => setShowClientAssignments(true)}>Manage clients</button>}
          <button type="button" className={agencyOutlineButton} onClick={() => setShowAssignments(true)}>Manage coordinators</button>
        </div>
      ) : null}
    </section>
    {staff ? (
      <div className="flex w-fit max-w-full overflow-x-auto rounded-[12px] bg-[#f4f5f6] p-1 dark:bg-white/5" role="tablist" aria-label="Staff details sections">
        {allowedTabs.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item}
            key={item}
            onClick={() => setSearchParams({ tab: item })}
            className={cn(
              "inline-flex h-9 shrink-0 cursor-pointer items-center rounded-[9px] px-3.5 text-[14px] capitalize transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679]",
              tab === item
                ? "bg-[#003839] font-medium text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] dark:bg-[#0f7e7d]"
                : "text-[#4b535b] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]",
            )}
          >
            {item}
          </button>
        ))}
      </div>
    ) : null}
    {staff && tab === "profile" ? <StaffProfileTab staff={staff} /> : null}
    {staff && employee && tab === "shifts" ? <StaffShiftsTab staffId={staffId} employeeId={staff.id.slice("employee:".length)} agencyId={staff.agencyId} /> : null}
    {staff && employee && tab === "documents" ? <StaffDocumentsTab staffId={staffId} /> : null}
    {staff && showAssignments && <CoordinatorAssignmentDrawer
      staffName={staff.name}
      agencyId={staff.agencyId}
      assignedIds={staff.managedCoordinatorIds || []}
      canAssign={staff.agencyModes?.includes("sc") || false}
      onClose={() => setShowAssignments(false)}
      onSave={async (coordinatorIds, expectedCoordinatorIds) => {
        await assignStaffCoordinators({ staffId, coordinatorIds, expectedCoordinatorIds }).unwrap();
        void detail.refetch();
      }}
    />}
    {staff && showClientAssignments && <ClientAssignmentDrawer
      staffName={staff.name}
      agencyId={staff.agencyId}
      modes={clientModes}
      asPlatformAdmin
      assignedIds={staff.managedClientIds || []}
      canAssign={clientModes.length > 0}
      onClose={() => setShowClientAssignments(false)}
      onSave={async (clientIds, expectedClientIds) => {
        await assignStaffClients({ staffId, clientIds, expectedClientIds }).unwrap();
        void detail.refetch();
      }}
    />}
  </div>;
}
