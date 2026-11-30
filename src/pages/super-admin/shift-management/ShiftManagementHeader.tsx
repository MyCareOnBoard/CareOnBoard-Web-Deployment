import type { ComponentType } from "react";
import { CalendarRange } from "lucide-react";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import OperationalAgencySelector from "@/components/operational-agency/OperationalAgencySelector";
import ShiftDateRangeControl from "@/components/shifts/ShiftDateRangeControl";
import type { OperationalAgencyDiscoveryFeature, OperationalAgencySummary } from "@/lib/operational-agency/types";
import type { ShiftDateRange } from "./shiftWorkspaceState";

/** Admin workspace headers: the title block on the left, the scope controls on the right from xl up. */
export const ADMIN_HEADER_LAYOUT_CLASS = "sm:flex-col sm:items-stretch xl:flex-row xl:items-end xl:justify-between";
/** Small label above a scope control (agency, date range, program). */
export const ADMIN_CONTROL_LABEL_CLASS = "mb-1.5 block text-[12px] font-medium text-[#4b535b] dark:text-[#9aa4a8]";

export interface ShiftManagementHeaderProps {
  title?: string;
  /** One line under the title. */
  description?: string;
  icon?: ComponentType<{ className?: string }>;
  feature?: OperationalAgencyDiscoveryFeature;
  enforceManagementDateRangeRules?: boolean;
  dateRange: ShiftDateRange;
  selectedAgencyIds: string[];
  onDateRangeChange: (range: ShiftDateRange) => void;
  onAgencySelectionChange: (selectedIds: string[]) => void;
  initialAgencies?: OperationalAgencySummary[];
  onAgenciesDiscovered?: (agencies: OperationalAgencySummary[]) => void;
  requiresAgencyChoice?: boolean;
  dateRangeDescription?: string;
  dateRangeControlLabel?: string;
  dateRangeDialogTitle?: string;
}

export default function ShiftManagementHeader({
  title = "Shift management",
  description = "Shifts across the agencies you can operate in.",
  icon = CalendarRange,
  feature = "shift-management",
  enforceManagementDateRangeRules = true,
  dateRange,
  selectedAgencyIds,
  onDateRangeChange,
  onAgencySelectionChange,
  initialAgencies,
  onAgenciesDiscovered,
  requiresAgencyChoice = false,
  dateRangeDescription,
  dateRangeControlLabel,
  dateRangeDialogTitle,
}: ShiftManagementHeaderProps) {
  return (
    <header aria-labelledby="shift-management-title">
      <AgencyPageHeader
        icon={icon}
        title={<span id="shift-management-title">{title}</span>}
        description={description}
        className={ADMIN_HEADER_LAYOUT_CLASS}
        actions={
          <div className="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(14rem,1fr)_minmax(17rem,auto)] xl:w-[42.5rem]">
            <div className="min-w-0">
              <span className={ADMIN_CONTROL_LABEL_CLASS}>
                Agency scope
              </span>
              <OperationalAgencySelector
                feature={feature}
                selectionMode="single"
                selectedIds={selectedAgencyIds}
                onSelectionChange={onAgencySelectionChange}
                initialAgencies={initialAgencies}
                onAgenciesDiscovered={onAgenciesDiscovered}
                emptySelectionLabel="All agencies"
              />
            </div>

            <div className="min-w-0">
              <span className={ADMIN_CONTROL_LABEL_CLASS}>
                Date range
              </span>
              <ShiftDateRangeControl
                value={dateRange}
                onApply={onDateRangeChange}
                description={dateRangeDescription ?? (enforceManagementDateRangeRules
                  ? "Choose the dates to show in shift management"
                  : "Choose the dates to scan for shift maintenance issues")}
                controlLabel={dateRangeControlLabel}
                dialogTitle={dateRangeDialogTitle}
                maxRangeDays={enforceManagementDateRangeRules ? 366 : undefined}
                allowFutureDates={enforceManagementDateRangeRules}
              />
            </div>
          </div>
        }
      />

      {requiresAgencyChoice && (
        <p role="alert" className="mt-3 rounded-[10px] bg-[#fcf5dc] px-3 py-2 text-[13px] font-medium text-[#7a5800] dark:bg-[#e0b400]/15 dark:text-[#f0cf6b]">
          Choose an agency to continue.
        </p>
      )}
    </header>
  );
}
