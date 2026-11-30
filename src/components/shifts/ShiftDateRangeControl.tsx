import { useState } from "react";
import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import BillingDateRangeModal from "@/pages/agency/billing/components/BillingDateRangeModal";

export interface ShiftDateRangeValue {
  startDate: string;
  endDate: string;
}

interface ShiftDateRangeControlProps {
  value: ShiftDateRangeValue;
  onApply: (range: ShiftDateRangeValue) => void;
  controlLabel?: string;
  dialogTitle?: string;
  description?: string;
  maxRangeDays?: number;
  allowFutureDates?: boolean;
}

function dateRangeLabel(range: ShiftDateRangeValue): string {
  return `${format(new Date(`${range.startDate}T12:00:00`), "MMM d, yyyy")} - ${format(new Date(`${range.endDate}T12:00:00`), "MMM d, yyyy")}`;
}

export default function ShiftDateRangeControl({
  value,
  onApply,
  controlLabel = "Change shift date range",
  dialogTitle = "Select shift date range",
  description = "Choose the dates to show",
  maxRangeDays,
  allowFutureDates = false,
}: ShiftDateRangeControlProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${controlLabel}, ${dateRangeLabel(value)}`}
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-3.5 text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#f4f6f7] dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679]"
      >
        <span>{dateRangeLabel(value)}</span>
        <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-[#007679] dark:text-[#7fd3d3]" />
      </button>
      <BillingDateRangeModal
        open={open}
        onClose={() => setOpen(false)}
        values={draft}
        onChange={setDraft}
        onApply={onApply}
        title={dialogTitle}
        description={description}
        enforceMaxDateRange={false}
        maxRangeDays={maxRangeDays}
        allowFutureDates={allowFutureDates}
      />
    </>
  );
}
