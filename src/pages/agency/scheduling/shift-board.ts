import { ShiftStatus, type Shift } from "@/lib/api/shifts";
import type { CiRosterEntry, CiSession } from "@/lib/api/ci-tracker";
import { isShiftMissed } from "@/lib/shift-row-status";
import { clockMinutes } from "@/lib/shift-time";
import { normalizeTimestampToDisplayString } from "@/lib/shift-row-time";

/** The four states the Shift management board shows (tabs, stat cards and status pills). */
export type BoardStatus = "missed" | "active" | "completed" | "scheduled";

export function boardStatus(shift: Shift): BoardStatus {
  if (shift.status === ShiftStatus.COMPLETED) return "completed";
  if (shift.status === ShiftStatus.ONGOING) return "active";
  if (shift.status === ShiftStatus.EXPIRED || isShiftMissed(shift)) return "missed";
  return "scheduled";
}

/** "09:00" from "09:00 AM", "9.00:AM" or "14:30"; the raw text when unreadable. */
export function clock24(time?: string | null): string {
  const minutes = clockMinutes(time);
  if (minutes == null) return time || "";
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "6 h", "3 h 3 min", "45 min". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Scheduled length in minutes; an end at or before the start runs past midnight. */
export function scheduledMinutes(shift: Pick<Shift, "startTime" | "endTime">): number | null {
  const start = clockMinutes(shift.startTime);
  const end = clockMinutes(shift.endTime);
  if (start == null || end == null) return null;
  return end > start ? end - start : end + 24 * 60 - start;
}

function toDate(value: unknown): Date | null {
  const text = normalizeTimestampToDisplayString(value);
  if (!text || !text.includes("T")) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Clock-in and clock-out on the viewer's clock ("08:02"), plus worked minutes once both exist. */
export function clockSummary(shift: Pick<Shift, "clockedInAt" | "clockedOutAt">): {
  clockIn: string | null;
  clockOut: string | null;
  workedMinutes: number | null;
} {
  const inAt = toDate(shift.clockedInAt);
  const outAt = toDate(shift.clockedOutAt);
  const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return {
    clockIn: inAt ? hhmm(inAt) : null,
    clockOut: outAt ? hhmm(outAt) : null,
    workedMinutes: inAt && outAt && outAt > inAt ? (outAt.getTime() - inAt.getTime()) / 60000 : null,
  };
}

export function clientDisplayName(shift: Shift): string {
  const name = shift.client ? `${shift.client.firstName || ""} ${shift.client.lastName || ""}`.trim() : "";
  return name || "Unknown client";
}

/** DDD or Medicaid number when the client has one, else a short record id. */
export function clientRef(shift: Shift): string {
  const client = shift.client;
  const id = client?.dddId || client?.medicaidId;
  if (id) return id.toUpperCase().startsWith("DDD") || !client?.dddId ? id : `DDD-${id}`;
  const raw = shift.clientId || client?.id || "";
  return raw ? `#${raw.slice(0, 6).toUpperCase()}` : "";
}

export function staffRef(shift: Shift): string {
  const tag = shift.employee?.tagId;
  if (tag) return tag;
  const raw = shift.employeeId || shift.employee?.id || "";
  return raw ? `#${raw.slice(0, 6).toUpperCase()}` : "";
}

/** The client's name for the shift's service code (when it has one) and the code. */
export function serviceParts(shift: Shift): { name: string; code: string } {
  const code = shift.serviceCode || "";
  const match = code ? shift.client?.services?.find((s) => s.code === code && s.name) : undefined;
  return { name: match?.name || code || "No service", code };
}

export function serviceLabel(shift: Shift): string {
  const { name, code } = serviceParts(shift);
  return code && code !== name ? `${name} (${code})` : name;
}

export type BoardItem =
  | { kind: "shift"; shift: Shift }
  | { kind: "outing"; sessionId: string; shifts: Shift[] };

/**
 * Clients on one outing's shifts. Per-staff outings carry the roster in `clientIds`;
 * legacy outings have one shift per client, so the shift count is the client count.
 */
export function outingClientCount(shifts: Shift[]): number {
  const ids = new Set(shifts.flatMap((s) => s.clientIds ?? []));
  return ids.size || shifts.length;
}

/** True when an outing uses the per-staff shift model (one shift per staff member, roster on the session). */
export function isPerStaffOuting(
  shifts: Shift[],
  session?: Pick<CiSession, "shiftModel"> | null,
): boolean {
  return (
    session?.shiftModel === "perStaff" ||
    shifts.some((s) => s.ciRole === "lead" || s.ciRole === "support" || (s.clientIds?.length ?? 0) > 1)
  );
}

/** True when a per-staff outing shift belongs to the lead staff member. */
export function isLeadOutingShift(shift: Shift, leadEmployeeId?: string | null): boolean {
  return shift.ciRole === "lead" || (Boolean(leadEmployeeId) && shift.employeeId === leadEmployeeId);
}

/** Orders a per-staff outing's staff shifts with lead first, then support shifts by staff name. */
export function sortOutingStaffShifts(shifts: Shift[], leadEmployeeId?: string | null): Shift[] {
  return [...shifts].sort((a, b) => {
    const aLead = isLeadOutingShift(a, leadEmployeeId) ? 0 : 1;
    const bLead = isLeadOutingShift(b, leadEmployeeId) ? 0 : 1;
    if (aLead !== bLead) return aLead - bLead;
    return (a.employee?.fullName || "").localeCompare(b.employee?.fullName || "");
  });
}

export type OutingAvatarEntry = {
  key: string;
  name: string;
  image?: string;
};

/**
 * Up to `max` client avatars for an outing's summary row.
 * Legacy outings render the first `max` per-client shifts directly.
 * Per-staff outings prefer `session.roster` (reusing profile images from matching shifts),
 * falling back to shifts deduplicated by clientId when the roster isn't loaded.
 */
export function outingSummaryAvatars(
  shifts: Shift[],
  session?: Pick<CiSession, "shiftModel" | "roster"> | null,
  max = 3,
): OutingAvatarEntry[] {
  if (!isPerStaffOuting(shifts, session)) {
    return shifts.slice(0, max).map((s) => ({
      key: s.id,
      name: clientDisplayName(s),
      image: s.client?.profileImage,
    }));
  }

  const imageByClientId = new Map<string, string>();
  for (const s of shifts) {
    const cid = s.clientId || s.client?.id;
    if (cid && s.client?.profileImage && !imageByClientId.has(cid)) {
      imageByClientId.set(cid, s.client.profileImage);
    }
  }

  if (session?.roster?.length) {
    const seen = new Set<string>();
    const avatars: OutingAvatarEntry[] = [];
    for (const entry of session.roster) {
      if (entry.clientId) {
        if (seen.has(entry.clientId)) continue;
        seen.add(entry.clientId);
      }
      avatars.push({
        key: entry.clientId || `roster-${avatars.length}`,
        name: entry.clientName?.trim() || entry.clientRef?.trim() || "Client",
        image: entry.clientId ? imageByClientId.get(entry.clientId) : undefined,
      });
      if (avatars.length >= max) break;
    }
    return avatars;
  }

  const seen = new Set<string>();
  const unique: Shift[] = [];
  for (const s of shifts) {
    const cid = s.clientId || s.client?.id;
    if (cid) {
      if (seen.has(cid)) continue;
      seen.add(cid);
    }
    unique.push(s);
    if (unique.length >= max) break;
  }
  return unique.map((s) => {
    const cid = s.clientId || s.client?.id;
    return {
      key: cid || s.id,
      name: clientDisplayName(s),
      image: s.client?.profileImage || (cid ? imageByClientId.get(cid) : undefined),
    };
  });
}

/**
 * Up to `max` unique staff avatars for an outing's summary row, lead first.
 * Uses the outing's shifts (carrying profile photos and names) and fills in any
 * additional staff listed on `session.employeeIds` / `session.staffNames`.
 */
export function outingStaffSummaryAvatars(
  shifts: Shift[],
  session?: Pick<CiSession, "leadEmployeeId" | "employeeIds" | "staffNames"> | null,
  max = 3,
  fallbackName = "Staff",
): OutingAvatarEntry[] {
  const orderedShifts = sortOutingStaffShifts(shifts, session?.leadEmployeeId);
  const shiftByEmployeeId = new Map<string, Shift>();
  for (const s of orderedShifts) {
    const empId = s.employeeId || s.employee?.id;
    if (empId && !shiftByEmployeeId.has(empId)) {
      shiftByEmployeeId.set(empId, s);
    }
  }

  const seen = new Set<string>();
  const avatars: OutingAvatarEntry[] = [];
  const pushEmployee = (empId: string, shift?: Shift) => {
    if (seen.has(empId)) return;
    seen.add(empId);
    const s = shift ?? shiftByEmployeeId.get(empId);
    avatars.push({
      key: empId,
      name: s?.employee?.fullName?.trim() || session?.staffNames?.[empId]?.trim() || fallbackName,
      image: s?.employee?.profilePicture,
    });
  };

  if (session?.leadEmployeeId) {
    pushEmployee(session.leadEmployeeId);
  }
  for (const s of orderedShifts) {
    if (avatars.length >= max) break;
    const empId = s.employeeId || s.employee?.id;
    if (empId) {
      pushEmployee(empId, s);
    } else {
      avatars.push({
        key: s.id,
        name: s.employee?.fullName?.trim() || fallbackName,
        image: s.employee?.profilePicture,
      });
    }
  }
  for (const empId of session?.employeeIds ?? []) {
    if (avatars.length >= max) break;
    if (empId) pushEmployee(empId);
  }
  return avatars.slice(0, max);
}

/** DDD/Medicaid ID from a matching outing shift if present, else the roster entry's clientRef. */
export function rosterClientRef(
  entry: Pick<CiRosterEntry, "clientId" | "clientRef">,
  shifts: Shift[],
): string {
  const withOfficialId = shifts.find(
    (s) => (s.clientId || s.client?.id) === entry.clientId && (s.client?.dddId || s.client?.medicaidId),
  );
  if (withOfficialId) return clientRef(withOfficialId);
  if (entry.clientRef) return entry.clientRef;
  const match = shifts.find((s) => (s.clientId || s.client?.id) === entry.clientId);
  return match ? clientRef(match) : "";
}

/** A per-staff outing staff shift: an outing card even when it is the outing's only shift. */
const isOutingStaffShift = (s: Shift) => s.ciRole === "lead" || !!s.clientIds?.length;

/**
 * One row per shift, except a group outing (community inclusion or day program), which is
 * one row for all of its per-client shifts. Order follows the first shift of each row.
 */
export function groupOutings(shifts: Shift[]): BoardItem[] {
  const counts = new Map<string, number>();
  for (const s of shifts) if (s.ciSessionId) counts.set(s.ciSessionId, (counts.get(s.ciSessionId) || 0) + 1);
  const items: BoardItem[] = [];
  const outings = new Map<string, Shift[]>();
  for (const shift of shifts) {
    const id = shift.ciSessionId;
    if (id && ((counts.get(id) || 0) > 1 || isOutingStaffShift(shift))) {
      const existing = outings.get(id);
      if (existing) { existing.push(shift); continue; }
      const group = [shift];
      outings.set(id, group);
      items.push({ kind: "outing", sessionId: id, shifts: group });
      continue;
    }
    items.push({ kind: "shift", shift });
  }
  return items;
}

/**
 * Status for an outing row: a completed outing or lead shift is done (support sign-in is
 * optional, so a pending support shift must not hold it back); a lead in progress is active;
 * otherwise missed wins, then
 * in progress, then done once every shift is.
 */
export function outingStatus(shifts: Shift[], { outingCompleted = false, lead }: { outingCompleted?: boolean; lead?: Shift } = {}): BoardStatus {
  if (outingCompleted || (lead && boardStatus(lead) === "completed")) return "completed";
  // Support sign-in is optional: a lead still working outranks a missed support shift.
  if (lead && boardStatus(lead) === "active") return "active";
  const statuses = shifts.map(boardStatus);
  if (statuses.includes("missed")) return "missed";
  if (statuses.includes("active")) return "active";
  if (statuses.length && statuses.every((s) => s === "completed")) return "completed";
  return "scheduled";
}

/** Earliest start first, then client name. */
export function compareShifts(a: Shift, b: Shift): number {
  const am = clockMinutes(a.startTime) ?? 24 * 60;
  const bm = clockMinutes(b.startTime) ?? 24 * 60;
  return am - bm || clientDisplayName(a).localeCompare(clientDisplayName(b));
}
