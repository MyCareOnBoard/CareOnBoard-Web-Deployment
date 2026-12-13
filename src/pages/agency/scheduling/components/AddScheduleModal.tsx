import { AssignmentDecision, assignmentAcknowledgments, type AssignmentConsentDrafts } from "@/components/AssignmentDecision";
import { useAssignmentDecision } from "@/hooks/useAssignmentDecision";
import { assignmentDecisionError, parseAssignmentDecisions, type AssignmentDecision as Decision } from "@/lib/api/assignment-decision";
import { useAssignmentReview, useAssignmentReviewScope } from "@/hooks/useAssignmentReview";
import { assignmentReviewMetadata, assignmentSaveMessage, type AssignmentReviewEnvelope } from "@/lib/api/assignment-review";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { X, ChevronDown, Calendar, Upload, ChevronLeft, ChevronRight, FileText, Loader2, ExternalLink, Clock, UserRound } from "lucide-react";
import { DrawerNote, DrawerSection, DrawerSegmented, DRAWER_FIELD, DRAWER_PRIMARY, DRAWER_SECONDARY } from "@/components/agency/ScheduleDrawerParts";
import { ServiceHoursRemaining } from "./ServiceHoursRemaining";
import { clock24, formatDuration, scheduledMinutes } from "../shift-board";
import { Button } from "@/components/ui/button";
import TimePicker from "@/components/TimePicker";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, eachDayOfInterval as eachDayOfIntervalDateFns, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, parseISO, isValid } from "date-fns";
import type { Client, ClientService, ClientDsp } from "@/lib/api/clients";
import { EVV_EXEMPT_SCHEDULE_HINT, INTERMITTENT_SCHEDULE_HINT, serviceEvvDesignation } from "@/lib/service-evv-mode";
import { CoverageFields } from "@/components/CoverageFields";
import { COVERAGE, isValidSplit, resolveLineCoverage, type Coverage, type SplitMode } from "@/lib/coverage";
import { useAuth } from "@/utils/auth";
import { useToast } from "@/hooks/use-toast";
import { listShifts, Shift, ShiftStatus, createShift, ShiftType, SubmissionStatus, updateShift, CreateShiftRequest, ShiftActionStatus, ShiftLocation, formatShiftLocation, ShiftResponse, type ServiceLocationSource } from "@/lib/api/shifts";
import type { CreateActivityLogRequest } from "@/lib/api/employees";
import ScheduleSuccessModal from "./ScheduleSuccessModal";
import ScheduleSavedModal from "./ScheduleSavedModal";
import { DocumentType } from "@/lib/api/goals-and-documents";
import { findProgramGoalsDocument } from "@/lib/api/ci-tracker";
import { noteTypesForClientType, getNoteTitle, HHA_PERSONAL_CARE, HHA_SERVICE_LOG } from "@/lib/notes/noteTypes";
import { resolveHhaNoteType } from "@/pages/agency/scheduling/utils/resolveHhaNoteType";
import { getClientBasicInfo } from "@/lib/notes/clientBasicInfo";
import {
  ispOutcomesToDisplayText,
  parseIspOutcomesFromDisplayText,
  serializeIspOutcomesForShift,
} from "@/pages/agency/scheduling/isp-outcomes";
import { findOutcomeStatementsForServiceCode } from "@/pages/shared/client-management/utils/outcomeServices";
import { asProgram, programNoteDefaults } from "@/pages/agency/scheduling/program-note-defaults";
import { getClientServicesForOperations } from "@/pages/shared/client-management/utils/clientServicesForOperations";
import {
  sanitizeWeeklyPartsFromUnknown,
  weeklyDistributionFingerprintFromWd,
} from "@/pages/shared/client-management/utils/sdrWeeklyDistribution";
import {
  buildWeeklyDistributionSnapshot,
  createShiftsCapAware,
  describeWhyNoShiftsWouldBeBuilt,
  effectiveWeekdaySchedulesForShiftBuild,
  formatTotalDurationFromHours,
  formatWeeklyDistributionDropdownLabel,
  isOneTimeDateInSnapshot,
  isWeekdayEnabledForSchedule,
  recurringWeekdayDateRangeMismatchMessage,
  shiftDurationHoursFrom12h,
  validateScheduleAgainstWeeklyDistributionRow,
  weekdayIndicesInDateRange,
  type WeeklyDistributionSnapshot,
} from "@/pages/agency/scheduling/weeklyDistributionSchedule";
import { staffLabels } from "@/lib/roleLabel";
import type { AgencyMode } from "@/store/redux/agencyModeSlice";
import { CiOutingForm } from "@/components/ci/CiOutingForm";
import type {
  OperationalAgencyDataAdapter,
  OperationalClientOption,
} from "@/lib/operational-agency/types";

function tryParseServiceAuthDate(raw?: string): Date | null {
  if (!raw?.trim()) return null;
  const d = parseISO(raw.trim());
  return isValid(d) ? d : null;
}

/** Authorization ended before today's local calendar day (YYYY-MM-DD); no end date = not expired. */
function isServiceAuthorizationEndDatePast(service: ClientService): boolean {
  const raw = service.endAuthDate?.trim();
  if (!raw) return false;
  const dayPrefix = raw.slice(0, 10);
  const todayStr = format(new Date(), "yyyy-MM-dd");
  if (/^\d{4}-\d{2}-\d{2}$/.test(dayPrefix)) {
    return dayPrefix < todayStr;
  }
  const end = tryParseServiceAuthDate(raw);
  if (!end) return false;
  return format(end, "yyyy-MM-dd") < todayStr;
}

/** Date range for the grey line under the service field (and building block for picker rows). */
function formatServiceAuthorizationDatesSummary(service: ClientService): string {
  const start = tryParseServiceAuthDate(service.startAuthDate);
  const end = tryParseServiceAuthDate(service.endAuthDate);
  const fmt = (d: Date) => format(d, "MMM d, yyyy");
  if (start && end) return `${fmt(start)} – ${fmt(end)}`;
  if (start) return `From ${fmt(start)}`;
  if (end) return `Through ${fmt(end)}`;
  return "Not on file";
}

