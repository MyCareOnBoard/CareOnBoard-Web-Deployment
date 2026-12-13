import type { AssignmentReviewEnvelope } from "./assignment-review";
import { APP_TIME_ZONE, dateKeyIn, shiftEndAt, shiftInstants, shiftStartAt, shiftTimesIn } from "@/lib/shift-time";
import type { AssignmentAcknowledgment, AssignmentDecisionEnvelope } from "./assignment-decision";
/**
 * Shift Management API Service
 * Handles all API calls related to shift management
 */

import axiosClient from '../axios';
import { ApiResponse } from '../api-types';
import { Employee } from './employees';
import { Client } from './clients';
import { Agency } from '@/lib/api/agencies';
import type { Coverage, SplitMode } from '@/lib/coverage';

// API endpoint constants
const SHIFT_BASE = '/shifts';

// ==================== Type Definitions ====================

/**
 * Shift Status Enum
 */
export enum ShiftStatus {
    PENDING = "pending",
    AVAILABLE = "available",
    ONGOING = "ongoing",
    COMPLETED = "completed",
    EXPIRED = "expired",
}

/**
 * Shift Action Status Enum
 */
export enum ShiftActionStatus {
    CLOCK_IN = "clock_in",
    CLOCK_OUT = "clock_out",
}

/**
 * Shift Type Enum
 */
export enum ShiftType {
    AUTOMATIC = "automatic",
    MANUAL = "manual",
}

/**
 * Submission Status Enum
 */
export enum SubmissionStatus {
    DRAFT = "draft",
    SUBMITTED = "submitted",
}

export interface ShiftLocation {
    address?: string;
    countyState?: string;
    zipCode?: string;
    latlon?: { lat?: string; lon?: string };
}

export type ServiceLocationSource = "primaryAddress" | "secondaryAddress";

export const formatShiftLocation = (location?: ShiftLocation | string | null): string => {
    if (!location) return "";
    if (typeof location === "string") return location;

    return location.address || "";
};

export type ShiftBillingClaimSummary = {
    id: string;
    claimNumber: string;
    status: "pending" | "paid" | "rejected";
};

/**
 * Schedules, timelines and staff dashboards show staff shifts only. A per-staff outing's
 * billing lines (one per present client, written at Complete) belong to review, approval,
 * notes and billing screens, not to anyone's schedule.
 */
export const isScheduledShift = (shift: Pick<Shift, 'ciBillingLine'>) => !shift.ciBillingLine;

/**
 * Shift interface
 */
export interface Shift {
    id: string;
    employeeId?: string;
    clientId?: string;
    client?: Client;
    date: string;
    location?: ShiftLocation;
    startTime: string;
    endTime?: string;
    /** IANA zone the date/startTime/endTime are written in (the agency's). */
    timeZone?: string | null;
    availableAt?: string;
    clockedInAt?: string;
    clockedOutAt?: string;
    /** ISO timestamp: projected end when DSP clocked in after grace (server-set). */
    estimatedEndTime?: string | null;
    status: ShiftStatus;
    actionStatus?: ShiftActionStatus;
    type?: ShiftType; // Default: automatic
    submissionStatus?: SubmissionStatus; // Default: draft
    approved?: boolean; // Whether the shift is approved for scheduling and billing
    /** Set when shift is included on a saved billing claim */
    claimId?: string;
    /** Set when shift is included on a saved out-of-pocket invoice */
    outOfPocketInvoiceId?: string | null;
    /** Set when shift is included on a payroll invoice */
    payrollInvoiceId?: string | null;
    /** Per-line billing coverage; a per-line value overrides the client default. */
    coverage?: Coverage;
    splitMode?: SplitMode | null;
    splitValue?: number | null;
    billingClaim?: ShiftBillingClaimSummary | null;
    timeRemaining?: number; // minutes remaining
    sessionDuration?: string; // e.g., "2 hour session"
    serviceCode?: string;
    serviceLocationSource?: ServiceLocationSource;
    /** Server-set on reads with the client: how this shift's service is documented. */
    evvMode?: "required" | "exempt" | "intermittent";
    /** Server-set: the service has no EVV clock in; staff sign the client in and out instead. */
    manualTimesheetOnly?: boolean;
    /** "attendance" once the shift was started with Sign client in rather than Clock in. */
    clockMethod?: "attendance" | null;
    /** Nested client service row id — disambiguates duplicate serviceCode authorizations. */
    serviceAuthorizationId?: string;
    /** YYYY-MM-DD; sent with serviceCode when multiple authorizations share a code. */
    serviceAuthStartDate?: string;
    serviceAuthEndDate?: string;
    schedulingType?: string;
    ispOutcome?: string;
    assignedDsp?: string; // Name of assigned DSP
    week?: number; // Week number for manual shifts
    day?: string; // Day name for manual shifts
    signatureInfo?: string; // Signature information for manual shifts
    uid?: string;
    agencyId?: string;
    createdAt?: string;
    updatedAt?: string;
    /** Null on outing staff shifts. */
    notesType?: string | null;
    comment?: string;
    commentedBy?: string;
    completedBy?: string;
    goalsType?: string;
    goalsAndDocumentsId?: string;
    /** Group outing this shift belongs to, and the attendance marked on it. */
    ciSessionId?: string | null;
    /** "lead"/"support": a staff member's own outing shift (payroll only, never billed). */
    ciRole?: 'support' | 'lead' | null;
    /** Per-staff outings: every client the staff shift covers (server-owned). */
    clientIds?: string[];
    /** Per-staff outing staff shifts: the outing's program key (e.g. "ci", "prevoc"). */
    ciProgram?: string;
    /** A per-client outing billing line written at Complete; never on schedules. */
    ciBillingLine?: boolean;
    /** Days of one manual timesheet logged for several clients (a group outing). */
    groupTimesheetId?: string | null;
    attendanceOutcome?: 'attended' | 'absent' | null;
    attendanceReason?: string | null;
    employee?: Employee;
    agency?: Agency;
    anomalyCodes?: AnomalyCode[];
}

