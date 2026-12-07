import type { ClientService } from "@/lib/api/clients";

/**
 * Whether a client's service is recorded with manual timesheets only, mirroring the
 * backend (functions/utils/service-evv-mode.js requiresManualTimesheet): the row is
 * intermittent, or marked EVV-exempt on the row or by its SDR / ISP wording. A service
 * that is exempt only by the IS/CBS default can still be scheduled.
 */
export function serviceManualTimesheetOnly(service: Pick<ClientService, "evvMode" | "evvStatus" | "evvDescription"> | null | undefined): boolean {
  if (!service) return false;
  const explicit = String(service.evvMode ?? "").trim().toLowerCase();
  if (explicit === "required") return false;
  if (explicit === "exempt" || explicit === "intermittent") return true;
  const raw = [service.evvStatus, service.evvDescription].map((part) => String(part ?? "").trim()).filter(Boolean).join(" ").toLowerCase();
  if (!raw) return false;
  if (/\bintermittent\b/.test(raw)) return true;
  return /\b(exempt|exempted|exemption|not\s+required|non[-\s]?evv|not\s+applicable|n\/a|no)\b/.test(raw);
}

/** Why a manual-timesheet-only service can't be scheduled. */
export const MANUAL_TIMESHEET_ONLY_HINT = "EVV-exempt or intermittent: staff record it with a manual timesheet";