/** Secondary line in service picker: authorization window. */
function formatServiceAuthorizationLabel(service: ClientService): string {
  const summary = formatServiceAuthorizationDatesSummary(service);
  if (summary === "Not on file") return "Authorization dates not on file";
  if (summary.includes(" – ")) return `Authorized ${summary}`;
  return `Authorized ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
}

function pickSelectedServiceRow(
  services: ClientService[],
  data: Pick<ScheduleFormData, "serviceAuthorizationId" | "serviceCode">,
): ClientService | null {
  if (data.serviceAuthorizationId) {
    const byId = services.find((s) => s.id === data.serviceAuthorizationId);
    if (byId) return byId;
  }
  return services.find((s) => s.code === data.serviceCode) || null;
}

function oneTimePickerMonth(
  snapshot: WeeklyDistributionSnapshot,
  date: Date | null,
): Date {
  if (date && isOneTimeDateInSnapshot(date, snapshot)) {
    return startOfMonth(date);
  }
  return startOfMonth(snapshot.weekStart);
}

/** Server uses id and/or auth dates with serviceCode to pick the correct outcome row when codes repeat. */
function authDateToYmdUtc(raw?: string): string | undefined {
  if (!raw?.trim()) return undefined;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed.slice(0, 10))) {
    return trimmed.slice(0, 10);
  }
  const d = parseISO(trimmed);
  return isValid(d) ? d.toISOString().slice(0, 10) : undefined;
}

function serviceAuthorizationFieldsForApi(
  services: ClientService[],
  data: ScheduleFormData,
): Pick<
  CreateShiftRequest,
  "serviceAuthorizationId" | "serviceAuthStartDate" | "serviceAuthEndDate"
> {
  const svc = pickSelectedServiceRow(services, data);
  const id = (data.serviceAuthorizationId?.trim() || svc?.id?.trim()) || undefined;
  const start = authDateToYmdUtc(svc?.startAuthDate);
  const end = authDateToYmdUtc(svc?.endAuthDate);
  return {
    ...(id ? { serviceAuthorizationId: id } : {}),
    ...(start ? { serviceAuthStartDate: start } : {}),
    ...(end ? { serviceAuthEndDate: end } : {}),
  };
}

function shiftIspOutcomeApiValue(displayText: string): string | undefined {
  return serializeIspOutcomesForShift(parseIspOutcomesFromDisplayText(displayText));
}

/** The service row's own outcomes plus the ISP outcome statements it is listed under. */
function ispOutcomesForService(client: Client | null, svc: ClientService | null | undefined, serviceCode: string): string[] {
  const fromNested =
    client?.outcomes?.length && serviceCode
      ? findOutcomeStatementsForServiceCode(client.outcomes, serviceCode)
      : [];
  return [...new Set([...(svc?.outcomes ?? []), ...fromNested])].filter(Boolean);
}

function resolveIspOutcomeShiftPayload(
  client: Client | null,
  services: ClientService[],
  data: ScheduleFormData,
): string | undefined {
  const merged = ispOutcomesForService(client, pickSelectedServiceRow(services, data), data.serviceCode);
  if (merged.length > 0) {
    return serializeIspOutcomesForShift(merged);
  }
  return shiftIspOutcomeApiValue(data.ispOutcome);
}

function resolveIspOutcomeActivityLabel(
  client: Client | null,
  services: ClientService[],
  data: ScheduleFormData,
): string {
  const merged = ispOutcomesForService(client, pickSelectedServiceRow(services, data), data.serviceCode);
  if (merged.length) return merged.join("; ");
  return parseIspOutcomesFromDisplayText(data.ispOutcome).join("; ");
}

interface AddScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  agencyId: string;
  agencyName: string;
  agencyMode: AgencyMode | null;
  supportedClientTypes: readonly ("ddd" | "hha" | "sc")[];
  data: OperationalAgencyDataAdapter;
  onShiftsUpdated?: (shifts: Shift[]) => void;
  editData?: ScheduleFormData | null; // For edit mode
  mode?: "create" | "edit";
}

interface FormErrors {
  client?: string;
  serviceLocation?: string;
  serviceCode?: string;
  assignedDsp?: string;
  schedulingType?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  clockInTime?: string;
  clockOutTime?: string;
  weeklyDistribution?: string;
}

export interface ScheduleFormData {
  shiftId?: string;
  client: string;
  clientId: string;
  clientLocation: ShiftLocation | null;
  serviceLocationSource: ServiceLocationSource;
  assignedDsp: string;
  assignedDspId: string;
  billingRate: string;
  coverage?: Coverage;
  splitMode?: SplitMode | null;
  splitValue?: number | null;
  serviceCode: string;
  /** ClientService row id when authorizations are outcome-flattened (disambiguates duplicate codes). */
  serviceAuthorizationId?: string;
  notesType: string;
  comment?: string;
  schedulingType: "one-time" | "recurring" | "";
  date: Date | null;
  startDate: Date | null;
  endDate: Date | null;
  clockInTime: string;
  clockOutTime: string;
  ispOutcome: string;
  planOfCare: File | null;
  submissionStatus?: SubmissionStatus;
  selectedWeekdays?: WeekdaySchedule[];
  goalsType: string;
}

export interface WeekdaySchedule {
  day: string; // "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"
  dayIndex: number; // 0-6 (Sunday = 0)
  clockInTime: string;
  clockOutTime: string;
}

const WEEKDAY_OPTIONS = [
  { label: "Sat", dayIndex: 6 },
  { label: "Sun", dayIndex: 0 },
  { label: "Mon", dayIndex: 1 },
  { label: "Tues", dayIndex: 2 },
  { label: "Wed", dayIndex: 3 },
  { label: "Thu", dayIndex: 4 },
  { label: "Fri", dayIndex: 5 },
];

const WEEKDAY_LABEL_BY_INDEX = Object.fromEntries(
  WEEKDAY_OPTIONS.map((option) => [option.dayIndex, option.label]),
) as Record<number, string>;

// Plan-year goal documents a shift works toward. Annual updates are yearly reviews filled in on
// Goals & documents, not something a shift produces, so they aren't offered here.
const DDD_GOALS_TYPES: { id: string; title: string }[] = [
  { id: DocumentType.COMMUNITY_INCLUSION_INDIVIDUALIZED_GOALS, title: "Community Inclusion – Individualized Goals" },
  { id: DocumentType.DAY_HABILITATION_INDIVIDUALIZED_GOALS, title: "Day Habilitation – Individualized Goals" },
  { id: DocumentType.PREVOCATIONAL_TRAINING_INDIVIDUALIZED_GOALS, title: "Prevocational Training – Individualized Goals" },
  { id: DocumentType.NATURAL_SUPPORTS_TRAINING, title: "Natural Supports Training" },
];
/** Each of these is one document per client, shared by all of the client's shifts. */
const PER_CLIENT_GOALS_TYPES: ReadonlySet<string> = new Set(DDD_GOALS_TYPES.map((t) => t.id));


const initialFormData: ScheduleFormData = {
  client: "",
  clientId: "",
  clientLocation: null,
  serviceLocationSource: "primaryAddress",
  assignedDsp: "",
  assignedDspId: "",
  billingRate: "",
  coverage: "payer",
  splitMode: null,
  splitValue: null,
  serviceCode: "",
  serviceAuthorizationId: "",
  notesType: "",
  comment: "",
  schedulingType: "one-time",
  date: null,
  startDate: null,
  endDate: null,
  clockInTime: "",
  clockOutTime: "",
  ispOutcome: "",
  planOfCare: null,
  goalsType: "",
};

const weekDays = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

// Convert 12-hour format (e.g., "08:00:AM") to 24-hour format (e.g., "08:00")
const convertTo24Hour = (time12h: string): string => {
  if (!time12h) return "";

  // Handle formats like "08:00:AM", "08.00:AM", "8:00AM", etc.
  const match = time12h.match(/(\d{1,2})[.:](\d{2}):?(AM|PM)/i);
  if (!match) return "";

  let hours = parseInt(match[1]);
  const minutes = match[2];
  const period = match[3].toUpperCase();

  if (period === "PM" && hours !== 12) {
    hours += 12;
  } else if (period === "AM" && hours === 12) {
    hours = 0;
  }

  return `${hours.toString().padStart(2, "0")}:${minutes}`;
};

// Convert 24-hour format (e.g., "14:30") to 12-hour format (e.g., "02:30:PM")
const convertTo12Hour = (time24h: string): string => {
  if (!time24h) return "";

  const [hoursStr, minutes] = time24h.split(":");
  let hours = parseInt(hoursStr);
  const period = hours >= 12 ? "PM" : "AM";

  if (hours === 0) {
    hours = 12;
  } else if (hours > 12) {
    hours -= 12;
  }

  return `${hours.toString().padStart(2, "0")}:${minutes}:${period}`;
};

export default function AddScheduleModal({
  isOpen,
  onClose,
  agencyId,
  agencyName,
  agencyMode,
  supportedClientTypes,
  data,
  onShiftsUpdated,
  editData,
  mode = "create",
}: AddScheduleModalProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isHhaAgencyMode = agencyMode === "hha";
  const labels = staffLabels(agencyMode ? [agencyMode] : [...supportedClientTypes]);
  const [formData, setFormData] = useState<ScheduleFormData>(initialFormData);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** "Group outing": one community inclusion or day program outing, one shift per client. */
  const [groupOuting, setGroupOuting] = useState(false);
  const canScheduleOuting = mode !== "edit" && agencyMode !== "hha" && agencyMode !== "sc" && supportedClientTypes.includes("ddd");
  useEffect(() => { if (!isOpen) setGroupOuting(false); }, [isOpen]);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showNotesTypeDropdown, setShowNotesTypeDropdown] = useState(false);
  const [showGoalsTypeDropdown, setShowGoalsTypeDropdown] = useState(false);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [showAssignDspDropdown, setShowAssignDspDropdown] = useState(false);
  const [showServiceDropdown, setShowServiceDropdown] = useState(false);

  // Weekday scheduling state (for recurring schedules)
  const [selectedWeekdays, setSelectedWeekdays] = useState<WeekdaySchedule[]>([]);
  const [configuringWeekday, setConfiguringWeekday] = useState<{ day: string; dayIndex: number } | null>(null);
  const [selectedWeeklyDistributionIndex, setSelectedWeeklyDistributionIndex] = useState<number | null>(null);
  const [selectedDistributionSnapshot, setSelectedDistributionSnapshot] =
    useState<WeeklyDistributionSnapshot | null>(null);

  // API search states
  const [clientSearchResults, setClientSearchResults] = useState<OperationalClientOption[]>([]);
  const [selectedClientServices, setSelectedClientServices] = useState<ClientService[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isSearchingClients, setIsSearchingClients] = useState(false);

  // Debounce refs
  const clientSearchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const clientSearchAbortRef = useRef<AbortController | null>(null);
  const clientContextAbortRef = useRef<AbortController | null>(null);
  const staffContextAbortRef = useRef<AbortController | null>(null);
  const mutationAbortRef = useRef<AbortController | null>(null);
  const mutationGenerationRef = useRef(0);
  const mountedRef = useRef(true);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  /** Discards stale async results when the user selects another client quickly. */
  const latestClientSelectIdRef = useRef<string | null>(null);
  /** Discards stale `getEmployeeById` when service or DSP selection changes quickly. */
  const dspVerifyTokenRef = useRef(0);
  const serviceDropdownRef = useRef<HTMLDivElement>(null);

  const isCurrentMutation = useCallback((generation: number, controller: AbortController) => (
    mountedRef.current &&
    isOpenRef.current &&
    mutationGenerationRef.current === generation &&
    mutationAbortRef.current === controller &&
    !controller.signal.aborted
  ), []);

  const beginMutation = useCallback(() => {
    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    const generation = ++mutationGenerationRef.current;
    mutationAbortRef.current = controller;
    return { controller, generation };
  }, []);

  // Success / saved modals state
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [scheduledShiftInfo, setScheduledShiftInfo] = useState<{
    clientName: string;
    dspName: string;
    duration: string;
    date: string;
  } | null>(null);
  const [savedShiftInfo, setSavedShiftInfo] = useState<{
    clientName: string;
    dspName: string;
    date: string;
  } | null>(null);
  const [showUpdatedModal, setShowUpdatedModal] = useState(false);
  const [updatedShiftInfo, setUpdatedShiftInfo] = useState<{
    clientName: string;
    dspName: string;
    duration: string;
    date: string;
  } | null>(null);

  // Reset form when modal opens/closes or when editData changes
  useEffect(() => {
    isOpenRef.current = isOpen;
    mutationGenerationRef.current += 1;
    mutationAbortRef.current?.abort();
    clientContextAbortRef.current?.abort();
    staffContextAbortRef.current?.abort();
    dspVerifyTokenRef.current += 1;
    if (isOpen) {
      if (editData && mode === "edit") {
        setSelectedClient(null);
        setSelectedClientServices([]);
        setFormData({
          ...editData,
          serviceLocationSource: editData.serviceLocationSource || "primaryAddress",
        });

        // Fetch client data to populate services dropdown
        if (editData.clientId) {
          const requestKey = `${agencyId}:${editData.clientId}`;
          const controller = new AbortController();
          clientContextAbortRef.current = controller;
          latestClientSelectIdRef.current = requestKey;
          data.getClientSchedulingContext(editData.clientId, { signal: controller.signal })
            .then((client) => {
              if (
                controller.signal.aborted ||
                clientContextAbortRef.current !== controller ||
                latestClientSelectIdRef.current !== requestKey ||
                !mountedRef.current ||
                !isOpenRef.current ||
                client.id !== editData.clientId
              ) return;
              setSelectedClient(client);
              setSelectedClientServices((client.type === "ddd" && client.outcomes?.length ? client.outcomes.flatMap(outcome=>outcome.services??[]) : getClientServicesForOperations(client)));
            })
            .catch((error) => {
              if (controller.signal.aborted || clientContextAbortRef.current !== controller) return;
              console.error("Failed to fetch client for edit:", error);
            });
        }
      } else {
        setFormData(initialFormData);
      }
      setErrors({});
      setIsSubmitting(false);
      setClientSearchResults([]);
      setShowAssignDspDropdown(false);
      setShowServiceDropdown(false);
      setSelectedWeekdays([]);
      setConfiguringWeekday(null);
      setSelectedWeeklyDistributionIndex(null);
      setSelectedDistributionSnapshot(null);
      if (!(editData && mode === "edit")) {
        setSelectedClient(null);
        setSelectedClientServices([]);
      }
    }
  }, [agencyId, data, isOpen, editData, mode]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      isOpenRef.current = false;
      if (clientSearchTimeoutRef.current) clearTimeout(clientSearchTimeoutRef.current);
      clientSearchAbortRef.current?.abort();
      clientContextAbortRef.current?.abort();
      staffContextAbortRef.current?.abort();
      mutationAbortRef.current?.abort();
      mutationGenerationRef.current += 1;
      dspVerifyTokenRef.current += 1;
      latestClientSelectIdRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!showServiceDropdown) return;
    const handler = (e: MouseEvent) => {
      if (serviceDropdownRef.current && !serviceDropdownRef.current.contains(e.target as Node)) {
        setShowServiceDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showServiceDropdown]);

  /**
   * Build shift requests from form data
   * Handles both one-time and recurring schedules
   * For recurring schedules with selected weekdays, only creates shifts on those days
   */
  const reviewScope = useAssignmentReviewScope();
  const occurrenceIds = useRef(new Map<string, string>());
  const committedOccurrences = useRef(new Set<string>());
  const [decisionOverrides, setDecisionOverrides] = useState<Record<string, Decision>>({});
  const [consentDrafts, setConsentDrafts] = useState<AssignmentConsentDrafts>({});
  useEffect(() => {
    if (!isOpen) occurrenceIds.current.clear();
    committedOccurrences.current.clear();
    setDecisionOverrides({});
    setConsentDrafts({});
  }, [reviewScope, agencyId, agencyMode, isOpen]);
  const buildShiftRequests = (data: ScheduleFormData): CreateShiftRequest[] => {
    if (!agencyId || !data.assignedDspId) return [];

    const weekdaySchedulesForBuild = effectiveWeekdaySchedulesForShiftBuild({
      weekdaySchedules: selectedWeekdays,
      clockInTime: data.clockInTime,
      clockOutTime: data.clockOutTime,
      configuringWeekday,
    });

    const ispOutcomePayload = resolveIspOutcomeShiftPayload(selectedClient, selectedClientServices, data);
    const authFields = serviceAuthorizationFieldsForApi(selectedClientServices, data);
    const coverageFields: Pick<CreateShiftRequest, "coverage" | "splitMode" | "splitValue"> = {
      coverage: data.coverage ?? COVERAGE.PAYER,
      ...(data.coverage === COVERAGE.BOTH
        ? { splitMode: data.splitMode ?? "percentage", splitValue: data.splitValue ?? null }
        : {}),
    };
    const requests: CreateShiftRequest[] = [];

    if (data.schedulingType === "recurring" && data.startDate && data.endDate) {
      // Get all dates in the range
      const dateRange = eachDayOfIntervalDateFns({ start: data.startDate, end: data.endDate });

      // If weekdays are selected, filter dates by selected weekdays
      if (weekdaySchedulesForBuild.length > 0) {
        const selectedDayIndices = new Set(weekdaySchedulesForBuild.map(w => w.dayIndex));

        dateRange.forEach((date) => {
          const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday

          // Only create shift if this day is in selected weekdays
          if (selectedDayIndices.has(dayOfWeek)) {
            // Find the weekday schedule for this day to get its specific times
            const weekdaySchedule = weekdaySchedulesForBuild.find(w => w.dayIndex === dayOfWeek);

            if (weekdaySchedule) {
              const baseShiftData = {
                employeeId: data.assignedDspId,
                agencyId,
                location: data.clientLocation || "",
                serviceLocationSource: data.serviceLocationSource,
                startTime: weekdaySchedule.clockInTime,
                endTime: weekdaySchedule.clockOutTime,
                clientId: data.clientId,
                notesType: data.notesType || undefined,
                comment: data.comment || undefined,
                goalsType: data.goalsType || undefined,
                serviceCode: data.serviceCode,
                ...authFields,
                schedulingType: data.schedulingType,
                ispOutcome: ispOutcomePayload,
                assignedDsp: data.assignedDsp,
                status: ShiftStatus.PENDING,
                type: ShiftType.AUTOMATIC,
                submissionStatus: SubmissionStatus.DRAFT,
                date: format(date, "yyyy-MM-dd")
              };

              requests.push(baseShiftData);
            }
          }
        });
      } else {
        // No weekdays selected - create shifts for all days (existing behavior)
        dateRange.forEach((date) => {
          const baseShiftData = {
            employeeId: data.assignedDspId,
            agencyId,
            location: data.clientLocation || "",
            serviceLocationSource: data.serviceLocationSource,
            startTime: data.clockInTime,
            endTime: data.clockOutTime,
            clientId: data.clientId,
            notesType: data.notesType || undefined,
            comment: data.comment || undefined,
            goalsType: data.goalsType || undefined,
            serviceCode: data.serviceCode,
            ...authFields,
            schedulingType: data.schedulingType,
            ispOutcome: ispOutcomePayload,
            assignedDsp: data.assignedDsp,
            status: ShiftStatus.PENDING,
            type: ShiftType.AUTOMATIC,
            submissionStatus: SubmissionStatus.DRAFT,
            date: format(date, "yyyy-MM-dd")
          };

          requests.push(baseShiftData);
        });
      }
    } else if (data.date) {
      const weekdaySchedule =
        weekdaySchedulesForBuild.length === 1 ? weekdaySchedulesForBuild[0] : null;
      const baseShiftData = {
        employeeId: data.assignedDspId,
        agencyId,
        location: data.clientLocation || "",
        serviceLocationSource: data.serviceLocationSource,
        startTime: weekdaySchedule?.clockInTime || data.clockInTime,
        endTime: weekdaySchedule?.clockOutTime || data.clockOutTime,
        clientId: data.clientId,
        notesType: data.notesType || undefined,
        comment: data.comment || undefined,
        goalsType: data.goalsType || undefined,
        serviceCode: data.serviceCode,
        ...authFields,
        schedulingType: data.schedulingType,
        ispOutcome: ispOutcomePayload,
        assignedDsp: data.assignedDsp,
        status: ShiftStatus.PENDING,
        type: ShiftType.AUTOMATIC,
        submissionStatus: SubmissionStatus.DRAFT,
        date: format(data.date, "yyyy-MM-dd")
      };

      requests.push(baseShiftData);
    }

    return requests.map((r) => {
      const key = JSON.stringify([reviewScope, agencyId, r.clientId, r.employeeId, r.serviceAuthorizationId, r.serviceCode, r.date, r.startTime, r.endTime]);
      if (!occurrenceIds.current.has(key)) occurrenceIds.current.set(key, crypto.randomUUID());
      return { ...r, ...coverageFields, id: mode === "edit" ? data.shiftId : occurrenceIds.current.get(key) };
    }).filter(request => !request.id || !committedOccurrences.current.has(request.id));
  };

  // Search clients with debouncing
  const handleClientSearch = useCallback(async (query: string) => {
    // Clear existing timeout
    if (clientSearchTimeoutRef.current) {
      clearTimeout(clientSearchTimeoutRef.current);
    }

    // If query is too short, clear results
    if (query.trim().length < 2) {
      clientSearchAbortRef.current?.abort();
      setIsSearchingClients(false);
      setClientSearchResults([]);
      setShowClientDropdown(false);
      return;
    }

    // Debounce the search
    clientSearchTimeoutRef.current = setTimeout(async () => {
      const controller = new AbortController();
      try {
        setIsSearchingClients(true);
        clientSearchAbortRef.current?.abort();
        clientSearchAbortRef.current = controller;
        const results = await data.searchClients({
          search: query,
          mode: agencyMode ?? undefined,
          limit: 50,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setClientSearchResults(results.items);
        setShowClientDropdown(results.items.length > 0);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Failed to search clients:", error);
        setClientSearchResults([]);
      } finally {
        if (clientSearchAbortRef.current === controller && !controller.signal.aborted) {
          setIsSearchingClients(false);
        }
      }
    }, 300);
  }, [agencyMode, data]);

  const getClientServiceAddress = (
    client: Client,
    source: ServiceLocationSource,
  ): ShiftLocation | null => {
    const selectedAddress = client[source];
    if (selectedAddress) {
      return {
        address: selectedAddress.address || selectedAddress.line1,
        countyState: selectedAddress.countyState || [selectedAddress.city, selectedAddress.state].filter(Boolean).join(", "),
        zipCode: selectedAddress.zipCode || selectedAddress.postalCode,
        latlon: selectedAddress.location,
      };
    }

    if (source === "secondaryAddress") return null;
    const fallback: ShiftLocation = {
      address: client.address,
      countyState: client.countyState,
      zipCode: client.zipCode,
      latlon: client.location,
    };

    if (fallback.address || fallback.countyState || fallback.zipCode || fallback.latlon) {
      return fallback;
    }

    return null;
  };

  const payrollServiceDateKeyFor = (schedule: ScheduleFormData): string | null => {
    const serviceDate = schedule.schedulingType === "recurring"
      ? schedule.startDate
      : schedule.date;
    return serviceDate && isValid(serviceDate) ? format(serviceDate, "yyyy-MM-dd") : null;
  };

  const isConfirmedPayrollServiceLocation = (
    client: Client,
    source: ServiceLocationSource,
    serviceDateKey: string | null,
  ): boolean => {
    const confirmation = client.payrollServiceLocations?.find(
      (location) => location.source === source,
    );
    return confirmation?.attestedActualServiceLocation === true
      && /^\d{4}-\d{2}-\d{2}$/.test(confirmation.effectiveFrom)
      && (!serviceDateKey || confirmation.effectiveFrom <= serviceDateKey);
  };

  const handleClientSelect = (clientOption: OperationalClientOption) => {
    const requestKey = `${agencyId}:${clientOption.id}`;
    const controller = new AbortController();
    clientContextAbortRef.current?.abort();
    clientContextAbortRef.current = controller;
    latestClientSelectIdRef.current = requestKey;
    dspVerifyTokenRef.current += 1;
    setShowAssignDspDropdown(false);
    setShowServiceDropdown(false);

    setFormData((prev) => ({
      ...prev,
      client: clientOption.name,
      clientId: clientOption.id,
      clientLocation: null,
      serviceLocationSource: "primaryAddress",
      serviceCode: "",
      serviceAuthorizationId: "",
      assignedDsp: "",
      assignedDspId: "",
      billingRate: "",
      ispOutcome: "",
      notesType: "",
      goalsType: "",
    }));
    setSelectedClient(null);
    setSelectedClientServices([]);
    setSelectedWeeklyDistributionIndex(null);
    setSelectedDistributionSnapshot(null);
    setShowClientDropdown(false);
    setClientSearchResults([]);
    void data.getClientSchedulingContext(clientOption.id, { signal: controller.signal })
      .then((client) => {
        if (
          controller.signal.aborted ||
          clientContextAbortRef.current !== controller ||
          latestClientSelectIdRef.current !== requestKey ||
          !mountedRef.current ||
          !isOpenRef.current
        ) return;
        const coverage = resolveLineCoverage(null, client);
        setFormData((prev) => {
          const serviceDateKey = payrollServiceDateKeyFor(prev);
          const source = (["primaryAddress", "secondaryAddress"] as const).find((candidate) => (
            isConfirmedPayrollServiceLocation(client, candidate, serviceDateKey)
            && getClientServiceAddress(client, candidate)
          ));
          return {
            ...prev,
            client: `${client.firstName || ""} ${client.lastName || ""}`.trim() || clientOption.name,
            clientLocation: source ? getClientServiceAddress(client, source) : null,
            serviceLocationSource: source || "primaryAddress",
            coverage: coverage.coverage,
            splitMode: coverage.splitMode,
            splitValue: coverage.splitValue,
          };
        });
        setSelectedClient(client);
        setSelectedClientServices((client.type === "ddd" && client.outcomes?.length ? client.outcomes.flatMap(outcome=>outcome.services??[]) : getClientServicesForOperations(client)));
      })
      .catch((error) => {
        if (
          controller.signal.aborted ||
          clientContextAbortRef.current !== controller ||
          latestClientSelectIdRef.current !== requestKey ||
          !mountedRef.current ||
          !isOpenRef.current
        ) return;
        console.error("Failed to load selected client:", error);
        toast({
          title: "Couldn't load client details",
          description: "Choose the client again or try another client.",
          variant: "destructive",
        });
      });
  };

  // Calendar days calculation
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
    const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [currentMonth]);

  const isHhaClient = selectedClient?.type === "hha";
  const rawCareerServices=selectedClient?.outcomes?.length?selectedClient.outcomes.flatMap(outcome=>outcome.services??[]):selectedClient?.services??[];
  const exactCareerRows=rawCareerServices.filter(row=>row.id===formData.serviceAuthorizationId);
  const isCareerService=agencyMode!=='sc'&&selectedClient?.type==='ddd'&&exactCareerRows.length===1&&exactCareerRows[0].code==='H2023-CAREER';
  const autoCareerType=isCareerService&&(mode!=='edit'||editData?.notesType==='career-planning');
  const notesAutoResolved = isHhaClient || isHhaAgencyMode || autoCareerType;

  const effectiveClientType = agencyMode === "sc" ? selectedClient?.type ?? "ddd" : agencyMode ?? selectedClient?.type;
  const noteTypes = useMemo(
    () => (effectiveClientType ? noteTypesForClientType(effectiveClientType).filter(type=>type.id!=="career-planning") : []),
    [effectiveClientType],
  );
  const goalsTypes = useMemo(
    () => (effectiveClientType === "ddd" ? DDD_GOALS_TYPES : []),
    [effectiveClientType],
  );

  const selectedService = useMemo(
    () => pickSelectedServiceRow(selectedClientServices, formData),
    [selectedClientServices, formData.serviceAuthorizationId, formData.serviceCode],
  );

  const hasAnySelectableService = useMemo(
    () => selectedClientServices.some((s) => !isServiceAuthorizationEndDatePast(s) && serviceEvvDesignation(s) !== "intermittent"),
    [selectedClientServices],
  );

  // HHA shifts auto-resolve their note type from the selected service instead of
  // the scheduler picking one. Personal Care services get the checklist note;
  // every other HHA service gets the activity-log note.
  const resolvedHhaNoteType = useMemo(
    () =>
      isHhaClient && selectedService
        ? resolveHhaNoteType(selectedService.serviceType, selectedService.code)
        : "",
    [isHhaClient, selectedService],
  );

  // Persist the resolved note type onto formData.notesType so it flows into the
  // shift request (shift.notesType, read at clock-out) and the activity log.
  // Only clear a stale HHA type once a DDD client is actually loaded — guarding
  // against the async gap on edit, where selectedClient is briefly null.
  useEffect(() => {
    if (autoCareerType) {
      setFormData(prev=>prev.notesType==='career-planning'?prev:{...prev,notesType:'career-planning'});
    } else if (mode!=='edit' && !isCareerService && formData.notesType==='career-planning') {
      setFormData(prev=>({...prev,notesType:''}));
    } else if (isHhaClient) {
      setFormData((prev) =>
        prev.notesType === resolvedHhaNoteType
          ? prev
          : { ...prev, notesType: resolvedHhaNoteType },
      );
    } else if (selectedClient && selectedClient.type !== "hha") {
      setFormData((prev) =>
        prev.notesType === HHA_PERSONAL_CARE || prev.notesType === HHA_SERVICE_LOG
          ? { ...prev, notesType: "" }
          : prev,
      );
    }
  }, [isHhaClient, resolvedHhaNoteType, selectedClient, autoCareerType, isCareerService, mode, formData.notesType]);

  const serviceTriggerLabel = useMemo(() => {
    if (selectedClientServices.length === 0) return "No services available";
    if (!hasAnySelectableService) {
      return selectedClientServices.some((sv) => !isServiceAuthorizationEndDatePast(sv))
        ? "Intermittent services only"
        : "No active authorizations";
    }
    if (!formData.serviceAuthorizationId && !formData.serviceCode) return "Select service";
    const s = selectedService;
    if (!s) return "Select service";
    return s.name ? `${s.name} — ${s.code}` : s.code;
  }, [
    selectedClientServices,
    hasAnySelectableService,
    formData.serviceAuthorizationId,
    formData.serviceCode,
    selectedService,
  ]);

  /** Read-only copy shown in the modal: always the selected service's outcomes when available. */
  const ispOutcomeDisplay = useMemo(() => {
    if (isHhaClient) return "";
    const outcomes = ispOutcomesForService(selectedClient, selectedService, formData.serviceCode);
    if (outcomes.length > 0) return ispOutcomesToDisplayText(outcomes);
    if (!formData.serviceCode) return "";
    return formData.ispOutcome;
  }, [isHhaClient, selectedClient, selectedService, formData.serviceCode, formData.ispOutcome]);

  const weeklyDistributionFingerprint = useMemo(() => {
    if (isHhaClient) return "";
    return weeklyDistributionFingerprintFromWd(selectedService?.sdrWeeklyDistribution);
  }, [isHhaClient, selectedService?.sdrWeeklyDistribution]);

  const weeklyDistributionRows = useMemo(() => {
    if (isHhaClient) return [];
    const parts = sanitizeWeeklyPartsFromUnknown(selectedService?.sdrWeeklyDistribution);
    return parts?.fullSanitizedRows ?? [];
  }, [isHhaClient, selectedService?.id, weeklyDistributionFingerprint]);

  const weeklyDistributionOptions = useMemo(
    () =>
      weeklyDistributionRows.map((row, index) => ({
        index,
        label: formatWeeklyDistributionDropdownLabel(row),
      })),
    [weeklyDistributionRows],
  );

  const weeklyDistributionStandardLine = useMemo(() => {
    const line = selectedService?.sdrWeeklyDistribution?.standardLine;
    return typeof line === "string" ? line.trim() : "";
  }, [selectedService?.sdrWeeklyDistribution?.standardLine]);

  const showWeeklyDistributionPicker = !isHhaClient && weeklyDistributionRows.length > 0;

  const sdrWeekdayIndices = useMemo(() => {
    if (!selectedDistributionSnapshot) return null;
    return weekdayIndicesInDateRange(
      selectedDistributionSnapshot.weekStart,
      selectedDistributionSnapshot.weekEnd,
    );
  }, [selectedDistributionSnapshot]);

  const enabledWeekdayIndices = useMemo(() => {
    if (formData.schedulingType === "one-time") {
      if (sdrWeekdayIndices) return sdrWeekdayIndices;
      if (formData.date) return new Set([formData.date.getDay()]);
      return new Set<number>();
    }
    if (formData.startDate && formData.endDate) {
      return weekdayIndicesInDateRange(formData.startDate, formData.endDate);
    }
    return new Set(WEEKDAY_OPTIONS.map((weekday) => weekday.dayIndex));
  }, [
    formData.schedulingType,
    formData.date,
    formData.startDate,
    formData.endDate,
    sdrWeekdayIndices,
  ]);

  const effectiveWeekdaySchedules = useMemo(
    () =>
      effectiveWeekdaySchedulesForShiftBuild({
        weekdaySchedules: selectedWeekdays,
        clockInTime: formData.clockInTime,
        clockOutTime: formData.clockOutTime,
        configuringWeekday,
      }),
    [selectedWeekdays, formData.clockInTime, formData.clockOutTime, configuringWeekday],
  );

  const getWeeklyDistributionValidationError = useCallback((): string | null => {
    if (selectedWeeklyDistributionIndex === null || !selectedDistributionSnapshot) {
      return null;
    }
    const result = validateScheduleAgainstWeeklyDistributionRow({
      formData,
      snapshot: selectedDistributionSnapshot,
      weekdaySchedules: effectiveWeekdaySchedules,
    });
    return result.ok ? null : result.message;
  }, [
    formData,
    selectedWeeklyDistributionIndex,
    selectedDistributionSnapshot,
    effectiveWeekdaySchedules,
  ]);

  const weeklyDistributionCapError = useMemo(
    () => getWeeklyDistributionValidationError(),
    [getWeeklyDistributionValidationError],
  );

  const verifyAndApplyDsp = useCallback(
    async (dspId: string, dspName: string) => {
      const token = ++dspVerifyTokenRef.current;
      if (!dspId) {
        setFormData((prev) => ({ ...prev, assignedDsp: "", assignedDspId: "" }));
        return;
      }
      try {
        staffContextAbortRef.current?.abort();
        const controller = new AbortController();
        staffContextAbortRef.current = controller;
        const emp = await data.getStaffSchedulingContext(dspId, { signal: controller.signal });
        if (
          token !== dspVerifyTokenRef.current ||
          controller.signal.aborted ||
          staffContextAbortRef.current !== controller ||
          !mountedRef.current ||
          !isOpenRef.current
        ) return;
        if (emp.workAvailability !== true) {
          setFormData((prev) => ({ ...prev, assignedDsp: "", assignedDspId: "" }));
          toast({
            title: `Assigned ${labels.noun} unavailable`,
            description:
              `The ${labels.noun} assigned to this service is currently unavailable, please select another.`,
            variant: "destructive",
          });
          return;
        }
        setFormData((prev) => ({ ...prev, assignedDsp: dspName, assignedDspId: dspId }));
      } catch {
        if (token !== dspVerifyTokenRef.current || !mountedRef.current || !isOpenRef.current) return;
        setFormData((prev) => ({ ...prev, assignedDsp: "", assignedDspId: "" }));
        toast({
          title: `Could not verify assigned ${labels.noun}`,
          description: `Choose another ${labels.noun} from this service's assigned list, or update staff on the client record.`,
          variant: "destructive",
        });
      }
    },
    [data, toast, labels.noun],
  );

  const handleServiceRowChange = useCallback(
    (value: string) => {
      dspVerifyTokenRef.current += 1;
      const service = selectedClientServices.find((s) => s.id === value);
      const outcomes = service?.outcomes || [];
      const assigned = service?.assignedDsps;
      const onlyDsp = assigned?.length === 1 ? assigned[0] : null;

      setFormData((prev) => ({
        ...prev,
        ...(selectedClient?.type === "ddd" && agencyMode !== "hha"
          ? programNoteDefaults(asProgram(service ? selectedClient?.serviceProgramKeys?.[service.id]?.key : null), prev)
          : {}),
        serviceAuthorizationId: value,
        serviceCode: service?.code || "",
        billingRate: service?.clientRate || "",
        ispOutcome: ispOutcomesToDisplayText(outcomes),
        assignedDsp: "",
        assignedDspId: "",
      }));
      setShowAssignDspDropdown(false);

      if (onlyDsp?.id) {
        void verifyAndApplyDsp(onlyDsp.id, onlyDsp.name ?? "");
      }
      setShowServiceDropdown(false);
      setSelectedWeeklyDistributionIndex(null);
      setSelectedDistributionSnapshot(null);
    },
    [selectedClientServices, verifyAndApplyDsp, selectedClient?.type, agencyMode],
  );

  const handleWeeklyDistributionChange = useCallback(
    (value: string) => {
      clearError("weeklyDistribution");
      if (value === "manual") {
        setSelectedWeeklyDistributionIndex(null);
        setSelectedDistributionSnapshot(null);
        return;
      }
      const index = Number.parseInt(value, 10);
      const row = weeklyDistributionRows[index];
      if (!row) return;
      const snapshot = buildWeeklyDistributionSnapshot(row);
      setSelectedWeeklyDistributionIndex(index);
      setSelectedDistributionSnapshot(snapshot);
      if (snapshot) {
        if (formData.schedulingType === "one-time") {
          setCurrentMonth(startOfMonth(snapshot.weekStart));
        }
        setFormData((prev) => {
          if (prev.schedulingType === "one-time") {
            return { ...prev, date: null };
          }
          return {
            ...prev,
            startDate: snapshot.weekStart,
            endDate: snapshot.weekEnd,
          };
        });
        setSelectedWeekdays([]);
        setConfiguringWeekday(null);
        clearError("startDate");
        clearError("endDate");
        clearError("date");
      }
    },
    [weeklyDistributionRows, formData.schedulingType],
  );

  const handleAssignedDspRowSelect = useCallback(
    (dsp: ClientDsp) => {
      void verifyAndApplyDsp(dsp.id, dsp.name);
    },
    [verifyAndApplyDsp],
  );

  const pocDocument = useMemo(() => {
    if (!selectedClient?.documents) return null;
    return selectedClient.documents.find((doc) => doc.key === "poc") || null;
  }, [selectedClient]);

  const handleDateSelect = (date: Date) => {
    setFormData(prev => ({ ...prev, date }));
    setShowDatePicker(false);
    clearError("date");
  };

  const openOneTimeDatePicker = useCallback(() => {
    if (selectedDistributionSnapshot) {
      setCurrentMonth(oneTimePickerMonth(selectedDistributionSnapshot, formData.date));
    }
    setShowDatePicker((prev) => !prev);
  }, [selectedDistributionSnapshot, formData.date]);

  const handleStartDateSelect = (date: Date) => {
    setFormData(prev => ({ ...prev, startDate: date }));
    setShowStartDatePicker(false);
    clearError("startDate");
  };

  const handleEndDateSelect = (date: Date) => {
    setFormData(prev => ({ ...prev, endDate: date }));
    setShowEndDatePicker(false);
    clearError("endDate");
  };

  // Handle weekday toggle
  const handleWeekdayToggle = (day: string, dayIndex: number) => {
    if (
      !isWeekdayEnabledForSchedule({
        schedulingType: formData.schedulingType,
        dayIndex,
        date: formData.date,
        startDate: formData.startDate,
        endDate: formData.endDate,
        snapshot: selectedDistributionSnapshot,
      })
    ) {
      return;
    }

    if (
      formData.schedulingType === "one-time" &&
      selectedDistributionSnapshot
    ) {
      for (const d of eachDayOfInterval({
        start: selectedDistributionSnapshot.weekStart,
        end: selectedDistributionSnapshot.weekEnd,
      })) {
        if (d.getDay() === dayIndex) {
          setConfiguringWeekday(null);
          setFormData((prev) => ({ ...prev, date: d }));
          clearError("date");
          return;
        }
      }
      return;
    }

    const existing = selectedWeekdays.find(w => w.dayIndex === dayIndex);

    if (existing) {
      if (configuringWeekday?.dayIndex === dayIndex) {
        setSelectedWeekdays(prev => prev.filter(w => w.dayIndex !== dayIndex));
        setConfiguringWeekday(null);
        setFormData(prev => ({ ...prev, clockInTime: "", clockOutTime: "" }));
        return;
      }
      setConfiguringWeekday({ day, dayIndex });
      setFormData(prev => ({
        ...prev,
        clockInTime: existing.clockInTime,
        clockOutTime: existing.clockOutTime,
      }));
      return;
    } else {
      // Start configuring this weekday
      setConfiguringWeekday({ day, dayIndex });
      // Reset clock times for this new weekday
      setFormData(prev => ({ ...prev, clockInTime: "", clockOutTime: "" }));
    }
  };

  // When clock in/out times are set and we're configuring a weekday, add it to selected weekdays
  useEffect(() => {
    if (configuringWeekday && formData.clockInTime && formData.clockOutTime) {
      // Add the configured weekday to selected weekdays
      setSelectedWeekdays(prev => {
        // Check if it already exists
        const existing = prev.find(w => w.dayIndex === configuringWeekday.dayIndex);
        if (existing) {
          // Update existing
          return prev.map(w =>
            w.dayIndex === configuringWeekday.dayIndex
              ? { ...w, clockInTime: formData.clockInTime, clockOutTime: formData.clockOutTime }
              : w
          );
        } else {
          const entry = {
            day: configuringWeekday.day,
            dayIndex: configuringWeekday.dayIndex,
            clockInTime: formData.clockInTime,
            clockOutTime: formData.clockOutTime,
          };
          if (formData.schedulingType === "one-time") {
            return [entry];
          }
          return [...prev, entry];
        }
      });

      // Clear configuring state
      setConfiguringWeekday(null);
    }
  }, [configuringWeekday, formData.clockInTime, formData.clockOutTime, formData.schedulingType]);

  // Keep a lone selected weekday in sync with the clock pickers
  useEffect(() => {
    if (configuringWeekday || selectedWeekdays.length !== 1) return;
    if (!formData.clockInTime || !formData.clockOutTime) return;
    const only = selectedWeekdays[0];
    if (
      only.clockInTime === formData.clockInTime &&
      only.clockOutTime === formData.clockOutTime
    ) {
      return;
    }
    setSelectedWeekdays([
      {
        ...only,
        clockInTime: formData.clockInTime,
        clockOutTime: formData.clockOutTime,
      },
    ]);
  }, [
    configuringWeekday,
    selectedWeekdays,
    formData.clockInTime,
    formData.clockOutTime,
  ]);

  // Drop weekdays (and in-progress config) that fall outside the recurring date range
  useEffect(() => {
    if (
      formData.schedulingType !== "recurring" ||
      !formData.startDate ||
      !formData.endDate
    ) {
      return;
    }
    const allowed = weekdayIndicesInDateRange(formData.startDate, formData.endDate);
    setSelectedWeekdays((prev) => {
      const next = prev.filter((w) => allowed.has(w.dayIndex));
      return next.length === prev.length ? prev : next;
    });
    setConfiguringWeekday((current) => {
      if (current && !allowed.has(current.dayIndex)) {
        setFormData((prev) => ({ ...prev, clockInTime: "", clockOutTime: "" }));
        return null;
      }
      return current;
    });
  }, [formData.schedulingType, formData.startDate, formData.endDate]);

  // Sync SDR dates, one-time weekday selection, and clear out-of-range one-time dates
  useEffect(() => {
    if (formData.schedulingType === "recurring" && selectedDistributionSnapshot) {
      if (!formData.startDate || !formData.endDate) {
        setFormData((prev) => ({
          ...prev,
          startDate: prev.startDate ?? selectedDistributionSnapshot.weekStart,
          endDate: prev.endDate ?? selectedDistributionSnapshot.weekEnd,
        }));
      }
      return;
    }

    if (formData.schedulingType !== "one-time") return;

    if (
      selectedDistributionSnapshot &&
      formData.date &&
      !isOneTimeDateInSnapshot(formData.date, selectedDistributionSnapshot)
    ) {
      setFormData((prev) => ({ ...prev, date: null }));
      return;
    }

    if (!formData.date) return;

    const dayIndex = formData.date.getDay();
    const label = WEEKDAY_LABEL_BY_INDEX[dayIndex] ?? dayIndex.toString();

    setSelectedWeekdays((prev) => {
      const existing = prev.find((w) => w.dayIndex === dayIndex);
      const nextEntry: WeekdaySchedule = {
        day: label,
        dayIndex,
        clockInTime: existing?.clockInTime || formData.clockInTime || "",
        clockOutTime: existing?.clockOutTime || formData.clockOutTime || "",
      };
      if (
        prev.length === 1 &&
        prev[0].dayIndex === dayIndex &&
        prev[0].clockInTime === nextEntry.clockInTime &&
        prev[0].clockOutTime === nextEntry.clockOutTime
      ) {
        return prev;
      }
      return [nextEntry];
    });

    setConfiguringWeekday((current) => {
      if (current && current.dayIndex !== dayIndex) {
        return null;
      }
      return current;
    });
  }, [
    formData.schedulingType,
    formData.date,
    formData.startDate,
    formData.endDate,
    formData.clockInTime,
    formData.clockOutTime,
    selectedDistributionSnapshot,
  ]);

  const payrollClient = selectedClient?.id === formData.clientId ? selectedClient : null;
  const payrollServiceDateKey = payrollServiceDateKeyFor(formData);
  const savedEditServiceDateKey = editData ? payrollServiceDateKeyFor(editData) : null;
  const hasUnchangedEditServiceContext = mode === "edit"
    && Boolean(editData)
    && formData.clientId === editData?.clientId
    && payrollServiceDateKey === savedEditServiceDateKey;
  const payrollLocationOptions = payrollClient
    ? (["primaryAddress", "secondaryAddress"] as const).flatMap((source) => {
        const savedEditSource = editData?.serviceLocationSource || "primaryAddress";
        const isSavedEditLocation = hasUnchangedEditServiceContext
          && source === savedEditSource
          && Boolean(editData?.clientLocation);
        const isConfirmedAndEffective = isConfirmedPayrollServiceLocation(
          payrollClient,
          source,
          payrollServiceDateKey,
        );
        if (!isSavedEditLocation && !isConfirmedAndEffective) return [];
        const location = isSavedEditLocation
          ? editData?.clientLocation
          : getClientServiceAddress(payrollClient, source);
        if (!location) return [];
        return [{
          source,
          location,
          prefix: source === "primaryAddress" ? "Primary address" : "Secondary address",
          editLabel: mode !== "edit"
            ? ""
            : isSavedEditLocation
              ? " — saved for this shift"
              : " — switch payroll location",
        }];
      })
    : [];
  const selectedPayrollLocationOption = payrollLocationOptions.find(
    (option) => option.source === formData.serviceLocationSource,
  );
  const hasSelectedPayrollLocation = Boolean(selectedPayrollLocationOption);

  // Form validation
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    // Client validation
    if (!formData.client.trim()) {
      newErrors.client = "Choose a client.";
    } else if (!formData.clientId.trim()) {
      newErrors.client = "Choose a client from the search results.";
    } else if (!payrollClient) {
      newErrors.client = "Wait for the selected client details to finish loading.";
    } else if (!hasSelectedPayrollLocation) {
      newErrors.serviceLocation = payrollLocationOptions.length === 0
        ? "Confirm a client payroll service location that is effective on the shift date."
        : "Choose a payroll service location for this shift.";
    }

    if (formData.clientId && !formData.serviceCode.trim()) {
      newErrors.serviceCode = "Service is required";
    }

    if (
      formData.clientId &&
      formData.serviceCode.trim() &&
      selectedService &&
      isServiceAuthorizationEndDatePast(selectedService)
    ) {
      newErrors.serviceCode = "This authorization has ended. Choose an active service.";
    } else if (formData.clientId && selectedService && serviceEvvDesignation(selectedService) === "intermittent") {
      newErrors.serviceCode = "This service is intermittent for this client, so it can't be scheduled. Staff record it with a manual timesheet.";
    }

    // Assigned DSP validation
    if (!formData.assignedDsp.trim()) {
      newErrors.assignedDsp = `Assigned ${labels.noun} is required`;
    }

    // Scheduling type validation
    if (!formData.schedulingType) {
      newErrors.schedulingType = "Please select a scheduling type";
    }

    // Date validation based on scheduling type
    if (formData.schedulingType === "one-time") {
      if (!formData.date) {
        newErrors.date = "Please select a date";
      } else if (
        selectedDistributionSnapshot &&
        !isOneTimeDateInSnapshot(formData.date, selectedDistributionSnapshot)
      ) {
        newErrors.date = "Date must fall within the selected weekly distribution week";
      }
    } else if (formData.schedulingType === "recurring") {
      if (!formData.startDate) {
        newErrors.startDate = "Please select a starting date";
      }
      if (!formData.endDate) {
        newErrors.endDate = "Please select an end date";
      }
      if (formData.startDate && formData.endDate && formData.startDate > formData.endDate) {
        newErrors.endDate = "End date must be after start date";
      }
    }

    // Clock time validation
    if (selectedWeekdays.length > 0) {
      // When weekdays are selected, validate each weekday has times
      const invalidWeekdays = selectedWeekdays.filter(w => !w.clockInTime || !w.clockOutTime);
      if (invalidWeekdays.length > 0) {
        newErrors.clockInTime = `Please set times for all selected weekdays`;
      }

      // Check if a weekday is currently being configured
      if (configuringWeekday) {
        newErrors.clockInTime = `Please finish setting times for ${configuringWeekday.day} or deselect it`;
      }
    } else {
      // Without selected weekdays, validate general times
      if (!formData.clockInTime) {
        newErrors.clockInTime = "Please select a clock in time";
      }
      if (!formData.clockOutTime) {
        newErrors.clockOutTime = "Please select a clock out time";
      }
    }

    const distributionError = getWeeklyDistributionValidationError();
    if (distributionError) {
      newErrors.weeklyDistribution = distributionError;
    }

    const weekdayRangeMismatch = recurringWeekdayDateRangeMismatchMessage({
      formData,
      weekdaySchedules: effectiveWeekdaySchedules,
      weekdayLabelByIndex: WEEKDAY_LABEL_BY_INDEX,
    });
    if (weekdayRangeMismatch) {
      newErrors.startDate = weekdayRangeMismatch;
    }

    if (!formData.assignedDspId.trim() && formData.assignedDsp.trim()) {
      newErrors.assignedDsp =
        `Select an assigned ${labels.noun} from the service list. The chosen ${labels.noun} must be linked to an employee record.`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Clear specific error when field is updated
  const clearError = (field: keyof FormErrors) => {
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  // Check if form is valid (for disabling submit button)
  const isFormValid = useMemo(() => {
    // Client validation
    if (!formData.client.trim()) return false;
    if (!formData.clientId.trim() || !payrollClient || !hasSelectedPayrollLocation) return false;

    if (formData.clientId && !formData.serviceCode.trim()) return false;

    if (selectedService && isServiceAuthorizationEndDatePast(selectedService)) return false;
    if (selectedService && serviceEvvDesignation(selectedService) === "intermittent") return false;

    // Assigned DSP validation
    if (!formData.assignedDsp.trim()) return false;

    // Scheduling type validation
    if (!formData.schedulingType) return false;

    // Date validation based on scheduling type
    if (formData.schedulingType === "one-time") {
      if (!formData.date) return false;
      if (
        selectedDistributionSnapshot &&
        !isOneTimeDateInSnapshot(formData.date, selectedDistributionSnapshot)
      ) {
        return false;
      }
    } else if (formData.schedulingType === "recurring") {
      if (!formData.startDate) return false;
      if (!formData.endDate) return false;
      if (formData.startDate > formData.endDate) return false;
    }

    // Clock time validation
    if (selectedWeekdays.length > 0) {
      const invalidWeekdays = selectedWeekdays.filter(w => !w.clockInTime || !w.clockOutTime);
      if (invalidWeekdays.length > 0) return false;
      if (configuringWeekday) return false;
    } else {
      // For one-time or recurring without weekdays, validate general times
      if (!formData.clockInTime) return false;
      if (!formData.clockOutTime) return false;
    }

    if (getWeeklyDistributionValidationError()) return false;

    if (
      recurringWeekdayDateRangeMismatchMessage({
        formData,
        weekdaySchedules: effectiveWeekdaySchedules,
        weekdayLabelByIndex: WEEKDAY_LABEL_BY_INDEX,
      })
    ) {
      return false;
    }

    if (!formData.assignedDspId.trim() && formData.assignedDsp.trim()) return false;

    return true;
  }, [
    formData,
    selectedWeekdays,
    configuringWeekday,
    selectedService,
    selectedWeeklyDistributionIndex,
    selectedDistributionSnapshot,
    effectiveWeekdaySchedules,
    getWeeklyDistributionValidationError,
    payrollClient,
    hasSelectedPayrollLocation,
  ]);

  // Builds the activity-log payload for a shift. The backend upserts by shiftId,
  // so this is safe to call on both create and edit (edit keeps the note in sync
  // when the service / note type changes).
  const buildShiftActivityLogPayload = (
    shiftId: string,
    startTime: string,
    endTime: string,
    shiftDate: Date,
  ): CreateActivityLogRequest => {
    const effectiveNotesType = isHhaClient ? resolvedHhaNoteType : formData.notesType;
    const clientBasicInfo = getClientBasicInfo(selectedClient);
    return {
      activityType: effectiveNotesType,
      shiftId,
      employeeId: formData.assignedDspId,
      agencyId,
      description: "",
      metadata: {
        employee: formData.assignedDsp,
        individual: formData.client || "Unknown Client",
        clientId: formData.clientId || "",
        agency: user?.fullName || "",
        agencyName,
        serviceYear: shiftDate.getFullYear(),
        serviceCode: formData.serviceCode || "",
        serviceAuthorizationId: formData.serviceAuthorizationId || undefined,
        ISPOutcome: resolveIspOutcomeActivityLabel(selectedClient, selectedClientServices, formData),
        strategies: [],
        ...(isHhaClient
          ? {
              clientName: clientBasicInfo.name,
              clientDob: clientBasicInfo.dob,
              clientAddress: clientBasicInfo.address,
              clientPhone: clientBasicInfo.phone,
              serviceType: selectedService?.serviceType || "",
              serviceGoal: selectedService?.serviceGoal || "",
              shiftDate: format(shiftDate, "MMM d, yyyy"),
              shiftStartTime: startTime || "",
              shiftEndTime: endTime || "",
            }
          : {}),
      },
    };
  };

  // Keeps the shift's activity log in sync after an edit (upsert by shiftId).
  const reconcileShiftActivityLog = async (
    shiftId: string,
    operation: { controller: AbortController; generation: number },
  ): Promise<boolean> => {
    const effectiveNotesType = isHhaClient ? resolvedHhaNoteType : formData.notesType;
    if (!shiftId || !effectiveNotesType) return isCurrentMutation(operation.generation, operation.controller);
    // DDD: only reconcile when the note type actually changed (avoids an extra
    // read+write per edit). HHA may also have updated service-derived metadata
    // (goal, times, service code), so always reconcile.
    if (!isHhaClient && editData?.notesType === effectiveNotesType) {
      return isCurrentMutation(operation.generation, operation.controller);
    }
    const shiftDate = formData.date ? new Date(formData.date) : new Date();
    try {
      await data.createStaffActivity(
        formData.assignedDspId,
        buildShiftActivityLogPayload(shiftId, formData.clockInTime, formData.clockOutTime, shiftDate),
        { signal: operation.controller.signal },
      );
      return isCurrentMutation(operation.generation, operation.controller);
    } catch (error) {
      if (!isCurrentMutation(operation.generation, operation.controller)) return false;
      console.error("Failed to reconcile activity log for shift:", shiftId, error);
      return true;
    }
  };

  // Handle saving schedule as draft
  const handleSaveDraft = async () => {
    if (!agencyId) {
      toast({
        title: "Authentication Error",
        description: "User not authenticated. Please log in and try again.",
        variant: "destructive",
      });
      return;
    }

    // Validate form before saving
    if (!validateForm()) {
      return;
    }

    // Get the date for display
    const getDisplayDate = () => {
      if (formData.schedulingType === "recurring" && formData.startDate && formData.endDate) {
        return `${format(formData.startDate, "d MMMM")} - ${format(formData.endDate, "d MMMM")}`;
      }
      if (formData.date) {
        return format(formData.date, "d MMMM");
      }
      return format(new Date(), "d MMMM");
    };

    const submittedReviewKey = assignmentReview.viewKey;
    const submittedDecisionKey = assignmentDecision.viewKey;
    const operation = beginMutation();
    let didCommit = false;
    setIsSubmitting(true);
    try {
      // Edit existing shift as draft
      if (mode === "edit" && formData.shiftId) {
        setIsSubmitting(true);
        try {
          const updatePayload: any = {
            startTime: formData.clockInTime,
            endTime: formData.clockOutTime,
            notesType: formData.notesType || undefined,
            comment: formData.comment || undefined,
            serviceCode: formData.serviceCode,
            ...serviceAuthorizationFieldsForApi(selectedClientServices, formData),
            schedulingType: formData.schedulingType,
            ispOutcome: resolveIspOutcomeShiftPayload(selectedClient, selectedClientServices, formData),
            assignedDsp: formData.assignedDsp,
            employeeId: formData.assignedDspId || undefined,
            clientId: formData.clientId || undefined
          };

          if (formData.serviceLocationSource !== (editData?.serviceLocationSource || "primaryAddress")) {
            updatePayload.serviceLocationSource = formData.serviceLocationSource;
          }

          if (formData.date) {
            updatePayload.date = format(formData.date, "yyyy-MM-dd");
          }

          const savedResponse = await updateShift(formData.shiftId, {...updatePayload, assignmentAcknowledgments: assignmentChanged ? currentAcknowledgments : []}, {
            agencyId,
            signal: operation.controller.signal,
          });
          if (!isCurrentMutation(operation.generation, operation.controller)) return;
          didCommit = savedResponse.success;
          if (assignmentChanged) adoptDecision(formData.shiftId, savedResponse);
          reportSavedReviews([savedResponse], submittedReviewKey, assignmentChanged);
          if (!(await reconcileShiftActivityLog(formData.shiftId, operation))) return;
          if (!isCurrentMutation(operation.generation, operation.controller)) return;

          setSavedShiftInfo({
            clientName: formData.client || "Client",
            dspName: formData.assignedDsp || labels.noun,
            date: getDisplayDate(),
          });
          setShowSavedModal(true);

          const response = await listShifts(
            {
              limit: 100,
              agencyId,
              client: true,
              employee: true,
            },
            { signal: operation.controller.signal },
          );
          if (!isCurrentMutation(operation.generation, operation.controller)) return;
          onShiftsUpdated?.(response.shifts || []);

          toast({
            title: "Changes Saved",
            description: "Shift has been saved as draft successfully.",
          });
        } catch (error: any) {
          if (!isCurrentMutation(operation.generation, operation.controller)) return;
          clearDeniedDecision(error);
          if (didCommit) { toast({title: "Assignment saved", description: "Refresh schedules to see your saved changes."}); return; }
          const conflict = assignmentDecisionError(error);
          if (conflict) { adoptDecision(formData.shiftId, conflict); if (!Object.keys(conflict.assignmentDecisions || {}).length) assignmentDecision.acceptDecision(null, submittedDecisionKey); }
          console.error("Failed to save draft schedule.");
          toast({
            title: error?.response?.data?.code || "Save Failed",
            description: error?.response?.data?.error || "Failed to save draft. Please try again.",
            variant: "destructive",
          });
        } finally {
          if (isCurrentMutation(operation.generation, operation.controller)) {
            setIsSubmitting(false);
          }
        }
        return;
      }

      const shiftRequests = buildShiftRequests(formData);

      if (shiftRequests.length === 0) {
        toast({
          title: "No shifts to save",
          description: describeWhyNoShiftsWouldBeBuilt({
            formData,
            weekdaySchedules: selectedWeekdays,
            weekdayLabelByIndex: WEEKDAY_LABEL_BY_INDEX,
            hasAgencyId: Boolean(agencyId),
            hasAssignedDspId: Boolean(formData.assignedDspId.trim()),
            action: "save",
          }),
          variant: "destructive",
        });
        return;
      }

      const results = await createShiftsCapAware(
        shiftRequests,
        (request) => createReviewedShift(request, operation.controller.signal),
        selectedDistributionSnapshot,
        error => !!assignmentDecisionError(error) || [401, 403, 409, 422, 503].includes((error as {response?: {status?: number}})?.response?.status || 0),
      );
      if (!isCurrentMutation(operation.generation, operation.controller)) return;

      didCommit = results.some(result => result.status === "fulfilled" && result.value.success);
      reportSavedReviews(results.flatMap(result => result.status === "fulfilled" && result.value.success ? [result.value] : []), submittedReviewKey, true);
      const failures = results.filter((r) => r.status === "rejected");
      const successes = results.filter((r) => r.status === "fulfilled");

      if (failures.length > 0) {
        if (successes.length > 0) {
          toast({
            title: "Partial Save",
            description: `Saved ${successes.length} of ${shiftRequests.length} schedule(s) as drafts. Review the remaining assignments and retry; saved occurrences will not be repeated.`,
          });
        } else {
          toast({
            title: failures[0]?.reason?.response?.data?.code || "Save Failed",
            description: failures[0]?.reason?.response?.data?.error || "Failed to save schedule drafts. Please try again.",
            variant: "destructive",
          });
          return;
        }
      }

      if (failures.length > 0) return;
      if (successes.length > 0) {
        setSavedShiftInfo({
          clientName: formData.client || "Client",
          dspName: formData.assignedDsp || labels.noun,
          date: getDisplayDate(),
        });
        setShowSavedModal(true);

        const response = await listShifts(
          {
            limit: 100,
            agencyId,
            client: true,
            employee: true,
          },
          { signal: operation.controller.signal },
        );
        if (!isCurrentMutation(operation.generation, operation.controller)) return;
        onShiftsUpdated?.(response.shifts || []);
      }
    } catch (error: any) {
      if (!isCurrentMutation(operation.generation, operation.controller)) return;
      if (didCommit) { toast({title: "Assignments saved", description: "Refresh schedules to see your saved changes."}); return; }
      console.error("Failed to save draft schedule.");
      toast({
        title: error?.response?.data?.code || "Save Failed",
        description: error?.response?.data?.error || "Failed to save draft. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (isCurrentMutation(operation.generation, operation.controller)) {
        setIsSubmitting(false);
      }
    }
  };

  /** What Schedule will create, for the summary box and the button ("Schedule 12 shifts"). */
  const plannedShifts = useMemo(() => {
    if (!isOpen || mode === "edit") return [];
    // Counting doesn't need the staff member, so preview with a placeholder when none is picked yet.
    return buildShiftRequests({ ...formData, assignedDspId: formData.assignedDspId || "preview" })
      .filter((request) => request.date && request.startTime && request.endTime);
  }, [isOpen, mode, formData, selectedWeekdays, configuringWeekday, agencyId, selectedClientServices, selectedClient]);
  const plannedSummary = useMemo(() => {
    if (!plannedShifts.length) return null;
    const minutes = plannedShifts.reduce((sum, request) => sum + (scheduledMinutes(request) ?? 0), 0);
    const dates = plannedShifts.map((request) => parseISO(request.date)).filter(isValid).sort((a, b) => a.getTime() - b.getTime());
    if (!dates.length) return null;
    if (plannedShifts.length === 1) {
      return <>1 shift on <strong className="font-semibold">{format(dates[0], "EEE d MMM yyyy")}</strong>, {formatDuration(minutes)}.</>;
    }
    const dayOrder = [...new Set(dates.map((d) => (d.getDay() + 6) % 7))].sort((a, b) => a - b);
    const dayNames = dayOrder.map((d) => format(new Date(2024, 0, 1 + d), "EEE"));
    const dayList = dayNames.length > 1 ? `${dayNames.slice(0, -1).join(", ")} and ${dayNames[dayNames.length - 1]}` : dayNames[0];
    const first = dates[0];
    const last = dates[dates.length - 1];
    return (
      <>
        <strong className="font-semibold">{plannedShifts.length} shifts will be created</strong>: {dayList} from{" "}
        {format(first, first.getFullYear() === last.getFullYear() ? "d MMM" : "d MMM yyyy")} to {format(last, "d MMM yyyy")}, {formatDuration(minutes)} in total.
      </>
    );
  }, [plannedShifts]);

  const [reviewOccurrence, setReviewOccurrence] = useState(0);
  const reviewRequests = useMemo(() => {
    if (!isOpen || !formData.clientId || selectedClient?.id !== formData.clientId || !formData.assignedDspId || !formData.serviceCode || !pickSelectedServiceRow(selectedClientServices, formData) || agencyMode === "sc") return [];
    return buildShiftRequests(formData);
  }, [isOpen, formData, selectedWeekdays, configuringWeekday, agencyId, agencyMode, selectedClientServices, selectedClient]);
  const selectedReviewRequest = reviewRequests[Math.min(reviewOccurrence, Math.max(0, reviewRequests.length - 1))];
  const reviewSelection = selectedReviewRequest?.date && selectedReviewRequest.startTime && agencyId ? {
    agencyId, clientId: formData.clientId, input: {
      program: (effectiveClientType === "hha" ? "hha" : "ddd") as "ddd" | "hha", kind: "shift" as const,
      employeeId: formData.assignedDspId, date: selectedReviewRequest.date,
      startTime: selectedReviewRequest.startTime, endTime: selectedReviewRequest.endTime,
      serviceCode: selectedReviewRequest.serviceCode,
      ...serviceAuthorizationFieldsForApi(selectedClientServices, formData),
    },
  } : null;
  const assignmentReview = useAssignmentReview(reviewSelection, {enabled: false, scopeKey: reviewScope});
  const occurrenceId = selectedReviewRequest?.id;
  const decisionKeyFor = (request: CreateShiftRequest) => JSON.stringify([reviewScope, effectiveClientType, request.id, request.agencyId, request.clientId, request.employeeId, request.serviceAuthorizationId, request.serviceCode, request.date, request.startTime, request.endTime]);
  const selectedDecisionKey = selectedReviewRequest ? decisionKeyFor(selectedReviewRequest) : null;
  const decisionOverride = selectedDecisionKey ? decisionOverrides[selectedDecisionKey] : undefined;
  const liveDecisionSelection = reviewSelection && occurrenceId ? {...reviewSelection, input: {...reviewSelection.input, shiftId: occurrenceId}} : null;
  const rejectedScope = JSON.stringify([reviewScope, isOpen, formData.clientId, formData.serviceAuthorizationId, formData.serviceCode, effectiveClientType, formData.date, formData.startDate, formData.endDate, formData.clockInTime, formData.clockOutTime]);
  const [rejectedStaff, setRejectedStaff] = useState<{scope: string; selection: NonNullable<typeof liveDecisionSelection>; name: string} | null>(null);
  const retainedStaff = rejectedStaff?.scope === rejectedScope ? rejectedStaff : null;
  const decisionSelection = liveDecisionSelection || (!formData.assignedDspId ? retainedStaff?.selection : null) || null;
  useEffect(() => {setRejectedStaff(null);}, [rejectedScope]);
  const assignmentDecision = useAssignmentDecision(decisionSelection, {enabled: isOpen && agencyMode !== "sc" && !decisionOverride, scopeKey: reviewScope});
  useEffect(() => {
    if (assignmentDecision.accessDenied) {setDecisionOverrides({}); setConsentDrafts({});}
  }, [assignmentDecision.accessDenied]);
  const clearDeniedDecision = (error: unknown) => {
    if ([401, 403].includes((error as {response?: {status?: number}})?.response?.status || 0)) {
      setDecisionOverrides({}); setConsentDrafts({});
    }
  };
  const currentDecision = decisionOverride || assignmentDecision.decision;
  useEffect(() => {
    if (!formData.assignedDspId || !liveDecisionSelection || assignmentDecision.loading || !(currentDecision?.state === 'inactive' || currentDecision?.decision === 'BLOCKED')) return;
    if (decisionOverride) assignmentDecision.acceptDecision(currentDecision, assignmentDecision.viewKey);
    setRejectedStaff({scope: rejectedScope, selection: liveDecisionSelection, name: formData.assignedDsp});
    dspVerifyTokenRef.current++;
    staffContextAbortRef.current?.abort();
    setShowAssignDspDropdown(false);
    setFormData(previous => ({...previous, assignedDsp: '', assignedDspId: ''}));
  }, [currentDecision, decisionOverride, assignmentDecision.acceptDecision, assignmentDecision.viewKey, assignmentDecision.loading, formData.assignedDspId, formData.assignedDsp, liveDecisionSelection, rejectedScope]);
  const currentAcknowledgments = currentDecision ? assignmentAcknowledgments({[currentDecision.contextKey]: currentDecision}, consentDrafts) : [];
  useEffect(() => {
    setConsentDrafts(previous => Object.fromEntries(Object.entries(previous).map(([key, draft]) => [key, {...draft, consent: false}])));
  }, [assignmentDecision.viewKey]);
  const staffSelectionRejected = !formData.assignedDspId && !!retainedStaff && currentDecision?.decision === 'BLOCKED'
    && !currentDecision.hasRestrictedFindings && currentDecision.findings.some(f => f.severity === 'mandatory')
    && currentDecision.findings.filter(f => f.severity === 'mandatory').every(f => currentDecision.checks?.some(check => check.ruleId === f.ruleId && check.category === 'staff'));
  const assignmentSubmissionBlocked = assignmentDecision.loading || !!assignmentDecision.error || (!!currentDecision && currentDecision.state !== "ready")
    || (currentDecision?.decision === "BLOCKED" && !staffSelectionRejected) || (currentDecision?.decision === "WARNING" && currentAcknowledgments.length === 0);
  const adoptDecision = (id: string | undefined, response: unknown) => {
    const envelope = parseAssignmentDecisions(response);
    const returned = Object.values(envelope?.assignmentDecisions || {})[0];
    const request = reviewRequests.find(item => item.id === id);
    const decision: Decision | undefined = returned || (request ? {state: "unavailable", policyRevision: null, evaluatedAt: new Date().toISOString(), contextKey: decisionKeyFor(request), findings: [], hasRestrictedFindings: false, canAcknowledge: false} : undefined);
    if (request && decision) {
      setDecisionOverrides(previous => ({...previous, [decisionKeyFor(request)]: decision}));
      setConsentDrafts(previous => Object.fromEntries(Object.entries(previous).map(([key, draft]) => [key, {...draft, consent: false}])));
    }
  };
  const createReviewedShift = async (request: CreateShiftRequest, signal: AbortSignal) => {
    const decision = decisionOverrides[decisionKeyFor(request)] || (request.id === occurrenceId ? currentDecision : null);
    const acknowledgments = decision ? assignmentAcknowledgments({[decision.contextKey]: decision}, consentDrafts) : [];
    try {
      const response = await createShift({...request, assignmentAcknowledgments: acknowledgments}, {agencyId, signal});
      if (!signal.aborted && response.success) {
        if (request.id) committedOccurrences.current.add(request.id);
        adoptDecision(request.id, response);
      }
      return response;
    } catch (error) {
      if (!signal.aborted) clearDeniedDecision(error);
      if (!signal.aborted && assignmentDecisionError(error)) {
        const conflict = assignmentDecisionError(error);
        adoptDecision(request.id, conflict);
        if (request.id === occurrenceId && !Object.keys(conflict?.assignmentDecisions || {}).length) assignmentDecision.acceptDecision(null, assignmentDecision.viewKey);
        const index = reviewRequests.findIndex(item => item.id === request.id);
        if (index >= 0) setReviewOccurrence(index);
      }
      throw error;
    }
  };
  const reportSavedReviews = (responses: ShiftResponse[], submittedViewKey: string, changed: boolean) => {
    if (agencyMode === "sc") return;
    const metadata = responses.map(assignmentReviewMetadata);
    let accepted = false;
    for (const envelope of metadata) {
      for (const review of Object.values(envelope?.assignmentReviews ?? {})) accepted = assignmentReview.acceptSavedReview(review, submittedViewKey) || accepted;
    }
    if (!accepted && changed && metadata.some(item => !item || item.unreviewedPairCount > 0)) assignmentReview.acceptSavedReview(undefined, submittedViewKey);
    // Every existing occurrence response is counted, including missing metadata from older servers.
    const aggregate: AssignmentReviewEnvelope = {
      assignmentReviews: Object.fromEntries(metadata.flatMap((item, index) => Object.entries(item?.assignmentReviews ?? {}).map(([key, review]) => [`${index}:${key}`, review]))),
      reviewedPairCount: metadata.reduce((total, item) => total + (item?.reviewedPairCount ?? 0), 0),
      unreviewedPairCount: metadata.reduce((total, item) => total + (item?.unreviewedPairCount ?? 1), 0),
      assignmentReviewCoverage: metadata.some(item => !item || item.assignmentReviewCoverage !== "complete") ? "partial" : "complete",
    };
    const message = assignmentSaveMessage(aggregate, changed);
    if (message) toast({title: "Assignment review", description: message});
  };
  const assignmentChanged = mode !== "edit" || !editData || [
    "assignedDspId", "clientId", "serviceCode", "serviceAuthorizationId", "clockInTime", "clockOutTime",
  ].some(key => formData[key as keyof ScheduleFormData] !== editData[key as keyof ScheduleFormData])
    || formData.date?.getTime() !== editData.date?.getTime();
  // Handle scheduling (submitting) shifts
  const handleSubmit = async () => {
    if (!agencyId) {
      toast({
        title: "Authentication Error",
        description: "User not authenticated. Please log in and try again.",
        variant: "destructive",
      });
      return;
    }

    // Validate form
    if (!validateForm()) {
      return;
    }

    if (!isValidSplit(formData.coverage, formData.splitMode, formData.splitValue)) {
      toast({
        title: "Set the split",
        description:
          "Enter how much the payer covers (0–100% or a dollar amount) before scheduling a split shift.",
        variant: "destructive",
      });
      return;
    }

    const submittedReviewKey = assignmentReview.viewKey;
    const submittedDecisionKey = assignmentDecision.viewKey;
    const operation = beginMutation();
    let didCommit = false;
    setIsSubmitting(true);
    try {
      const getDisplayDate = () => {
        if (formData.schedulingType === "recurring" && formData.startDate && formData.endDate) {
          return `${format(formData.startDate, "d MMMM")} - ${format(formData.endDate, "d MMMM")}`;
        }
        if (formData.date) {
          return format(formData.date, "d MMMM");
        }
        return format(new Date(), "d MMMM");
      };

      const durationFromShiftRequests = (
        requests: Pick<CreateShiftRequest, "startTime" | "endTime">[],
      ) => {
        const totalHours = requests.reduce(
          (sum, request) =>
            sum +
            shiftDurationHoursFrom12h(
              request.startTime ?? "",
              request.endTime ?? "",
            ),
          0,
        );
        return formatTotalDurationFromHours(totalHours);
      };

      // Edit existing shift - schedule (submit)
      if (mode === "edit" && formData.shiftId) {
        const updatePayload: any = {
          startTime: formData.clockInTime,
          endTime: formData.clockOutTime,
          notesType: formData.notesType || undefined,
          comment: formData.comment || undefined,
          serviceCode: formData.serviceCode,
          ...serviceAuthorizationFieldsForApi(selectedClientServices, formData),
          schedulingType: formData.schedulingType,
          ispOutcome: resolveIspOutcomeShiftPayload(selectedClient, selectedClientServices, formData),
          assignedDsp: formData.assignedDsp,
          employeeId: formData.assignedDspId || undefined,
          clientId: formData.clientId || undefined,
          submissionStatus: SubmissionStatus.SUBMITTED
        };

        if (formData.serviceLocationSource !== (editData?.serviceLocationSource || "primaryAddress")) {
          updatePayload.serviceLocationSource = formData.serviceLocationSource;
        }

        if (formData.date) {
          updatePayload.date = format(formData.date, "yyyy-MM-dd");
        }

        const savedResponse = await updateShift(formData.shiftId, {...updatePayload, assignmentAcknowledgments: assignmentChanged ? currentAcknowledgments : []}, {
          agencyId,
          signal: operation.controller.signal,
        });
        if (!isCurrentMutation(operation.generation, operation.controller)) return;
        didCommit = savedResponse.success;
        if (assignmentChanged) adoptDecision(formData.shiftId, savedResponse);
        reportSavedReviews([savedResponse], submittedReviewKey, assignmentChanged);
          if (!(await reconcileShiftActivityLog(formData.shiftId, operation))) return;
        if (!isCurrentMutation(operation.generation, operation.controller)) return;

        setUpdatedShiftInfo({
          clientName: formData.client || "Client",
          dspName: formData.assignedDsp || labels.noun,
          duration: durationFromShiftRequests([
            {
              startTime: formData.clockInTime,
              endTime: formData.clockOutTime,
            },
          ]),
          date: getDisplayDate(),
        });
        setShowUpdatedModal(true);

        const response = await listShifts(
          {
            limit: 100,
            agencyId,
            client: true,
            employee: true,
          },
          { signal: operation.controller.signal },
        );
        if (!isCurrentMutation(operation.generation, operation.controller)) return;
        onShiftsUpdated?.(response.shifts || []);

        toast({
          title: "Changes Saved",
          description: "Shift has been updated successfully.",
        });

        onClose();
        return;
      }

      // Create new shifts (existing behaviour)
      const shiftRequests = buildShiftRequests(formData);

      if (shiftRequests.length === 0) {
        toast({
          title: "No shifts to schedule",
          description: describeWhyNoShiftsWouldBeBuilt({
            formData,
            weekdaySchedules: selectedWeekdays,
            weekdayLabelByIndex: WEEKDAY_LABEL_BY_INDEX,
            hasAgencyId: Boolean(agencyId),
            hasAssignedDspId: Boolean(formData.assignedDspId.trim()),
            action: "schedule",
          }),
          variant: "destructive",
        });
        return;
      }

      const finalShiftRequests = shiftRequests.map((request) => ({
        ...request,
        status: ShiftStatus.AVAILABLE,
        submissionStatus: SubmissionStatus.SUBMITTED,
        actionStatus: ShiftActionStatus.CLOCK_IN,
        type: ShiftType.AUTOMATIC,
      }));

      const results = await createShiftsCapAware(
        finalShiftRequests,
        (request) => createReviewedShift(request, operation.controller.signal),
        selectedDistributionSnapshot,
        error => !!assignmentDecisionError(error) || [401, 403, 409, 422, 503].includes((error as {response?: {status?: number}})?.response?.status || 0),
      );
      if (!isCurrentMutation(operation.generation, operation.controller)) return;

      didCommit = results.some(result => result.status === "fulfilled" && result.value.success);
      const activityLogPromises = results
        .map((result, index) => {
          if (result.status === "fulfilled" && result.value.success) {
            const createdShift = result.value;
            const shiftId = createdShift.shift?.id;
            if (shiftId) {
              const shiftDate = finalShiftRequests[index].date
                ? new Date(finalShiftRequests[index].date)
                : new Date();

              return data.createStaffActivity(
                formData.assignedDspId,
                buildShiftActivityLogPayload(
                  shiftId,
                  createdShift.shift?.startTime || "",
                  createdShift.shift?.endTime || "",
                  shiftDate,
                ),
                { signal: operation.controller.signal },
              ).catch((error) => {
                if (isCurrentMutation(operation.generation, operation.controller)) {
                  console.error("Failed to create activity log for shift:", shiftId, error);
                }
                return null;
              });
            }
          }
          return null;
        })
        .filter((promise) => promise !== null);

      if (activityLogPromises.length > 0) {
        await Promise.allSettled(activityLogPromises as Promise<unknown>[]);
        if (!isCurrentMutation(operation.generation, operation.controller)) return;
      }

      // Create goal documents if goalsType is set (DDD only; HHA uses the
      // authorization goal carried on the note, not a DDD goal document).
      if (!isHhaClient && formData.goalsType) {
        const successfulShifts = results
          .filter((r): r is PromiseFulfilledResult<ShiftResponse> =>
            r.status === "fulfilled" && r.value.success
          )
          .map((result) => result.value.shift)
          .filter((shift): shift is NonNullable<typeof shift> => shift != null);

        const createGoalDoc = (shift: (typeof successfulShifts)[number]) =>
          data.createGoalDocument(
            formData.clientId,
            shift.id,
            {
              documentType: formData.goalsType as DocumentType,
              metadata: {
                name: formData.client,
                completedBy: formData.assignedDsp,
                completionDate: shift.date || format(new Date(), "yyyy-MM-dd"),
              } as any,
            },
            { signal: operation.controller.signal },
          ).catch((err) => {
            if (isCurrentMutation(operation.generation, operation.controller)) {
              console.error("Failed to create goal document:", err);
            }
            return null;
          });

        // Goals are written once per client (from the ISP), not once per
        // shift: reuse the client's existing document, or start a single
        // draft and link every shift.
        let goalResults: ({ id?: string } | null)[];
        if (PER_CLIENT_GOALS_TYPES.has(formData.goalsType) && successfulShifts.length > 0) {
          // undefined = the lookup failed: skip rather than risk a duplicate draft.
          const existing = await findProgramGoalsDocument(formData.clientId, formData.goalsType).catch(() => undefined);
          if (!isCurrentMutation(operation.generation, operation.controller)) return;
          const shared = existing === undefined ? null : existing ?? (await createGoalDoc(successfulShifts[0]));
          goalResults = successfulShifts.map(() => shared);
        } else {
          // Create goal documents with shiftId at top level
          goalResults = await Promise.all(successfulShifts.map(createGoalDoc));
        }
        if (!isCurrentMutation(operation.generation, operation.controller)) return;

        // Update shifts with goalsAndDocumentsId
        const shiftUpdates = successfulShifts
          .map((shift, index) => {
            const goalResult = goalResults[index];
            if (goalResult?.id) {
              return updateShift(shift.id, {
                goalsAndDocumentsId: goalResult.id,
              }, {
                agencyId,
                signal: operation.controller.signal,
              }).catch((err) => {
                if (isCurrentMutation(operation.generation, operation.controller)) {
                  console.error(`Failed to update shift ${shift.id} with goal doc ID:`, err);
                }
                return null;
              });
            }
            return null;
          })
          .filter(Boolean);

        if (shiftUpdates.length > 0) {
          await Promise.all(shiftUpdates);
          if (!isCurrentMutation(operation.generation, operation.controller)) return;
        }
      }

      reportSavedReviews(results.flatMap(result => result.status === "fulfilled" && result.value.success ? [result.value] : []), submittedReviewKey, true);
      const failures = results.filter((r) => r.status === "rejected");
      const successes = results.filter((r) => r.status === "fulfilled");

      if (failures.length > 0) {
        console.error("Failed to schedule some shifts.");
        if (successes.length > 0) {
          toast({
            title: "Partial Submission",
            description: `Scheduled ${successes.length} of ${finalShiftRequests.length} shifts. ${failures.length} need review or were not attempted. Saved occurrences will not be repeated.`,
          });
        } else {
          toast({
            title: "Scheduling Failed",
            description: failures[0]?.reason?.response?.data?.error || "Failed to schedule shifts. Please try again.",
            variant: "destructive",
          });
          return;
        }
      }

      if (failures.length > 0) return;
      if (successes.length > 0) {
        setScheduledShiftInfo({
          clientName: formData.client || "Client",
          dspName: formData.assignedDsp || labels.noun,
          duration: durationFromShiftRequests(finalShiftRequests),
          date: getDisplayDate(),
        });
        setShowSuccessModal(true);

        const response = await listShifts(
          {
            limit: 100,
            agencyId,
            client: true,
            employee: true,
          },
          { signal: operation.controller.signal },
        );
        if (!isCurrentMutation(operation.generation, operation.controller)) return;
        onShiftsUpdated?.(response.shifts || []);

        toast({
          title: "Schedule Created",
          description: `Successfully scheduled ${successes.length} shift(s).`,
        });

        onClose();
      }
    } catch (error: any) {
      if (!isCurrentMutation(operation.generation, operation.controller)) return;
      if (didCommit) { toast({title: "Assignments saved", description: "Refresh schedules to see your saved changes."}); return; }
      const conflict = assignmentDecisionError(error);
      if (conflict) { adoptDecision(formData.shiftId, conflict); if (!Object.keys(conflict.assignmentDecisions || {}).length) assignmentDecision.acceptDecision(null, submittedDecisionKey); }
      console.error("Failed to create schedule.");
      clearDeniedDecision(error);
      toast({
        title: "Scheduling Failed",
        description: error?.response?.data?.error || "Failed to create schedule. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (isCurrentMutation(operation.generation, operation.controller)) {
        setIsSubmitting(false);
      }
    }
  };

  const kindSwitch = canScheduleOuting ? (
    <DrawerSegmented
      label="What are you scheduling?"
      value={groupOuting ? "outing" : "single"}
      options={[{ value: "single", label: "One client" }, { value: "outing", label: "Group outing" }]}
      onChange={(next) => setGroupOuting(next === "outing")}
      disabled={isSubmitting}
    />
  ) : null;

  return (
    <>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end p-2 sm:p-3">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Drawer */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Schedule editor"
            className="relative flex h-full w-full max-w-[560px] flex-col overflow-hidden rounded-[20px] bg-white shadow-xl dark:bg-[#141b21]"
          >
            <div className="flex shrink-0 items-start gap-3 px-6 pb-4 pt-6">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#dcdfe2] text-[#0b5c5d] dark:border-white/15 dark:text-[#7fd3d3]">
                <Calendar aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[20px] font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">
                  {mode === "edit" ? "Edit schedule" : groupOuting && canScheduleOuting ? "Schedule a group outing" : "Add schedule"}
                </h2>
                <p className="mt-1 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                  {groupOuting && canScheduleOuting
                    ? "One outing for several clients. Each staff member gets one shift covering every client on it."
                    : `Assign a ${labels.noun} to a client for one shift or a repeating pattern.`}
                </p>
                <p className="mt-1 text-[12px] font-medium text-[#0b5c5d] dark:text-[#7fd3d3]">Scheduling for {agencyName}</p>
              </div>
              <button
                type="button"
                aria-label="Close schedule editor"
                onClick={onClose}
                disabled={isSubmitting}
                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-[#dcdfe2] text-[#10141a] transition-colors hover:bg-[#f4f5f6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:text-[#f4f6f7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {groupOuting && canScheduleOuting ? (
              <CiOutingForm
                agencyId={agencyId}
                kindSwitch={kindSwitch}
                onCancel={onClose}
                onCreated={(shifts, close) => {
                  if (close) onClose();
                  if (!shifts.length || !onShiftsUpdated) return;
                  // Parents replace their list with what we pass, so send the refreshed list.
                  listShifts({ limit: 100, agencyId, client: true, employee: true })
                    .then((response) => onShiftsUpdated(response.shifts || []))
                    .catch(() => undefined);
                }}
              />
            ) : (<>
            {/* Form - Scrollable */}
            <div className="flex-1 overflow-y-auto border-t border-[#eceef0] dark:border-white/10">
              <DrawerSection title="Client and service">
                {kindSwitch}
                {/* Client Field */}
                <div className="flex flex-col gap-1 relative">
                  <label htmlFor="schedule-client" className="text-[13px] font-medium text-[#2a3138]">Client</label>
                  <div className={`bg-white border rounded-[10px] h-11 px-4 flex items-center gap-2.5 ${errors.client ? "border-[#D53411]" : "border-[#dcdfe2]"}`}>
                    <UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-[#5b636b]" />
                    <input
                      id="schedule-client"
                      type="text"
                      value={formData.client}
                      onChange={(e) => {
                        const value = e.target.value;
                        clientContextAbortRef.current?.abort();
                        staffContextAbortRef.current?.abort();
                        latestClientSelectIdRef.current = null;
                        dspVerifyTokenRef.current += 1;
                        setShowAssignDspDropdown(false);
                        setShowServiceDropdown(false);
                        setFormData((prev) => ({
                          ...prev,
                          client: value,
                          clientId: "",
                          clientLocation: null,
                          serviceLocationSource: "primaryAddress",
                          serviceCode: "",
                          serviceAuthorizationId: "",
                          assignedDsp: "",
                          assignedDspId: "",
                          billingRate: "",
                          ispOutcome: "",
                        }));
                        setSelectedClient(null);
                        setSelectedClientServices([]);
                        handleClientSearch(value);
                        clearError("client");
                        clearError("serviceLocation");
                        clearError("serviceCode");
                        clearError("assignedDsp");
                      }}
                      placeholder="Search client name..."
                      className="flex-1 text-[14px] font-normal text-black placeholder:text-[#b2b2b3] outline-none bg-transparent"
                    />
                    {isSearchingClients && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#808081]" />
                    )}
                  </div>
                  {errors.client && (
                    <span className="text-[12px] font-normal text-[#b42318]">{errors.client}</span>
                  )}
                  {formData.clientId && selectedPayrollLocationOption ? (
                    <span className="text-[12px] font-normal text-[#808081]">
                      Selected payroll service location:{" "}
                      {formatShiftLocation(selectedPayrollLocationOption.location)}
                    </span>
                  ) : null}
                  {/* Client Dropdown */}
                  {showClientDropdown && clientSearchResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#dcdfe2] rounded-xl shadow-lg z-20 max-h-[200px] overflow-y-auto">
                      {clientSearchResults.map((client) => (
                        <button
                          key={client.id}
                          onClick={() => {
                            handleClientSelect(client);
                            clearError("client");
                            clearError("serviceLocation");
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-gray-50 first:rounded-t-[12px] last:rounded-b-[12px] cursor-pointer border-b border-[#f0f0f0] last:border-b-0"
                        >
                          <p className="text-[14px] font-normal text-black">
                            {client.name}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {payrollClient ? (
                  <fieldset
                    className="flex flex-col gap-2"
                    aria-invalid={Boolean(errors.serviceLocation)}
                  >
                    <legend className="text-[13px] font-medium text-[#2a3138]">
                      Service location for payroll
                    </legend>
                    {payrollLocationOptions.length > 0 ? payrollLocationOptions.map((option) => {
                      return (
                        <label
                          key={option.source}
                          className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-[#dcdfe2] bg-white px-4 py-3"
                        >
                          <input
                            type="radio"
                            name="serviceLocationSource"
                            value={option.source}
                            checked={formData.serviceLocationSource === option.source}
                            onChange={() => {
                              setFormData((prev) => ({
                                ...prev,
                                serviceLocationSource: option.source,
                                clientLocation: option.location,
                              }));
                              clearError("serviceLocation");
                            }}
                            className="mt-0.5"
                          />
                          <span className="text-[14px] font-normal text-[#10141a]">
                            {option.prefix} — {formatShiftLocation(option.location)}{option.editLabel}
                          </span>
                        </label>
                      );
                    }) : (
                      <p className="text-[12px] font-normal text-[#808081]">
                        This client has no confirmed payroll service location for the shift date. Add one on the client record before scheduling.
                      </p>
                    )}
                    {payrollLocationOptions.length > 0 ? (
                      <p className="text-[12px] font-normal text-[#808081]">
                        This determines the Check workplace used for payroll. Later client address changes do not rewrite this shift.
                      </p>
                    ) : null}
                    {errors.serviceLocation ? (
                      <p role="alert" className="text-[12px] font-normal text-[#b42318]">
                        {errors.serviceLocation}
                      </p>
                    ) : null}
                  </fieldset>
                ) : null}
                <div className="grid gap-4 sm:grid-cols-2">
                {/* Service */}
                <div className="flex flex-col gap-1 relative">
                  <label className="text-[13px] font-medium text-[#2a3138]">Service</label>
                  <div ref={serviceDropdownRef} className="relative">
                    <button
                      type="button"
                      disabled={selectedClientServices.length === 0 || !hasAnySelectableService}
                      onClick={() => {
                        if (selectedClientServices.length === 0 || !hasAnySelectableService) return;
                        setShowClientDropdown(false);
                        setShowServiceDropdown((open) => !open);
                      }}
                      className={`flex h-11 w-full items-center gap-3 rounded-[10px] border bg-white px-4 ${
                        errors.serviceCode ? "border-[#D53411]" : "border-[#dcdfe2]"
                      } ${selectedClientServices.length === 0 || !hasAnySelectableService ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                    >
                      <span className="min-w-0 flex-1 truncate text-left text-[14px] font-normal text-black">
                        {serviceTriggerLabel}
                      </span>
                      <ChevronDown className="h-5 w-5 shrink-0 text-[#10141a]" />
                    </button>
                    {showServiceDropdown && selectedClientServices.length > 0 ? (
                      <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-[200px] overflow-y-auto rounded-[10px] border border-[#dcdfe2] bg-white shadow-lg">
                        {selectedClientServices.map((service) => {
                          const authEnded = isServiceAuthorizationEndDatePast(service);
                          const evvDesignation = authEnded ? null : serviceEvvDesignation(service);
                          const unavailable = authEnded || evvDesignation === "intermittent";
                          const evvHint = evvDesignation === "intermittent"
                            ? INTERMITTENT_SCHEDULE_HINT
                            : evvDesignation === "exempt"
                              ? EVV_EXEMPT_SCHEDULE_HINT
                              : null;
                          return (
                            <button
                              key={service.id}
                              type="button"
                              disabled={unavailable}
                              title={authEnded ? "Authorization period has ended" : evvHint ?? undefined}
                              onClick={() => {
                                if (unavailable) return;
                                setShowServiceDropdown(false);
                                handleServiceRowChange(service.id);
                                clearError("serviceCode");
                              }}
                              className={`w-full border-b border-[#f0f0f0] px-4 py-3 text-left first:rounded-t-[12px] last:rounded-b-[12px] last:border-b-0 ${
                                unavailable
                                  ? "cursor-not-allowed opacity-50"
                                  : "cursor-pointer hover:bg-gray-50"
                              }`}
                            >
                              <p
                                className={`text-[14px] font-normal ${unavailable ? "text-[#808081]" : "text-black"}`}
                              >
                                {service.name ? `${service.name} — ${service.code}` : service.code}
                              </p>
                              <p className="text-[12px] font-normal text-[#808081]">
                                {formatServiceAuthorizationLabel(service)}
                                {authEnded ? " — Authorization ended" : ""}
                                {evvHint ? ` — ${evvHint}` : ""}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                  {errors.serviceCode && (
                    <span className="text-[12px] font-normal text-[#b42318]">{errors.serviceCode}</span>
                  )}
                  {selectedService && serviceEvvDesignation(selectedService) === "exempt" ? (
                    <span className="inline-flex w-fit items-center rounded-full bg-[#fff4e5] px-2 py-0.5 text-[12px] font-medium text-[#9a5b00]">
                      {EVV_EXEMPT_SCHEDULE_HINT}
                    </span>
                  ) : null}
                  {selectedService ? (
                    <span className="text-[12px] font-normal text-[#808081]">
                      Authorization: {formatServiceAuthorizationDatesSummary(selectedService)}
                    </span>
                  ) : null}
                  {selectedService && formData.clientId ? (
                    <ServiceHoursRemaining
                      agencyId={agencyId}
                      clientId={formData.clientId}
                      serviceCode={formData.serviceCode}
                      serviceAuthorizationId={formData.serviceAuthorizationId}
                      date={formData.schedulingType === "recurring" ? formData.startDate : formData.date}
                      excludeShiftId={mode === "edit" ? formData.shiftId : undefined}
                    />
                  ) : null}
                  {selectedService && (selectedService.clientRate || selectedService.clientPayType) && (
                    <span className="text-[12px] font-normal text-[#808081]">
                      Client billing rate:{" "}
                      {selectedService.clientRate ? `$${selectedService.clientRate}` : "Not set"}
                      {selectedService.clientPayType &&
                        ` • ${selectedService.clientPayType === "hourly"
                          ? "Hourly"
                          : selectedService.clientPayType === "15-min"
                            ? "15 minutes"
                            : selectedService.clientPayType === "daily"
                              ? "Daily"
                              : selectedService.clientPayType === "mile"
                                ? "Mile"
                                : selectedService.clientPayType
                        }`}
                    </span>
                  )}
                </div>
                {/* Assign DSP / Caregiver */}
                <div className="flex flex-col gap-1 relative">
                  <label className="text-[13px] font-medium text-[#2a3138]">Assign {labels.noun}</label>
                  {!formData.serviceCode ? (
                    <>
                      <span className="text-[12px] font-normal text-[#808081]">
                        Select a service first to choose an assigned {labels.noun}.
                      </span>
                      {errors.assignedDsp ? (
                        <span className="text-[12px] font-normal text-[#b42318]">{errors.assignedDsp}</span>
                      ) : null}
                    </>
                  ) : selectedService?.assignedDsps && selectedService.assignedDsps.length > 0 ? (
                    <>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowAssignDspDropdown((open) => !open)}
                          className={`flex h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] border bg-white px-4 ${errors.assignedDsp ? "border-[#D53411]" : "border-[#dcdfe2]"}`}
                        >
                          <span className="flex-1 text-left text-[14px] font-normal text-black">
                            {formData.assignedDsp || `Select ${labels.noun}`}
                          </span>
                          <ChevronDown className="h-5 w-5 shrink-0 text-[#10141a]" />
                        </button>
                        {showAssignDspDropdown ? (
                          <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-[200px] overflow-y-auto rounded-[10px] border border-[#dcdfe2] bg-white shadow-lg">
                            {selectedService.assignedDsps.map((dsp) => (
                              <button
                                key={dsp.id}
                                type="button"
                                onClick={() => {
                                  setShowAssignDspDropdown(false);
                                  handleAssignedDspRowSelect(dsp);
                                  clearError("assignedDsp");
                                }}
                                className="w-full cursor-pointer px-4 py-3 text-left text-[14px] font-normal text-[#10141a] first:rounded-t-[12px] last:rounded-b-[12px] hover:bg-gray-50"
                              >
                                {dsp.name}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      {errors.assignedDsp ? (
                        <span className="text-[12px] font-normal text-[#b42318]">{errors.assignedDsp}</span>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="text-[12px] font-normal text-[#808081]">
                        No {labels.plural} are assigned to this service on the client record. Assign staff in client management,
                        then schedule.
                      </span>
                      {errors.assignedDsp ? (
                        <span className="text-[12px] font-normal text-[#b42318]">{errors.assignedDsp}</span>
                      ) : null}
                    </>
                  )}
                </div>
                </div>
                  {selectedClient && mode !== "edit" && (
                    <div className="flex flex-col gap-2">
                      <label className="text-[13px] font-medium text-[#2a3138]">
                        Billing coverage
                      </label>
                      <CoverageFields
                        value={{
                          coverage: formData.coverage ?? COVERAGE.PAYER,
                          splitMode: formData.splitMode ?? null,
                          splitValue: formData.splitValue ?? null,
                        }}
                        onChange={(next) => setFormData((prev) => ({ ...prev, ...next }))}
                      />
                    </div>
                  )}
            {agencyMode !== "sc" && (formData.assignedDspId || retainedStaff) && <div className="col-span-full">
              {reviewRequests.length > 1 && <label className="mb-2 flex flex-col gap-1 text-sm">Assignment to review
                <select aria-label="Assignment to review" className="rounded-xl border border-[#cccccd] bg-white p-2" value={Math.min(reviewOccurrence, reviewRequests.length - 1)} onChange={event => setReviewOccurrence(Number(event.target.value))}>
                  {reviewRequests.map((request, index) => <option key={`${request.date}:${index}`} value={index}>{request.date} · {request.startTime} – {request.endTime}</option>)}
                </select>
              </label>}
              {!formData.assignedDspId && retainedStaff && <p className="text-sm text-muted-foreground">{staffSelectionRejected ? 'Staff selection cleared. You can choose another staff member.' : 'Staff selection cleared. Resolve the requirements, then select staff again.'}</p>}
              <AssignmentDecision selectionCleared={staffSelectionRejected} employeeName={formData.assignedDsp || retainedStaff?.name} date={selectedReviewRequest?.date || retainedStaff?.selection.input.date} decision={currentDecision} loading={assignmentDecision.loading} error={assignmentDecision.error}
                refresh={() => {if (selectedDecisionKey && decisionOverride) setDecisionOverrides(previous => {const next = {...previous}; delete next[selectedDecisionKey]; return next;}); else void assignmentDecision.refresh();}}
                draft={currentDecision ? consentDrafts[currentDecision.contextKey] : undefined}
                onChange={draft => {if (currentDecision) setConsentDrafts(previous => ({...previous, [currentDecision.contextKey]: draft}));}} />
            </div>}
              </DrawerSection>

              <DrawerSection title="Notes and goals">
                <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1 relative">
                  <label className="text-[13px] font-medium text-[#2a3138]">Notes type</label>
                  <button
                    type="button"
                    disabled={notesAutoResolved}
                    onClick={() => {
                      if (notesAutoResolved) return;
                      setShowNotesTypeDropdown(!showNotesTypeDropdown);
                    }}
                    className={`bg-white border border-[#dcdfe2] rounded-[10px] h-11 px-4 flex items-center gap-3 ${
                      notesAutoResolved ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                    }`}
                  >
                    <span className="flex-1 text-left text-[14px] font-normal text-black">
                      {formData.notesType
                        ? getNoteTitle(formData.notesType)
                        : notesAutoResolved
                          ? "Auto-selected from service"
                          : "Select notes type"
                      }
                    </span>
                    {!notesAutoResolved && <ChevronDown className="w-5 h-5 text-[#10141a]" />}
                  </button>
                  {notesAutoResolved && (
                    <span className="text-[12px] font-normal text-[#808081]">
                      Automatically set from the selected service.
                    </span>
                  )}

                  {!notesAutoResolved && showNotesTypeDropdown && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#dcdfe2] rounded-xl shadow-lg z-10">
                      {noteTypes.map((notesType) => (
                        <button
                          key={notesType.id}
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, notesType: notesType.id }));
                            setShowNotesTypeDropdown(false);
                          }}
                          className="w-full px-4 py-3 text-left text-[14px] font-normal text-[#10141a] hover:bg-gray-50 first:rounded-t-[12px] last:rounded-b-[12px] cursor-pointer"
                        >
                          {notesType.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {!isHhaClient && !isHhaAgencyMode && (
                <div className="flex flex-col gap-1 relative">
                  <label className="text-[13px] font-medium text-[#2a3138]">Goals type</label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowGoalsTypeDropdown(!showGoalsTypeDropdown);
                    }}
                    className="bg-white border border-[#dcdfe2] rounded-[10px] h-11 px-4 flex items-center gap-3 cursor-pointer"
                  >
                    <span className="flex-1 text-left text-[14px] font-normal text-black">
                      {formData.goalsType
                        ? goalsTypes.find((elt) => elt.id === formData.goalsType)?.title ?? "Select goals type"
                        : "Select goals type"
                      }
                    </span>
                    <ChevronDown className="w-5 h-5 text-[#10141a]" />
                  </button>

                  {showGoalsTypeDropdown && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#dcdfe2] rounded-xl shadow-lg z-10 max-h-[200px] overflow-y-auto">
                      {goalsTypes.map((goalsType) => (
                        <button
                          key={goalsType.id}
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({ ...prev, goalsType: goalsType.id }));
                            setShowGoalsTypeDropdown(false);
                          }}
                          className="w-full px-4 py-3 text-left text-[14px] font-normal text-[#10141a] hover:bg-gray-50 first:rounded-t-[12px] last:rounded-b-[12px] cursor-pointer"
                        >
                          {goalsType.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                )}
                </div>
                {showWeeklyDistributionPicker && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[13px] font-medium text-[#2a3138]">
                      Weekly distribution week
                    </label>
                    <select
                      value={
                        selectedWeeklyDistributionIndex === null
                          ? "manual"
                          : String(selectedWeeklyDistributionIndex)
                      }
                      onChange={(e) => handleWeeklyDistributionChange(e.target.value)}
                      className={`bg-white border rounded-[10px] h-11 px-4 text-[14px] font-normal text-[#10141a] ${
                        errors.weeklyDistribution || weeklyDistributionCapError
                          ? "border-[#D53411]"
                          : "border-[#dcdfe2]"
                      }`}
                    >
                      <option value="manual">Manual date range</option>
                      {weeklyDistributionOptions.map((option) => (
                        <option key={option.index} value={String(option.index)}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {weeklyDistributionStandardLine ? (
                      <span className="text-[12px] font-normal text-[#808081]">
                        {weeklyDistributionStandardLine}
                      </span>
                    ) : null}
                    {errors.weeklyDistribution || weeklyDistributionCapError ? (
                      <span className="text-[12px] font-normal text-[#b42318]">
                        {errors.weeklyDistribution ?? weeklyDistributionCapError}
                      </span>
                    ) : null}
                  </div>
                )}
              </DrawerSection>

              <DrawerSection title="When">
                <DrawerSegmented
                  label="Scheduling type"
                  value={formData.schedulingType}
                  invalid={Boolean(errors.schedulingType)}
                  options={[{ value: "one-time", label: "One time" }, { value: "recurring", label: "Recurring" }]}
                  onChange={(next) => {
                    setFormData(prev => ({ ...prev, schedulingType: next }));
                    clearError("schedulingType");
                  }}
                />
                {errors.schedulingType && (
                  <span className="-mt-2 text-[12px] font-normal text-[#b42318]">{errors.schedulingType}</span>
                )}

                {/* Date Fields - Conditional based on scheduling type */}
                {formData.schedulingType === "recurring" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Starts on */}
                    <div className="flex flex-col gap-1 relative">
                      <label className="text-[13px] font-medium text-[#2a3138]">Starts on</label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowStartDatePicker(!showStartDatePicker);
                          setShowEndDatePicker(false);
                        }}
                        className={`bg-white border rounded-[10px] h-11 px-4 flex items-center gap-3 cursor-pointer ${errors.startDate ? "border-[#D53411]" : showStartDatePicker ? "border-[#0b8a8c]" : "border-[#dcdfe2]"
                          }`}
                      >
                        <span className={`flex-1 text-left text-[14px] font-normal ${formData.startDate ? "text-[#10141a]" : "text-[#b2b2b3]"}`}>
                          {formData.startDate ? format(formData.startDate, "d MMM yyyy") : "Select date"}
                        </span>
                        <Calendar className="w-5 h-5 text-[#10141a]" />
                      </button>
                      {errors.startDate && (
                        <span className="text-[12px] font-normal text-[#b42318]">{errors.startDate}</span>
                      )}

                      {/* Start Date Picker Dropdown */}
                      {showStartDatePicker && (
                        <div className="absolute top-full left-0 mt-1 bg-white rounded-[10px] border border-[#dcdfe2] z-10 overflow-hidden w-[320px]">
                          {/* Month Navigation */}
                          <div className="flex items-center justify-center gap-2.5 px-5 py-2">
                            <button
                              type="button"
                              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                              className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                            >
                              <ChevronLeft className="w-5 h-5 text-[#808081]" />
                            </button>
                            <span className="flex-1 text-[16px] font-semibold leading-[1.6] text-[#10141a] text-center">
                              {format(currentMonth, "MMMM yyyy")}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                              className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                            >
                              <ChevronRight className="w-5 h-5 text-[#10141a]" />
                            </button>
                          </div>
                          {/* Divider */}
                          <div className="h-px bg-[#e5e5e6] w-full" />
                          {/* Week Days */}
                          <div className="flex items-center justify-center pt-2 w-full">
                            {weekDays.map((day) => (
                              <div key={day} className="flex-1 px-2 py-0.5 text-center text-[12px] font-medium text-[#10141a]">
                                {day}
                              </div>
                            ))}
                          </div>
                          {/* Calendar Grid */}
                          <div className="flex flex-col w-full pb-2">
                            {Array.from({ length: Math.ceil(calendarDays.length / 7) }).map((_, weekIndex) => (
                              <div key={weekIndex} className="flex items-center justify-center py-1 w-full">
                                {calendarDays.slice(weekIndex * 7, (weekIndex + 1) * 7).map((day, dayIndex) => {
                                  const isCurrentMonth = isSameMonth(day, currentMonth);
                                  const isSelected = formData.startDate && isSameDay(day, formData.startDate);

                                  return (
                                    <button
                                      key={dayIndex}
                                      type="button"
                                      onClick={() => handleStartDateSelect(day)}
                                      className={`
                                  flex-1 flex items-center justify-center p-2 text-center transition-colors cursor-pointer
                                  ${isSelected
                                          ? "bg-[#003839] text-white rounded-[6px] font-semibold"
                                          : isCurrentMonth
                                            ? "text-[#10141a] font-medium hover:bg-[#e5e5e6] hover:rounded-[6px]"
                                            : "text-[#b2b2b3] font-medium hover:bg-[#f0f0f0] hover:rounded-[6px]"
                                        }
                                `}
                                    >
                                      <span className="text-[14px] leading-[1.4]">
                                        {format(day, "d")}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Ends on */}
                    <div className="flex flex-col gap-1 relative">
                      <label className="text-[13px] font-medium text-[#2a3138]">Ends on</label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEndDatePicker(!showEndDatePicker);
                          setShowStartDatePicker(false);
                        }}
                        className={`bg-white border rounded-[10px] h-11 px-4 flex items-center gap-3 cursor-pointer ${errors.endDate ? "border-[#D53411]" : showEndDatePicker ? "border-[#0b8a8c]" : "border-[#dcdfe2]"
                          }`}
                      >
                        <span className={`flex-1 text-left text-[14px] font-normal ${formData.endDate ? "text-[#10141a]" : "text-[#b2b2b3]"}`}>
                          {formData.endDate ? format(formData.endDate, "d MMM yyyy") : "Select date"}
                        </span>
                        <Calendar className="w-5 h-5 text-[#10141a]" />
                      </button>
                      {errors.endDate && (
                        <span className="text-[12px] font-normal text-[#b42318]">{errors.endDate}</span>
                      )}

                      {/* End Date Picker Dropdown */}
                      {showEndDatePicker && (
                        <div className="absolute top-full right-0 mt-1 bg-white rounded-[10px] border border-[#dcdfe2] z-10 overflow-hidden w-[320px]">
                          {/* Month Navigation */}
                          <div className="flex items-center justify-center gap-2.5 px-5 py-2">
                            <button
                              type="button"
                              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                              className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                            >
                              <ChevronLeft className="w-5 h-5 text-[#808081]" />
                            </button>
                            <span className="flex-1 text-[16px] font-semibold leading-[1.6] text-[#10141a] text-center">
                              {format(currentMonth, "MMMM yyyy")}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                              className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                            >
                              <ChevronRight className="w-5 h-5 text-[#10141a]" />
                            </button>
                          </div>
                          {/* Divider */}
                          <div className="h-px bg-[#e5e5e6] w-full" />
                          {/* Week Days */}
                          <div className="flex items-center justify-center pt-2 w-full">
                            {weekDays.map((day) => (
                              <div key={day} className="flex-1 px-2 py-0.5 text-center text-[12px] font-medium text-[#10141a]">
                                {day}
                              </div>
                            ))}
                          </div>
                          {/* Calendar Grid */}
                          <div className="flex flex-col w-full pb-2">
                            {Array.from({ length: Math.ceil(calendarDays.length / 7) }).map((_, weekIndex) => (
                              <div key={weekIndex} className="flex items-center justify-center py-1 w-full">
                                {calendarDays.slice(weekIndex * 7, (weekIndex + 1) * 7).map((day, dayIndex) => {
                                  const isCurrentMonth = isSameMonth(day, currentMonth);
                                  const isSelected = formData.endDate && isSameDay(day, formData.endDate);

                                  return (
                                    <button
                                      key={dayIndex}
                                      type="button"
                                      onClick={() => handleEndDateSelect(day)}
                                      className={`
                                  flex-1 flex items-center justify-center p-2 text-center transition-colors cursor-pointer
                                  ${isSelected
                                          ? "bg-[#003839] text-white rounded-[6px] font-semibold"
                                          : isCurrentMonth
                                            ? "text-[#10141a] font-medium hover:bg-[#e5e5e6] hover:rounded-[6px]"
                                            : "text-[#b2b2b3] font-medium hover:bg-[#f0f0f0] hover:rounded-[6px]"
                                        }
                                `}
                                    >
                                      <span className="text-[14px] leading-[1.4]">
                                        {format(day, "d")}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Select Date - for one-time scheduling */
                  <div className="flex flex-col gap-1 relative">
                    <label className="text-[13px] font-medium text-[#2a3138]">Date</label>
                    <button
                      type="button"
                      onClick={openOneTimeDatePicker}
                      className={`bg-white border rounded-[10px] h-11 px-4 flex items-center gap-3 cursor-pointer ${errors.date ? "border-[#D53411]" : showDatePicker ? "border-[#0b8a8c]" : "border-[#dcdfe2]"
                        }`}
                    >
                      <span className={`flex-1 text-left text-[14px] font-normal ${formData.date ? "text-[#10141a]" : "text-[#b2b2b3]"}`}>
                        {formData.date ? format(formData.date, "EEE d MMM yyyy") : "Select date"}
                      </span>
                      <Calendar className="w-5 h-5 text-[#10141a]" />
                    </button>
                    {errors.date && (
                      <span className="text-[12px] font-normal text-[#b42318]">{errors.date}</span>
                    )}

                    {/* Date Picker Dropdown */}
                    {showDatePicker && (
                      <div className="absolute top-full right-0 mt-1 bg-white rounded-[10px] border border-[#dcdfe2] z-10 overflow-hidden w-[320px]">
                        {/* Month Navigation */}
                        <div className="flex items-center justify-center gap-2.5 px-5 py-2">
                          <button
                            type="button"
                            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                            className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                          >
                            <ChevronLeft className="w-5 h-5 text-[#808081]" />
                          </button>
                          <span className="flex-1 text-[16px] font-semibold leading-[1.6] text-[#10141a] text-center">
                            {format(currentMonth, "MMMM yyyy")}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                            className="w-5 h-5 flex items-center justify-center hover:bg-gray-100 rounded cursor-pointer"
                          >
                            <ChevronRight className="w-5 h-5 text-[#10141a]" />
                          </button>
                        </div>
                        {/* Divider */}
                        <div className="h-px bg-[#e5e5e6] w-full" />
                        {/* Week Days */}
                        <div className="flex items-center justify-center pt-2 w-full">
                          {weekDays.map((day) => (
                            <div key={day} className="flex-1 px-2 py-0.5 text-center text-[12px] font-medium text-[#10141a]">
                              {day}
                            </div>
                          ))}
                        </div>
                        {/* Calendar Grid */}
                        <div className="flex flex-col w-full pb-2">
                          {Array.from({ length: Math.ceil(calendarDays.length / 7) }).map((_, weekIndex) => (
                            <div key={weekIndex} className="flex items-center justify-center py-1 w-full">
                              {calendarDays.slice(weekIndex * 7, (weekIndex + 1) * 7).map((day, dayIndex) => {
                                const isCurrentMonth = isSameMonth(day, currentMonth);
                                const isSelected = formData.date && isSameDay(day, formData.date);
                                const isAllowed = isOneTimeDateInSnapshot(day, selectedDistributionSnapshot);

                                return (
                                  <button
                                    key={dayIndex}
                                    type="button"
                                    disabled={!isAllowed}
                                    onClick={() => isAllowed && handleDateSelect(day)}
                                    className={`
                                flex-1 flex items-center justify-center p-2 text-center transition-colors
                                ${!isAllowed
                                        ? "text-[#e0e0e0] cursor-not-allowed opacity-50"
                                        : "cursor-pointer"
                                      }
                                ${isSelected
                                        ? "bg-[#003839] text-white rounded-[6px] font-semibold"
                                        : isAllowed && isCurrentMonth
                                          ? "text-[#10141a] font-medium hover:bg-[#e5e5e6] hover:rounded-[6px]"
                                          : isAllowed
                                            ? "text-[#b2b2b3] font-medium hover:bg-[#f0f0f0] hover:rounded-[6px]"
                                            : ""
                                      }
                              `}
                                  >
                                    <span className="text-[14px] leading-[1.4]">
                                      {format(day, "d")}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Weekdays Selection */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#2a3138]">{formData.schedulingType === "recurring" ? "Repeats on" : "Day"}</span>
                  <div className="grid grid-cols-7 gap-1.5">
                    {[...WEEKDAY_OPTIONS].sort((a, b) => ((a.dayIndex + 6) % 7) - ((b.dayIndex + 6) % 7)).map((weekday) => {
                      const isSelected = selectedWeekdays.some(w => w.dayIndex === weekday.dayIndex);
                      const isConfiguring = configuringWeekday?.dayIndex === weekday.dayIndex;
                      const isEnabled = enabledWeekdayIndices.has(weekday.dayIndex);
                      return (
                        <button
                          key={weekday.dayIndex}
                          type="button"
                          disabled={!isEnabled}
                          aria-pressed={isSelected}
                          onClick={() => handleWeekdayToggle(weekday.label, weekday.dayIndex)}
                          className={`h-9 rounded-[8px] text-[13px] font-medium transition-colors ${
                            !isEnabled
                              ? "cursor-not-allowed bg-[#f4f5f6] text-[#b2b8bc] opacity-60 dark:bg-white/5"
                              : isConfiguring
                                ? "cursor-pointer bg-[#fff4d6] text-[#8a5a00] ring-1 ring-[#e0a800]"
                                : isSelected
                                  ? "cursor-pointer bg-[#003839] text-white dark:bg-[#00a3a7] dark:text-[#06292a]"
                                  : "cursor-pointer bg-[#f4f5f6] text-[#10141a] hover:bg-[#eceef0] dark:bg-white/5 dark:text-[#f4f6f7]"
                          }`}
                        >
                          {weekday.label}
                        </button>
                      );
                    })}
                  </div>
                  {configuringWeekday && (
                    <p className="text-[12px] font-normal text-[#8a5a00]">
                      Now set the clock in and clock out times for {configuringWeekday.day}.
                    </p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {([
                    { key: "clockInTime", label: "Clock in", value: formData.clockInTime, error: errors.clockInTime },
                    { key: "clockOutTime", label: "Clock out", value: formData.clockOutTime, error: errors.clockOutTime },
                  ] as const).map((field) => (
                    <div key={field.key} className="flex flex-col gap-1.5">
                      <span className="text-[13px] font-medium text-[#2a3138]">{field.label}</span>
                      <TimePicker
                        value={convertTo24Hour(field.value)}
                        onChange={(time24h) => {
                          const time12h = convertTo12Hour(time24h);
                          setFormData(prev => ({ ...prev, [field.key]: time12h }));
                          clearError(field.key);
                        }}
                      >
                        <button
                          type="button"
                          aria-label={`${field.label} time${field.value ? `: ${clock24(field.value)}` : ""}`}
                          className={`${DRAWER_FIELD} cursor-pointer ${field.error ? "border-[#b42318]" : ""}`}
                        >
                          <Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-[#5b636b]" />
                          <span className={field.value ? "" : "text-[#8a979d]"}>{field.value ? clock24(field.value) : "Set time"}</span>
                        </button>
                      </TimePicker>
                      {field.error && <span className="text-[12px] font-normal text-[#b42318]">{field.error}</span>}
                    </div>
                  ))}
                </div>

                {/* Selected Weekdays Display */}
                {selectedWeekdays.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {selectedWeekdays.map((weekday) => (
                      <div
                        key={weekday.dayIndex}
                        className="flex items-center gap-2 h-[36px] px-2 rounded-lg bg-[#f4f5f6] dark:bg-white/5"
                      >
                        <Clock className="w-5 h-5 text-[#0b8a8c] shrink-0" />
                        <span className="text-[14px] font-medium leading-[1.4] text-[#10141a]">
                          {weekday.day}: {clock24(weekday.clockInTime)} – {clock24(weekday.clockOutTime)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {plannedSummary && <DrawerNote>{plannedSummary}</DrawerNote>}
              </DrawerSection>

              <DrawerSection title="Plan">
                {!isHhaClient ? (
                  <div className="flex flex-col gap-1">
                    <label className="text-[13px] font-medium text-[#2a3138]">ISP outcome</label>
                    <textarea
                      readOnly
                      rows={4}
                      value={ispOutcomeDisplay}
                      placeholder={
                        !formData.serviceCode
                          ? "Select a service to view ISP outcomes"
                          : ispOutcomeDisplay
                            ? ""
                            : "No ISP outcomes on file for this service"
                      }
                      className="w-full rounded-[10px] border border-[#e0e0e0] bg-[#f5f5f5] px-4 py-3 text-[14px] font-normal text-black placeholder:text-[#b2b2b3] outline-none resize-none cursor-default min-h-[100px]"
                    />
                  </div>
                ) : null}

                {/* Plan of Care */}
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] font-medium text-[#2a3138]">Plan of care</label>
                  {!pocDocument?.url && (
                    <label className="bg-white border border-[#dcdfe2] rounded-xl px-4 py-3 flex items-center justify-center gap-3 cursor-pointer hover:bg-gray-50 transition-colors">
                      <span className="flex-1 text-[14px] font-normal text-black placeholder:text-[#b2b2b3] outline-none bg-transparent cursor-not-allowed">
                        No plan of care available
                      </span>
                    </label>
                  )}
                  {/* Client's POC Document Link */}
                  {pocDocument && pocDocument.url && (
                    <a
                      href={pocDocument.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 bg-[rgba(0,180,216,0.08)] border border-[rgba(0,180,216,0.2)] rounded-lg h-[36px] px-3 mt-1 hover:bg-[rgba(0,180,216,0.12)] transition-colors group"
                    >
                      <FileText className="w-4 h-4 text-[#00b4d8] group-hover:text-[#0096c7]" />
                      <span className="text-[13px] font-medium text-[#10141a] flex-1 truncate">
                        {pocDocument.fileName || pocDocument.title || "View Plan of Care"}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#00b4d8] group-hover:text-[#0096c7] shrink-0" />
                    </a>
                  )}
                  {/* Selected File Chip */}
                  {formData.planOfCare && (
                    <div className="flex items-center gap-2 bg-[rgba(0,216,65,0.08)] rounded-lg h-[36px] px-2 mt-1">
                      <FileText className="w-5 h-5 text-[#00d841]" />
                      <span className="text-[14px] font-medium text-[#10141a]">
                        {formData.planOfCare.name || "Plan of care PDF"}
                      </span>
                    </div>
                  )}
                </div>
              </DrawerSection>
            </div>

            {/* Action Buttons - Fixed (used for both create and edit) */}
            <div className="flex shrink-0 gap-3 border-t border-[#eceef0] px-6 py-4 dark:border-white/10">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={isSubmitting || (assignmentChanged && assignmentSubmissionBlocked)}
                className={DRAWER_SECONDARY}
              >
                {currentAcknowledgments.length && assignmentChanged ? "Save with warnings" : "Save as draft"}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting || !isFormValid || (assignmentChanged && assignmentSubmissionBlocked) || (mode === "edit" && formData.submissionStatus === SubmissionStatus.SUBMITTED)}
                className={DRAWER_PRIMARY}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Scheduling...
                  </>
                ) : currentAcknowledgments.length ? (
                  "Assign with warnings"
                ) : mode === "edit" ? (
                  "Save changes"
                ) : plannedShifts.length > 1 ? (
                  `Schedule ${plannedShifts.length} shifts`
                ) : (
                  "Schedule"
                )}
              </button>
            </div>
            </>)}
          </div>
        </div>
      )}

      {/* Schedule Success Modal */}
      {scheduledShiftInfo && (
        <ScheduleSuccessModal
          isOpen={showSuccessModal}
          onClose={() => {
            setShowSuccessModal(false);
            setScheduledShiftInfo(null);
          }}
          clientName={scheduledShiftInfo.clientName}
          dspName={scheduledShiftInfo.dspName}
          duration={scheduledShiftInfo.duration}
          date={scheduledShiftInfo.date}
        />
      )}

      {/* Schedule Saved Modal */}
      {savedShiftInfo && (
        <ScheduleSavedModal
          isOpen={showSavedModal}
          onClose={() => {
            setShowSavedModal(false);
            setSavedShiftInfo(null);
          }}
          clientName={savedShiftInfo.clientName}
          dspName={savedShiftInfo.dspName}
          date={savedShiftInfo.date}
        />
      )}

      {/* Schedule Updated Modal */}
      {updatedShiftInfo && (
        <ScheduleSuccessModal
          isOpen={showUpdatedModal}
          onClose={() => {
            setShowUpdatedModal(false);
            setUpdatedShiftInfo(null);
          }}
          clientName={updatedShiftInfo.clientName}
          dspName={updatedShiftInfo.dspName}
          duration={updatedShiftInfo.duration}
          date={updatedShiftInfo.date}
        />
      )}
    </>
  );
}