// ==================== Request/Response Types ====================

/**
 * Create Shift Request Data
 */
export interface CreateShiftRequest {
    id?: string;
    assignmentAcknowledgments?: AssignmentAcknowledgment[];
    employeeId: string;
    agencyId: string;
    clientId?: string;
    date: string; // Format: YYYY-MM-DD
    location: ShiftLocation | string;
    startTime: string;
    endTime?: string;
    clockedInAt?: string;
    clockedOutAt?: string;
    status: ShiftStatus;
    availableAt?: string;
    notesType?: string;
    comment?: string;
    commentedBy?: string;
    goalsType?: string;
    goalsAndDocumentsId?: string;
    /** Group outing (community inclusion / day program) this per-client shift belongs to. */
    ciSessionId?: string;
    /** "lead"/"support": a staff member's own outing shift (payroll only, never billed). */
    ciRole?: 'support' | 'lead';
    /** Shared by every client's days on one manual timesheet logged as a group outing. */
    groupTimesheetId?: string;
    actionStatus?: ShiftActionStatus;
    serviceCode?: string;
    serviceLocationSource?: ServiceLocationSource;
    schedulingType?: string;
    ispOutcome?: string;
    assignedDsp?: string; // Name of assigned DSP
    week?: number; // Week number for manual shifts
    day?: string; // Day name for manual shifts
    sessionDuration?: string; // Session duration for manual shifts
    signatureInfo?: string; // Signature information for manual shifts
    client?: Client;
    type?: ShiftType; // Default: automatic
    submissionStatus?: SubmissionStatus; // Default: draft
    serviceAuthorizationId?: string;
    serviceAuthStartDate?: string;
    serviceAuthEndDate?: string;
    /** Per-line billing coverage (payer / out_of_pocket / both + split). */
    coverage?: Coverage;
    splitMode?: SplitMode | null;
    splitValue?: number | null;
}

/**
 * Update Shift Request Data
 */
export interface UpdateShiftRequest {
    assignmentAcknowledgments?: AssignmentAcknowledgment[];
    date?: string;
    location?: ShiftLocation | string;
    startTime?: string;
    endTime?: string;
    availableAt?: string;
    status?: ShiftStatus;
    actionStatus?: ShiftActionStatus | null;
    notesType?: string;
    comment?: string;
    commentedBy?: string;
    completedBy?: string;
    goalsType?: string;
    goalsAndDocumentsId?: string;
    serviceCode?: string;
    serviceLocationSource?: ServiceLocationSource;
    schedulingType?: string;
    ispOutcome?: string;
    assignedDsp?: string; // Name of assigned DSP
    week?: number; // Week number for manual shifts
    day?: string; // Day name for manual shifts
    signatureInfo?: string; // Signature information for manual shifts
    timeRemaining?: number;
    sessionDuration?: string;
    clockedInAt?: string | null;
    clockedOutAt?: string | null;
    estimatedEndTime?: string | null;
    type?: ShiftType;
    groupTimesheetId?: string | null;
    submissionStatus?: SubmissionStatus;
    employeeId?: string;
    clientId?: string;
    approved?: boolean;
    maintenanceReason?: string;
    serviceAuthorizationId?: string;
    serviceAuthStartDate?: string;
    serviceAuthEndDate?: string;
    /** Per-line billing coverage (payer / out_of_pocket / both + split). */
    coverage?: Coverage;
    splitMode?: SplitMode | null;
    splitValue?: number | null;
}

