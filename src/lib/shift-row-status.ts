import { detectShiftAnomalyCodes } from "@/lib/shift-anomaly-detection";
import type { AnomalyCode, Shift } from "@/lib/api/shifts";
import { ShiftStatus } from "@/lib/api/shifts";
import { isNonEvvShift } from "@/lib/service-evv-mode";
import { SHIFT_ROW_PILL } from "@/lib/shift-visual-tokens";
import { shiftEndOrEndOfDay, shiftStartAt } from "@/lib/shift-time";

export type ShiftRowStatusInfo = {
  label: string;
  color: string;
  bgColor: string;
};

const ANOMALY_ROW_STATUS: Record<AnomalyCode, ShiftRowStatusInfo> = {
  invalid_time: {
    label: "Bad window",
    color: "#7c3aed",
    bgColor: "rgba(124,58,237,0.08)",
  },
  unassigned: {
    label: "No DSP",
    color: "#2563eb",
    bgColor: "rgba(37,99,235,0.08)",
  },
  missed: {
    label: "Missed",
    color: SHIFT_ROW_PILL.missed.color,
    bgColor: SHIFT_ROW_PILL.missed.bgColor,
  },
  incomplete_clock: {
    label: "Incomplete",
    color: SHIFT_ROW_PILL.incomplete.color,
    bgColor: SHIFT_ROW_PILL.incomplete.bgColor,
  },
  late_clock_in: {
    label: "Late clock-in",
    color: SHIFT_ROW_PILL.late.color,
    bgColor: SHIFT_ROW_PILL.late.bgColor,
  },
};

export function parseShiftEndTimeToParts(time: string): { hours: number; minutes: number } | null {
  const match = time.match(/(\d{1,2})[.:](\d{2})[:]?([AaPp][Mm])/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();

  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;

  return { hours, minutes };
}

/** A shift with no clock-in counts as missed this long after its scheduled start. */
export const MISSED_AFTER_START_MINUTES = 15;

export function isShiftMissed(shift: Shift, options?: { now?: number }): boolean {
  if (isNonEvvShift(shift)) return false;
  const now = options?.now ?? Date.now();
  if (shift.status === ShiftStatus.COMPLETED) return false;
  if (shift.clockedInAt) return false;
  if (!shift.date) return false;
  // 15 minutes after the scheduled start (in the shift's zone); without a readable start,
  // the scheduled end, else the end of its day.
  const start = shiftStartAt(shift);
  const cutoff = start
    ? new Date(start.getTime() + MISSED_AFTER_START_MINUTES * 60_000)
    : shiftEndOrEndOfDay(shift);
  return Boolean(cutoff && cutoff.getTime() < now);
}

/** Same rules as Scheduling “Recent shifts” status pill. */
export function getShiftRowStatusInfo(shift: Shift, approved?: boolean): ShiftRowStatusInfo {
  const anomalyCode = detectShiftAnomalyCodes(shift)[0];
  if (anomalyCode) {
    return ANOMALY_ROW_STATUS[anomalyCode];
  }
  if (isShiftMissed(shift)) {
    const s = SHIFT_ROW_PILL.missed;
    return { label: "Missed", color: s.color, bgColor: s.bgColor };
  }

  switch (shift.status) {
    case ShiftStatus.ONGOING: {
      const s = SHIFT_ROW_PILL.active;
      return { label: "Active", color: s.color, bgColor: s.bgColor };
    }
    case ShiftStatus.COMPLETED: {
      if (approved) {
        const s = SHIFT_ROW_PILL.active;
        return { label: "Approved", color: s.color, bgColor: s.bgColor };
      }
      const s = SHIFT_ROW_PILL.completed;
      return { label: "Completed", color: s.color, bgColor: s.bgColor };
    }
    case ShiftStatus.EXPIRED: {
      const s = SHIFT_ROW_PILL.missed;
      return { label: "Missed", color: s.color, bgColor: s.bgColor };
    }
    case ShiftStatus.PENDING: {
      const s = SHIFT_ROW_PILL.pending;
      return { label: "Pending", color: s.color, bgColor: s.bgColor };
    }
    case ShiftStatus.AVAILABLE: {
      const s = SHIFT_ROW_PILL.available;
      return { label: "Available", color: s.color, bgColor: s.bgColor };
    }
    default: {
      const s = SHIFT_ROW_PILL.pending;
      return { label: String(shift.status), color: s.color, bgColor: s.bgColor };
    }
  }
}

export function getInitialsFromShiftPersonName(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  const first = parts[0].charAt(0);
  const last = parts[parts.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}
