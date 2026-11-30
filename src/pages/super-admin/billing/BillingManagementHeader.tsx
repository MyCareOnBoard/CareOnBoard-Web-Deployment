import { DollarSign } from "lucide-react";
import { NavLink, useLocation } from "react-router";
import { agencyField } from "@/components/agency/AgencyListKit";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import OperationalAgencySelector from "@/components/operational-agency/OperationalAgencySelector";
import ShiftDateRangeControl from "@/components/shifts/ShiftDateRangeControl";
import type { OperationalAgencySummary } from "@/lib/operational-agency/types";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/constants";
import { ADMIN_CONTROL_LABEL_CLASS, ADMIN_HEADER_LAYOUT_CLASS } from "../shift-management/ShiftManagementHeader";
import type {
  BillingProgramMode,
  BillingWorkspaceDateRange,
  BillingWorkspaceState,
} from "./billingWorkspaceState";
import type { BillingWorkspaceScope } from "./types";

export interface BillingManagementHeaderProps {
  workspace: BillingWorkspaceState;
  search?: string;
  onScopeChange: (scope: BillingWorkspaceScope) => void;
  onDateRangeChange: (range: BillingWorkspaceDateRange) => void;
  onModeChange: (mode: BillingProgramMode | null) => void;
  initialAgencies?: OperationalAgencySummary[];
  onAgenciesDiscovered?: (agencies: OperationalAgencySummary[]) => void;
}

const sections = [
  { label: "Overview", pathname: Routes.superAdmin.billing.financialOverview },
  { label: "Claims", pathname: Routes.superAdmin.billing.claims },
  { label: "Payroll", pathname: Routes.superAdmin.billing.payrollManagement },
  { label: "Expenses", pathname: Routes.superAdmin.billing.expenses },
  { label: "Timesheets", pathname: Routes.superAdmin.billing.staffTimesheets },
] as const;

/** The scope controls: agency, date range and program side by side from lg up. */
export const BILLING_CONTROL_GRID_CLASS = "grid w-full min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_minmax(17rem,1fr)_minmax(10rem,0.65fr)] xl:w-[48rem]";
export const BILLING_NAV_CLASS = "flex min-w-0 flex-wrap gap-1 rounded-[12px] bg-[#f4f5f6] p-1 dark:bg-white/5 sm:w-fit";

export default function BillingManagementHeader({
  workspace,
  search,
  onScopeChange,
  onDateRangeChange,
  onModeChange,
  initialAgencies,
  onAgenciesDiscovered,
}: BillingManagementHeaderProps) {
  const location = useLocation();
  const workspaceSearch = search ?? location.search;
  const selectedAgencyIds = workspace.scope.kind === "agency" ? [workspace.scope.agencyId] : [];
  const pathname = location.pathname.replace(/\/+$/, "");
  const isPayrollRunRoute = pathname === Routes.superAdmin.billing.payrollManagement;

  return (
    <>
      <header aria-labelledby="billing-management-title">
        <AgencyPageHeader
          icon={DollarSign}
          title={<span id="billing-management-title">Billing Management</span>}
          description="Claims, payroll, expenses and timesheets across the agencies you can operate in."
          className={ADMIN_HEADER_LAYOUT_CLASS}
          actions={
            <div className={BILLING_CONTROL_GRID_CLASS}>
              <div className="min-w-0">
                <span className={ADMIN_CONTROL_LABEL_CLASS}>Agency scope</span>
                <OperationalAgencySelector
                  feature="billing-management"
                  selectionMode="single"
                  selectedIds={selectedAgencyIds}
                  onSelectionChange={(ids) => {
                    const agencyId = ids.length === 1 ? ids[0]?.trim() : "";
                    onScopeChange(agencyId ? { kind: "agency", agencyId } : { kind: "network" });
                  }}
                  initialAgencies={initialAgencies}
                  onAgenciesDiscovered={onAgenciesDiscovered}
                  emptySelectionLabel="All authorized agencies"
                />
              </div>

              {!isPayrollRunRoute ? <>
                <div className="min-w-0">
                  <span className={ADMIN_CONTROL_LABEL_CLASS}>Date range</span>
                  <ShiftDateRangeControl
                    value={{ startDate: workspace.startDate, endDate: workspace.endDate }}
                    onApply={onDateRangeChange}
                    controlLabel="Change billing date range"
                    dialogTitle="Select billing date range"
                    description="Choose the dates to show in billing management"
                    maxRangeDays={366}
                  />
                </div>

                <label className="min-w-0 sm:col-span-2 lg:col-span-1">
                  <span className={ADMIN_CONTROL_LABEL_CLASS}>Program mode</span>
                  <select
                    aria-label="Program mode"
                    value={workspace.mode ?? ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      onModeChange(value === "ddd" || value === "hha" ? value : null);
                    }}
                    className={cn(agencyField, "min-h-11 cursor-pointer font-medium")}
                  >
                    <option value="">All programs</option>
                    <option value="ddd">DDD</option>
                    <option value="hha">HHA</option>
                    <option value="sc">Support Coordination</option>
                  </select>
                </label>
              </> : null}
            </div>
          }
        />
      </header>

      <nav
        aria-label="Billing workspace sections"
        className={BILLING_NAV_CLASS}
      >
        {sections.map(({ label, pathname }) => (
          <NavLink
            key={pathname}
            to={`${pathname}${workspaceSearch}`}
            end
            className={({ isActive }) => `inline-flex h-9 items-center justify-center rounded-[9px] px-3.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] ${isActive
              ? "bg-[#003839] font-medium text-white shadow-[0_1px_2px_rgba(16,20,26,0.12)] dark:bg-[#0f7e7d]"
              : "text-[#4b535b] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]"}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