/**
 * Clock In/Out Request Data (server enforces geofence; timestamps are server-generated)
 */
/** GPS clock in, or `attendance: true` to sign the client in on an EVV-exempt shift (no position needed). */
export type ClockInRequest =
    | { latitude: number; longitude: number; attendance?: false }
    | { attendance: true; latitude?: number; longitude?: number };

export interface ShiftStartedRequest {
    [key: string]: any; // Optional data for shift started
}

/** GPS clock out, or `attendance: true` to sign the client out of a signed-in shift. */
export type ClockOutRequest = ClockInRequest;

/**
 * Update Status Request Data
 */
export interface UpdateShiftStatusRequest {
    status?: ShiftStatus;
    actionStatus?: ShiftActionStatus | null;
}

/**
 * List Shifts Query Parameters
 */
export interface ListShiftsParams {
    status?: ShiftStatus;
    type?: ShiftType;
    submissionStatus?: SubmissionStatus;
    date?: string; // Format: YYYY-MM-DD (exact day; not used with startDate/endDate)
    startDate?: string; // YYYY-MM-DD inclusive range (requires endDate; use with clientId or employeeId)
    endDate?: string; // YYYY-MM-DD inclusive range (requires startDate)
    startAfter?: string; // Shift ID cursor returned by a previous list response
    limit?: number; // 1–100 default 50; up to 200 when startDate+endDate are set
    agencyId?: string; // Filter by agency ID
    employeeId?: string; // Filter by employee ID
    clientId?: string; // Filter by client ID
    location?: string; // Filter by location
    startTime?: string; // Filter by start time
    endTime?: string; // Filter by end time
    client?: boolean; // Populate client data
    employee?: boolean; // Populate employee data
    agency?: boolean; // Populate agency data
    /** When true, return only approved shifts */
    approved?: boolean;
    /** When true, attach billing claim summary for shifts with claimId */
    billingClaim?: boolean;
    /** Filter shifts by client type ('hha' or 'ddd'); requires client:true on backend */
    clientType?: 'hha' | 'ddd' | 'sc';
}

export interface ShiftRequestOptions {
    agencyId?: string;
    signal?: AbortSignal;
}

export interface CalendarShiftsParams {
    agencyId: string;
    month: string;
    clientType?: "ddd" | "hha" | "sc";
    cursor?: string;
    limit?: number;
}

export interface CompactCalendarShift {
    id: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    /** IANA zone the times are written in; missing from older API responses. */
    timeZone?: string | null;
    status: ShiftStatus | null;
    clientId: string | null;
    clientName: string | null;
    employeeId: string | null;
    staffName: string | null;
    serviceCode: string | null;
    anomalyCodes: AnomalyCode[];
}

export interface CalendarShiftPage {
    month: string;
    shifts: CompactCalendarShift[];
    nextCursor: string | null;
}

