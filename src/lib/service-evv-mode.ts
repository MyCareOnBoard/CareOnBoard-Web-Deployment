import type { ClientService } from "@/lib/api/clients";

export type ServiceEvvDesignation = "exempt" | "intermittent";

/**
 * How a client's service is marked for EVV, mirroring the backend
 * (functions/utils/service-evv-mode.js requiresManualTimesheet): the row's own evvMode,
 * then its SDR / ISP wording. Returns null for EVV-required rows and rows with nothing
 * on them (a service exempt only by the IS/CBS default still clocks in).
 * - "exempt": can be scheduled; staff sign the client in and out instead of clocking in.
 * - "intermittent": can't be scheduled; staff record it with a manual timesheet.
 */
export function serviceEvvDesignation(
  service: Pick<ClientService, "evvMode" | "evvStatus" | "evvDescription"> | null | undefined,
): ServiceEvvDesignation | null {
  if (!service) return null;
  const explicit = String(service.evvMode ?? "").trim().toLowerCase();
  if (explicit === "required") return null;
  if (explicit === "exempt" || explicit === "intermittent") return explicit;
  const raw = [service.evvStatus, service.evvDescription].map((part) => String(part ?? "").trim()).filter(Boolean).join(" ").toLowerCase();
  if (!raw) return null;
  if (/\bintermittent\b/.test(raw)) return "intermittent";
  return /\b(exempt|exempted|exemption|not\s+required|non[-\s]?evv|not\s+applicable|n\/a|no)\b/.test(raw) ? "exempt" : null;
}

/** Shown beside an EVV-exempt service in the schedule form. */
export const EVV_EXEMPT_SCHEDULE_HINT = "EVV exempt: staff sign the client in and out (no clock-in)";

/** Why an intermittent service can't be scheduled. */
export const INTERMITTENT_SCHEDULE_HINT = "Intermittent: staff record it with a manual timesheet";

export type NonEvvShiftLike = {
  ciSessionId?: string | null;
  manualTimesheetOnly?: boolean | null;
  clockMethod?: string | null;
  serviceCode?: string | null;
  serviceAuthorizationId?: string | null;
  client?: {
    services?: Array<
      Partial<Pick<ClientService, "id" | "code" | "evvMode" | "evvStatus" | "evvDescription">>
    > | null;
  } | null;
};

/**
 * True when a shift has no EVV clock-in (group outing, manual-timesheet/attendance
 * shift, or an explicitly EVV-exempt/intermittent client service row), mirroring
 * backend `functions/utils/service-evv-mode.js` `isNonEvvShift`.
 * Does not treat `evvMode === "exempt"` alone as non-EVV because IS/CBS defaults can
 * be exempt while still clocking in.
 */
export function isNonEvvShift(shift: NonEvvShiftLike | null | undefined): boolean {
  if (!shift) return false;
  if (Boolean(shift.ciSessionId) || shift.manualTimesheetOnly === true || shift.clockMethod === "attendance") {
    return true;
  }
  const code = String(shift.serviceCode ?? "").trim().toLowerCase();
  const services = shift.client?.services;
  if (!code || !services?.length) return false;
  const authId = String(shift.serviceAuthorizationId ?? "").trim();
  const match =
    (authId ? services.find((s) => s.id === authId) : undefined) ??
    services.find((s) => String(s.code ?? "").trim().toLowerCase() === code);
  return serviceEvvDesignation(match) !== null;
}