const CALENDAR_ANOMALY_CODES = new Set<AnomalyCode>([
    "missed",
    "incomplete_clock",
    "late_clock_in",
    "unassigned",
    "invalid_time",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): value is string | null {
    return value === null || typeof value === "string";
}

function validCalendarDate(value: unknown, month: string): value is string {
    if (typeof value !== "string" || !value.startsWith(`${month}-`)) return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.toISOString().slice(0, 10) === value;
}

function compactCalendarShift(value: unknown, month: string): CompactCalendarShift | null {
    if (!isRecord(value)) return null;
    const anomalyCodes = value.anomalyCodes;
    const validAnomalies = Array.isArray(anomalyCodes)
        && anomalyCodes.every((code): code is AnomalyCode =>
            typeof code === "string" && CALENDAR_ANOMALY_CODES.has(code as AnomalyCode))
        && new Set(anomalyCodes).size === anomalyCodes.length;
    const validStatus = value.status === null ||
        (typeof value.status === "string" && Object.values(ShiftStatus).includes(value.status as ShiftStatus));
    if (
        typeof value.id !== "string" || !value.id.trim() ||
        !validCalendarDate(value.date, month) ||
        !nullableString(value.startTime) ||
        !nullableString(value.endTime) ||
        !validStatus ||
        !nullableString(value.clientId) ||
        !nullableString(value.clientName) ||
        !nullableString(value.employeeId) ||
        !nullableString(value.staffName) ||
        !nullableString(value.serviceCode) ||
        !validAnomalies
    ) {
        return null;
    }
    return {
        id: value.id,
        date: value.date,
        startTime: value.startTime,
        endTime: value.endTime,
        ...(typeof value.timeZone === "string" ? { timeZone: value.timeZone } : {}),
        status: value.status as ShiftStatus | null,
        clientId: value.clientId,
        clientName: value.clientName,
        employeeId: value.employeeId,
        staffName: value.staffName,
        serviceCode: value.serviceCode,
        anomalyCodes,
    };
}

/**
 * Shift API Response
 */
export interface ShiftResponse extends Partial<AssignmentReviewEnvelope>, Partial<AssignmentDecisionEnvelope> {
    success: boolean;
    message?: string;
    shift: Shift;
}

/**
 * List Shifts API Response
 */
export interface ListShiftsResponse {
    success: boolean;
    count: number;
    shifts: Shift[];
    nextCursor?: string | null;
}

export type ShiftPageLoader = (
    params: ListShiftsParams,
    options?: ShiftRequestOptions,
) => Promise<ListShiftsResponse>;

/**
 * Shift statistics bucket for a single day
 */
export interface ShiftStatsBucket {
    date: string;      // YYYY-MM-DD
    scheduled: number; // pending | available | ongoing
    completed: number; // completed
    ongoing: number;   // ongoing
    total: number;     // scheduled + completed
    expired: number;   // expired
}

/**
 * Allowed ranges for shift statistics
 */
export type ShiftStatsRange = "lastWeek" | "thisMonth" | "thisYear" | "day";

/**
 * Shift statistics API response
 */
export interface ShiftStatsResponse {
    success: boolean;
    range: ShiftStatsRange;
    startDate: string; // YYYY-MM-DD
    endDate: string;   // YYYY-MM-DD
    buckets: ShiftStatsBucket[];
}

/**
 * Delete Shift Response
 */
export interface DeleteShiftResponse {
    success: boolean;
    message: string;
}

/**
 * Seed Shifts Request Data
 */
export interface SeedShiftsRequest {
    agencyId?: string;
    completedCount?: number;
    expiredCount?: number;
    ongoingCount?: number;
    availableCount?: number;
    pendingCount?: number;
}

/**
 * Seed Shifts Response
 */
export interface SeedShiftsResponse {
    success: boolean;
    message: string;
    summary: {
        totalCount: number;
        breakdown: {
            completed: number;
            expired: number;
            ongoing: number;
            available: number;
            pending: number;
        };
        shiftIds: string[];
    };
}

/**
 * Clear Shifts Response
 */
export interface ClearShiftsResponse {
    success: boolean;
    message: string;
    count: number;
}

/**
 * Reset Shifts Response
 */
export interface ResetShiftsResponse {
    success: boolean;
    message: string;
    cleared: number;
    seeded: number;
}

export interface CategorizedShifts {
    current: Shift | null;
    upcoming: Shift[];
    previous: Shift[];
}

export const categorizeShifts = (shifts: Shift[], timeZone: string = APP_TIME_ZONE): CategorizedShifts => {
    const now = new Date();
    // "Today" and each shift's day are both read in `timeZone`: Eastern unless the caller shows the viewer's own days.
    const today = dateKeyIn(now, timeZone);
    const dayOf = (shift: Shift) => shiftTimesIn(shift, timeZone).dateKey;
    const startMs = (shift: Shift) => shiftStartAt(shift)?.getTime() ?? Number.POSITIVE_INFINITY;

    const current: Shift[] = [];
    const upcoming: Shift[] = [];
    const previous: Shift[] = [];

    for (const shift of shifts) {
        const day = dayOf(shift);
        const isToday = day === today;
        const endDateTime = shiftInstants(shift)?.end ?? shiftEndAt(shift);
        const startDateTime = shiftStartAt(shift);
        const isPast = endDateTime ? endDateTime < now : day < today;

        if (shift.status === ShiftStatus.COMPLETED || shift.status === ShiftStatus.EXPIRED || isPast) {
            previous.push(shift);
        } else if (isToday && (shift.status === ShiftStatus.ONGOING || shift.status === ShiftStatus.AVAILABLE)) {
            current.push(shift);
        } else if (day > today || (isToday && startDateTime && startDateTime > now)) {
            upcoming.push(shift);
        } else if (shift.status === ShiftStatus.PENDING && day >= today) {
            upcoming.push(shift);
        }
    }

    current.sort((a, b) => startMs(a) - startMs(b));

    upcoming.sort((a, b) => startMs(a) - startMs(b));

    previous.sort((a, b) => dayOf(b).localeCompare(dayOf(a)));

    return {
        current: current[0] || null,
        upcoming,
        previous
    };
};

// ==================== API Functions ====================

/**
 * Create a new shift
 * @param data - The shift data to create
 * @returns Promise with shift response
 */
export const createShift = async (
    data: CreateShiftRequest,
    options?: ShiftRequestOptions,
): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.post<ShiftResponse>(
            `${SHIFT_BASE}`,
            data,
            {
                params: options?.agencyId ? { agencyId: options.agencyId } : undefined,
                signal: options?.signal,
            },
        );

        return response.data;
    } catch (error) {
        console.error('Failed to create shift.');
        throw error;
    }
};

/**
 * Get a shift by ID
 * @param shiftId - The ID of the shift to retrieve
 * @param populate - Optionally populate related documents (client, employee, agency)
 * @returns Promise with shift response
 */
export const getShiftById = async (
    shiftId: string,
    options?: ShiftRequestOptions & { client?: boolean; employee?: boolean; agency?: boolean },
): Promise<ShiftResponse> => {
    try {
        const { signal, ...params } = options ?? {};
        const response = await axiosClient.get<ShiftResponse>(
            `${SHIFT_BASE}/${shiftId}`,
            { params, signal },
        );

        return response.data;
    } catch (error) {
        console.error('Failed to fetch shift:', error);
        throw error;
    }
};

/**
 * List all shifts for the authenticated user with optional filters
 * @param params - Optional query parameters for filtering
 * @param options - Optional AbortSignal to cancel in-flight requests
 * @returns Promise with list of shifts
 */
export const listShifts = async (
    params?: ListShiftsParams,
    options?: { signal?: AbortSignal },
): Promise<ListShiftsResponse> => {
    try {
        const response = await axiosClient.get<ListShiftsResponse>(SHIFT_BASE, {
            params,
            signal: options?.signal,
        });

        return response.data;
    } catch (error) {
        console.error('Failed to fetch shifts:', error);
        throw error;
    }
};

export interface AssignedTimesheetLocation {
    /** "primaryAddress", "secondaryAddress" or "service-<n>" for a location named on a service row. */
    id: string;
    kind: "primary" | "service";
    source: ServiceLocationSource | null;
    display: string;
    location: ShiftLocation;
    /** Service the location comes from, for locations named on a service row. */
    serviceName: string | null;
    /** First date a shift here can send serviceLocationSource; null means send the location itself. */
    payrollSourceFrom: string | null;
}

/** A client the signed-in staff member is assigned to through a service. Never carries a name. */
export interface AssignedTimesheetClient {
    id: string;
    type: "ddd" | "hha";
    services: AssignedTimesheetService[];
    locations: AssignedTimesheetLocation[];
}

export interface AssignedTimesheetService {
    code: string | null;
    name: string | null;
    evvMode?: "required" | "exempt" | "intermittent";
    /** Intermittent, or marked EVV-exempt: no EVV clock in for this service. */
    manualTimesheetOnly?: boolean;
}

/** Clients the signed-in DSP or caregiver is assigned to through client services, with their locations. */
export const listAssignedTimesheetClients = async (
    options?: { signal?: AbortSignal },
): Promise<AssignedTimesheetClient[]> => {
    const response = await axiosClient.get<{ success: boolean; clients?: AssignedTimesheetClient[] }>(
        `${SHIFT_BASE}/assigned-clients`,
        { signal: options?.signal },
    );
    return Array.isArray(response.data?.clients) ? response.data.clients : [];
};

export const listCalendarShifts = async (
    params: CalendarShiftsParams,
    options?: { signal?: AbortSignal },
): Promise<CalendarShiftPage> => {
    if (!params.agencyId.trim()) {
        throw new Error("agencyId is required.");
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)) {
        throw new Error("month must use YYYY-MM.");
    }

    const response = await axiosClient.get<unknown>(`${SHIFT_BASE}/calendar`, {
        params: {
            agencyId: params.agencyId,
            month: params.month,
            ...(params.clientType ? { clientType: params.clientType } : {}),
            ...(params.cursor ? { cursor: params.cursor } : {}),
            ...(params.limit ? { limit: Math.min(200, Math.max(1, params.limit)) } : {}),
        },
        signal: options?.signal,
    });

    if (!isRecord(response.data) || response.data.success !== true || !isRecord(response.data.data)) {
        throw new Error("Invalid shift calendar response.");
    }
    const data = response.data.data;
    const nextCursor = data.nextCursor;
    if (
        data.month !== params.month ||
        !Array.isArray(data.shifts) ||
        !(nextCursor === null || (typeof nextCursor === "string" && Boolean(nextCursor)))
    ) {
        throw new Error("Invalid shift calendar response.");
    }
    const shifts = data.shifts.map((shift) => compactCalendarShift(shift, params.month));
    if (shifts.some((shift) => shift === null)) {
        throw new Error("Invalid shift calendar response.");
    }
    return {
        month: params.month,
        shifts: shifts as CompactCalendarShift[],
        nextCursor,
    };
};

/**
 * Get shift statistics for charting (scheduled vs completed per day)
 * Endpoint: GET /shifts/stats
 * @param range - Time range ("lastWeek" | "thisMonth" | "thisYear" | "day"), defaults to "lastWeek"
 * @param date - Specific date (YYYY-MM-DD) required when range is "day"
 * @param agencyId - Optional agency ID (ignored for agency users, required for others)
 */
export const getShiftStats = async (
    range: ShiftStatsRange = "lastWeek",
    agencyId?: string,
    date?: string
): Promise<ShiftStatsResponse> => {
    try {
        const response = await axiosClient.get<ShiftStatsResponse>(
            `${SHIFT_BASE}/stats`,
            {
                params: {
                    range,
                    agencyId,
                    date,
                },
            }
        );

        return response.data;
    } catch (error) {
        console.error('Failed to fetch shift stats:', error);
        throw error;
    }
};

/**
 * Update shift information
 * @param shiftId - The ID of the shift to update
 * @param data - The fields to update
 * @returns Promise with updated shift response
 */
export const updateShift = async (
    shiftId: string,
    data: UpdateShiftRequest,
    options?: ShiftRequestOptions,
): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.put<ShiftResponse>(
            `${SHIFT_BASE}/${shiftId}`,
            data,
            {
                params: options?.agencyId ? { agencyId: options.agencyId } : undefined,
                signal: options?.signal,
            },
        );

        return response.data;
    } catch (error) {
        console.error('Failed to update shift.');
        throw error;
    }
};

export interface ServiceHoursUsage {
    service: { id: string | null; code: string | null; name: string | null } | null;
    /** Weekly limit (service hours per week or the matching SDR week); null when none applies. */
    weekly: {
        capHours: number;
        usedHours: number;
        remainingHours: number;
        weekStart: string;
        weekEnd: string;
    } | null;
    /** Total limit for the authorization window; units are set when the unit type is time-based. */
    total: {
        capHours: number;
        usedHours: number;
        remainingHours: number;
        unitType: string | null;
        capUnits: number | null;
        usedUnits: number | null;
        remainingUnits: number | null;
        startDate: string;
        endDate: string;
        source: "hours" | "units";
    } | null;
}

export interface ServiceHoursUsageQuery {
    agencyId: string;
    clientId: string;
    serviceCode: string;
    /** YYYY-MM-DD; picks the week and authorization window. */
    date: string;
    serviceAuthorizationId?: string;
    /** Leave this shift's own hours out (editing). */
    excludeShiftId?: string;
}

/** Authorized vs already-scheduled hours and units for one client service. */
export const getServiceHoursUsage = async (
    query: ServiceHoursUsageQuery,
    options?: { signal?: AbortSignal },
): Promise<ServiceHoursUsage> => {
    const response = await axiosClient.get<{ success: boolean; data: ServiceHoursUsage }>(
        `${SHIFT_BASE}/service-hours-usage`,
        { params: query, signal: options?.signal },
    );
    return response.data.data;
};

/**
 * Delete a shift permanently
 * @param shiftId - The ID of the shift to delete
 * @returns Promise with deletion confirmation
 */
export const deleteShift = async (
    shiftId: string,
    options?: ShiftRequestOptions,
): Promise<DeleteShiftResponse> => {
    try {
        const response = await axiosClient.delete<DeleteShiftResponse>(
            `${SHIFT_BASE}/${shiftId}`,
            {
                params: options?.agencyId ? { agencyId: options.agencyId } : undefined,
                signal: options?.signal,
            },
        );

        return response.data;
    } catch (error) {
        console.error('Failed to delete shift:', error);
        throw error;
    }
};

/**
 * Clock in to a shift
 * Changes status from 'available' to 'ongoing'
 * @param shiftId - The ID of the shift to clock in
 * @param data - Optional clock-in data
 * @returns Promise with updated shift response
 */
export const clockIn = async (
    shiftId: string,
    data: ClockInRequest,
): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.post<ShiftResponse>(
            `${SHIFT_BASE}/${shiftId}/clock-in`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Failed to clock in:', error);
        throw error;
    }
};

/**
 * Mark shift as started
 * Updates shift status to indicate work has begun
 * @param shiftId - The ID of the shift to start
 * @param agencyId - Optional agency ID to pass as query parameter
 * @param data - Optional shift started data
 * @returns Promise with updated shift response
 */
export const shiftStarted = async (
    shiftId: string,
    agencyId?: string,
    data: ShiftStartedRequest = {}
): Promise<ShiftResponse> => {
    try {
        const url = agencyId
            ? `${SHIFT_BASE}/${shiftId}/shift-started?agencyId=${agencyId}`
            : `${SHIFT_BASE}/${shiftId}/shift-started`;

        const response = await axiosClient.post<ShiftResponse>(url, data);

        return response.data;
    } catch (error) {
        console.error('Failed to mark shift as started:', error);
        throw error;
    }
};

/**
 * Clock out from a shift
 * Changes status from 'ongoing' to 'completed'
 * Automatically calculates session duration
 * @param shiftId - The ID of the shift to clock out
 * @param data - Optional clock-out data
 * @returns Promise with updated shift response
 */
export const clockOut = async (
    shiftId: string,
    data: ClockOutRequest,
): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.post<ShiftResponse>(
            `${SHIFT_BASE}/${shiftId}/clock-out`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Failed to clock out:', error);
        throw error;
    }
};

/**
 * Update the status and action status of a shift
 * @param shiftId - The ID of the shift
 * @param data - Status update data
 * @returns Promise with updated shift response
 */
export const updateShiftStatus = async (
    shiftId: string,
    data: UpdateShiftStatusRequest
): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.patch<ShiftResponse>(
            `${SHIFT_BASE}/${shiftId}/status`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Failed to update shift status:', error);
        throw error;
    }
};

// ==================== Helper Functions ====================

/**
 * Helper function to get today's nearest shift
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with today's shifts (converted to array format)
 */
export const getTodayShifts = async (agencyId?: string, employeeId?: string): Promise<ShiftResponse> => {
    try {
        const response = await axiosClient.get<ShiftResponse>(
            `${SHIFT_BASE}/today`,
            { params: { agencyId, employeeId } }
        );

        return response.data
    } catch (error) {
        console.error('Failed to fetch today\'s shifts:', error);
        throw error;
    }
};

/**
 * Helper function to get all upcoming available shifts
 * @param limit - Optional limit on number of results (default: 20)
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with available shifts
 */
export const getAvailableShifts = async (limit: number = 20, agencyId?: string, employeeId?: string): Promise<ListShiftsResponse> => {
    try {
        const response = await axiosClient.get<ListShiftsResponse>(
            `${SHIFT_BASE}/upcoming`,
            { params: { agencyId, limit, employeeId } }
        );
        return response.data;
    } catch (error) {
        console.error('Failed to fetch upcoming shifts:', error);
        throw error;
    }
};

/**
 * Helper function to get ongoing shifts
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with ongoing shifts
 */
export const getOngoingShifts = async (agencyId?: string, employeeId?: string): Promise<ListShiftsResponse> => {
    return listShifts({ status: ShiftStatus.ONGOING, agencyId });
};

/**
 * Helper function to get completed shifts
 * @param limit - Optional limit on number of results
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with completed shifts
 */
export const getCompletedShifts = async (limit?: number, agencyId?: string, employeeId?: string): Promise<ListShiftsResponse> => {
    return listShifts({ status: ShiftStatus.COMPLETED, limit, agencyId, employeeId });
};

/**
 * Helper function to get previous shifts (completed/expired)
 * @param limit - Optional limit on number of results (default: 30)
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with previous shifts
 */
export const getPreviousShifts = async (limit: number = 30, agencyId?: string, employeeId?: string): Promise<ListShiftsResponse> => {
    try {
        const response = await axiosClient.get<ListShiftsResponse>(
            `${SHIFT_BASE}/previous`,
            { params: { agencyId, limit, employeeId } }
        );
        return response.data;
    } catch (error) {
        console.error('Failed to fetch previous shifts:', error);
        throw error;
    }
};

/**
 * Helper function to get pending shifts
 * @param limit - Optional limit on number of results
 * @param agencyId - Optional agency ID to filter by
 * @returns Promise with pending shifts
 */
export const getPendingShifts = async (limit?: number, agencyId?: string, employeeId?: string): Promise<ListShiftsResponse> => {
    return listShifts({ status: ShiftStatus.PENDING, limit, agencyId, employeeId });
};

// ==================== Seed/Test Data Functions ====================

/**
 * Seed the database with dummy shift data for testing
 * @param data - Optional configuration for shift counts
 * @returns Promise with seed summary
 */
export const seedShifts = async (data: SeedShiftsRequest = {}): Promise<SeedShiftsResponse> => {
    try {
        const response = await axiosClient.post<SeedShiftsResponse>(
            `${SHIFT_BASE}/seed`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Failed to seed shifts:', error);
        throw error;
    }
};

/**
 * Clear all shifts for the authenticated user
 * @returns Promise with cleared count
 */
export const clearShifts = async (): Promise<ClearShiftsResponse> => {
    try {
        const response = await axiosClient.delete<ClearShiftsResponse>(
            `${SHIFT_BASE}/clear`
        );

        return response.data;
    } catch (error) {
        console.error('Failed to clear shifts:', error);
        throw error;
    }
};

/**
 * Reset shifts - clear all existing and create fresh dummy data
 * @param data - Optional configuration for shift counts
 * @returns Promise with reset summary
 */
// ==================== Maintenance API ====================

export type AnomalyCode = "missed" | "incomplete_clock" | "late_clock_in" | "unassigned" | "invalid_time";

export interface ShiftAnomaly {
    id: string;
    agencyId: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    timeZone?: string | null;
    status: ShiftStatus;
    employeeId: string | null;
    clientId: string | null;
    assignedDsp: string | null;
    /** Resolved from clients collection (backend); optional on older APIs */
    clientName?: string | null;
    /** Resolved from employees / assignedDsp (backend); optional on older APIs */
    dspName?: string | null;
    anomalyCodes: AnomalyCode[];
}

export interface FetchAnomaliesParams {
    agencyId?: string;
    from: string;
    to: string;
    limit?: number;
    startAfter?: string;
}

export interface FetchAnomaliesResponse {
    success: boolean;
    anomalies: ShiftAnomaly[];
    hasNextPage: boolean;
    nextCursor: string | null;
}

export interface ShiftAuditRecord {
    id: string;
    shiftId: string;
    agencyId: string;
    actorUid: string;
    actorUserType: string;
    actorName: string | null;
    action: "create" | "clock_in" | "shift_started" | "clock_out" | "status_change" | "update" | "delete";
    changes: Record<string, { before: unknown; after: unknown }> | Record<string, unknown>;
    reason: string | null;
    ip: string | null;
    environment: string;
    timestamp: unknown;
}

export interface FetchAuditParams {
    agencyId?: string;
    shiftId?: string;
    limit?: number;
    startAfter?: string;
}

export interface FetchAuditResponse {
    success: boolean;
    audits: ShiftAuditRecord[];
    hasNextPage: boolean;
    nextCursor: string | null;
}

export const fetchShiftAnomalies = async (
    params: FetchAnomaliesParams,
    options?: { signal?: AbortSignal },
): Promise<FetchAnomaliesResponse> => {
    try {
        const response = await axiosClient.get<FetchAnomaliesResponse>(
            `${SHIFT_BASE}/maintenance/anomalies`,
            { params, signal: options?.signal }
        );
        return response.data;
    } catch (error) {
        console.error('Failed to fetch shift anomalies:', error);
        throw error;
    }
};

export const fetchShiftMaintenanceAudit = async (
    params: FetchAuditParams,
    options?: { signal?: AbortSignal },
): Promise<FetchAuditResponse> => {
    try {
        const response = await axiosClient.get<FetchAuditResponse>(
            `${SHIFT_BASE}/maintenance/audit`,
            { params, signal: options?.signal }
        );
        return response.data;
    } catch (error) {
        console.error('Failed to fetch shift maintenance audit:', error);
        throw error;
    }
};

// ==================== Dev / Seed Helpers ====================

export const resetShifts = async (data: SeedShiftsRequest = {}): Promise<ResetShiftsResponse> => {
    try {
        const response = await axiosClient.post<ResetShiftsResponse>(
            `${SHIFT_BASE}/reset`,
            data
        );

        return response.data;
    } catch (error) {
        console.error('Failed to reset shifts:', error);
        throw error;
    }
};
