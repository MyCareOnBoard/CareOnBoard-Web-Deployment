import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Hourglass,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { useLocation, useNavigate } from "react-router";
import {
  listShifts,
  updateShift,
  ShiftStatus,
  ShiftType,
  SubmissionStatus,
  formatShiftLocation,
  type Shift,
} from "@/lib/api/shifts";
import { useAuth } from "@/utils/auth";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOperationalAgency } from "@/lib/operational-agency/OperationalAgencyProvider";
import {
  loadAllShiftPages,
  operationAgencyId,
  scopedShiftListParams,
} from "@/lib/operational-agency/shiftScope";
import { AgencyPageHeader, AgencyStatCard } from "@/components/agency/AgencyShell";
import {
  AgencyListCard,
  AgencyPagination,
  AgencyPerson,
  AgencyPill,
  AgencySearchField,
  AgencySegmented,
  agencyOutlineButton,
  agencyPrimaryButton,
  agencyTd,
  agencyTh,
  agencyTheadRow,
  agencyTr,
} from "@/components/agency/AgencyListKit";
import { staffLabels } from "@/lib/roleLabel";
import { shiftTimeLabel } from "@/lib/shift-time";
import { Routes } from "@/routes/constants";
import { cn } from "@/lib/utils";
import { formatDuration, scheduledMinutes } from "../shift-board";

type ApprovalFilter = "pending" | "approved";

const ITEMS_PER_PAGE = 10;
const statSkeleton = <Skeleton className="h-8 w-12" />;

function clientDisplayName(shift: Shift): string {
  if (!shift.client) return "Unknown Client";
  return `${shift.client.firstName || ""} ${shift.client.lastName || ""}`.trim() || "Unknown Client";
}

function formatShiftDate(dateStr?: string | null, pattern = "MMM d, yyyy"): string {
  if (!dateStr) return "—";
  try {
    const parsed = parseISO(dateStr);
    if (!Number.isNaN(parsed.getTime())) return format(parsed, pattern);
  } catch {
    // Fall through to raw string
  }
  return dateStr;
}

function calculateDuration(shift: Shift): string {
  const minutes = scheduledMinutes(shift);
  if (minutes != null && minutes > 0) {
    return formatDuration(minutes);
  }
  if (!shift.startTime || !shift.endTime) return "—";
  const parseTimeToMinutes = (time: string): number | null => {
    const match = time.match(/(\d+)[.:](\d+):?(AM|PM)/i);
    if (!match) return null;
    let hours = parseInt(match[1], 10);
    const mins = parseInt(match[2], 10);
    const period = match[3].toUpperCase();
    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;
    return hours * 60 + mins;
  };
  const startMinutes = parseTimeToMinutes(shift.startTime);
  const endMinutes = parseTimeToMinutes(shift.endTime);
  if (startMinutes == null || endMinutes == null || endMinutes <= startMinutes) return "—";
  return formatDuration(endMinutes - startMinutes);
}

export default function ApprovalsPage({ manualTimesheets = false }: { manualTimesheets?: boolean }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const canReview =
    !manualTimesheets ||
    user?.userType === "agency" ||
    user?.profile?.accessList?.includes("Timesheets Approval");
  const { actor, agencyId, agency, mode, routes } = useOperationalAgency();
  const location = useLocation();
  const navigate = useNavigate();
  const operationScopeRef = useRef(0);
  const fetchControllerRef = useRef<AbortController | null>(null);

  const effectiveTypes = mode ? [mode] : agency.supportedClientTypes;
  const labels = staffLabels([...effectiveTypes]);

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<ApprovalFilter>("pending");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showCancelSuccessModal, setShowCancelSuccessModal] = useState(false);
  const [shiftToApprove, setShiftToApprove] = useState<Shift | null>(null);
  const [approvedShiftInfo, setApprovedShiftInfo] = useState<{
    clientName: string;
    dspName: string;
    duration: string;
    date: string;
  } | null>(null);
  const [cancelledShiftInfo, setCancelledShiftInfo] = useState<{
    clientName: string;
    dspName: string;
    duration: string;
    date: string;
  } | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);

  const fetchShifts = useCallback(async () => {
    fetchControllerRef.current?.abort();
    const controller = new AbortController();
    fetchControllerRef.current = controller;
    const operationScope = operationScopeRef.current;

    try {
      setLoading(true);
      const loadedShifts = await loadAllShiftPages(
        (params) => listShifts(params, { signal: controller.signal }),
        {
          ...scopedShiftListParams(agencyId, location.search, mode ?? undefined),
          ...(manualTimesheets
            ? { type: ShiftType.MANUAL, submissionStatus: SubmissionStatus.SUBMITTED }
            : {}),
        },
      );
      if (controller.signal.aborted || operationScope !== operationScopeRef.current) return;
      const completedShifts = loadedShifts.filter(
        (shift) => shift.status === ShiftStatus.COMPLETED,
      );
      setShifts(completedShifts);
    } catch (error) {
      if (controller.signal.aborted || operationScope !== operationScopeRef.current) return;
      console.error("Failed to fetch shifts:", error);
      toast({
        title: "Error",
        description: "Failed to load shifts. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (fetchControllerRef.current === controller) {
        fetchControllerRef.current = null;
      }
      if (!controller.signal.aborted && operationScope === operationScopeRef.current) {
        setLoading(false);
      }
    }
  }, [agencyId, location.search, toast, mode, manualTimesheets]);

  useEffect(() => {
    fetchControllerRef.current?.abort();
    fetchControllerRef.current = null;
    operationScopeRef.current += 1;
    setSearchQuery("");
    setCurrentPage(1);
    setFilterStatus("pending");
    setShifts([]);
    setShowApproveModal(false);
    setShowRejectModal(false);
    setShowSuccessModal(false);
    setShowCancelSuccessModal(false);
    setShiftToApprove(null);
    setApprovedShiftInfo(null);
    setCancelledShiftInfo(null);
    setIsApproving(false);
    setIsRejecting(false);
    return () => {
      fetchControllerRef.current?.abort();
      fetchControllerRef.current = null;
      operationScopeRef.current += 1;
    };
  }, [agencyId]);

  useEffect(() => {
    void fetchShifts();
    return () => {
      fetchControllerRef.current?.abort();
      fetchControllerRef.current = null;
    };
  }, [fetchShifts]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    const clientIds = new Set<string>();
    for (const shift of shifts) {
      if (shift.approved === true) approved += 1;
      else pending += 1;
      const cid = shift.clientId || shift.client?.id;
      if (cid) clientIds.add(cid);
    }
    return {
      pending,
      approved,
      total: shifts.length,
      clients: clientIds.size,
      approvedShare: shifts.length ? Math.round((approved / shifts.length) * 100) : 0,
    };
  }, [shifts]);

  const filteredShifts = useMemo(() => {
    let result = shifts.filter((shift) =>
      filterStatus === "approved" ? shift.approved === true : shift.approved !== true,
    );

    const query = searchQuery.trim().toLowerCase();
    if (query) {
      result = result.filter((shift) => {
        const clientFull = clientDisplayName(shift).toLowerCase();
        const locationStr = formatShiftLocation(shift.location).toLowerCase();
        const employeeName = (shift.employee?.fullName || "").toLowerCase();
        const serviceCode = (shift.serviceCode || "").toLowerCase();
        return (
          clientFull.includes(query) ||
          locationStr.includes(query) ||
          employeeName.includes(query) ||
          serviceCode.includes(query)
        );
      });
    }

    return result;
  }, [shifts, searchQuery, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredShifts.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedShifts = filteredShifts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );

  const handleApprove = (shift: Shift) => {
    setShiftToApprove(shift);
    setShowApproveModal(true);
  };

  const handleReject = (shift: Shift) => {
    setShiftToApprove(shift);
    setShowRejectModal(true);
  };

  const confirmApproveShift = async (shiftId: string) => {
    const operationScope = operationScopeRef.current;
    try {
      setIsApproving(true);
      if (!shiftToApprove) throw new Error("Shift is missing.");
      await updateShift(
        shiftId,
        { approved: true },
        { agencyId: operationAgencyId(shiftToApprove, agencyId) },
      );
      if (operationScope !== operationScopeRef.current) return;

      const clientName = clientDisplayName(shiftToApprove);
      const dspName = shiftToApprove.employee?.fullName || `Unknown ${labels.noun}`;
      const duration = calculateDuration(shiftToApprove);
      const dateLabel = shiftToApprove.date
        ? formatShiftDate(shiftToApprove.date, "d MMMM")
        : format(new Date(), "d MMMM");

      setApprovedShiftInfo({
        clientName,
        dspName,
        duration,
        date: dateLabel,
      });

      setShifts((prev) =>
        prev.map((shift) => (shift.id === shiftId ? { ...shift, approved: true } : shift)),
      );

      setShowApproveModal(false);
      setShiftToApprove(null);
      setShowSuccessModal(true);
    } catch (error) {
      if (operationScope !== operationScopeRef.current) return;
      console.error("Failed to approve shift:", error);
      toast({
        title: "Error",
        description: "Failed to approve shift. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (operationScope === operationScopeRef.current) setIsApproving(false);
    }
  };

  const confirmRejectShift = async (shiftId: string) => {
    const operationScope = operationScopeRef.current;
    try {
      setIsRejecting(true);
      if (!shiftToApprove) throw new Error("Shift is missing.");
      await updateShift(
        shiftId,
        { approved: false },
        { agencyId: operationAgencyId(shiftToApprove, agencyId) },
      );
      if (operationScope !== operationScopeRef.current) return;

      const clientName = clientDisplayName(shiftToApprove);
      const dspName = shiftToApprove.employee?.fullName || `Unknown ${labels.noun}`;
      const duration = calculateDuration(shiftToApprove);
      const dateLabel = shiftToApprove.date
        ? formatShiftDate(shiftToApprove.date, "d MMMM")
        : format(new Date(), "d MMMM");

      setCancelledShiftInfo({
        clientName,
        dspName,
        duration,
        date: dateLabel,
      });

      setShifts((prev) =>
        prev.map((shift) => (shift.id === shiftId ? { ...shift, approved: false } : shift)),
      );

      setShowRejectModal(false);
      setShiftToApprove(null);
      setShowCancelSuccessModal(true);
    } catch (error) {
      if (operationScope !== operationScopeRef.current) return;
      console.error("Failed to reject shift:", error);
      toast({
        title: "Error",
        description: "Failed to reject shift. Please try again.",
        variant: "destructive",
      });
    } finally {
      if (operationScope === operationScopeRef.current) setIsRejecting(false);
    }
  };

  const backToShiftsPath =
    actor === "super_admin" ? routes.index(location.search) : Routes.agency.scheduling;
  const staffRoleLabel = manualTimesheets ? "Support Coordinator" : labels.noun;

  return (
    <>
      <div className={cn("flex flex-col gap-6", manualTimesheets ? "pb-8" : "min-h-[calc(100vh-200px)] pb-8")}>
        <AgencyPageHeader
          icon={ClipboardCheck}
          title={manualTimesheets ? "Submitted timesheets" : "Shift approvals"}
          description={
            manualTimesheets
              ? "Review submitted Support Coordinator timesheets."
              : "Review and approve completed shifts before billing and payroll."
          }
          actions={
            <>
              {!manualTimesheets ? (
                <button
                  type="button"
                  onClick={() => navigate(backToShiftsPath)}
                  className={agencyOutlineButton}
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
                  Shift management
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void fetchShifts()}
                disabled={loading}
                className={agencyOutlineButton}
              >
                <RefreshCw className={cn("h-4 w-4 shrink-0", loading && "animate-spin")} aria-hidden />
                Refresh
              </button>
            </>
          }
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <AgencyStatCard
            icon={Hourglass}
            label="Pending approval"
            value={loading ? statSkeleton : counts.pending}
            footnote={
              manualTimesheets
                ? "Submitted timesheets awaiting review."
                : "Completed shifts awaiting review."
            }
          />
          <AgencyStatCard
            icon={CheckCircle2}
            label="Approved"
            value={loading ? statSkeleton : counts.approved}
            extra={
              !loading && counts.total > 0 ? (
                <span
                  className="ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-[#dfe3e6] dark:bg-white/10"
                  role="img"
                  aria-label={`${counts.approvedShare}% of completed shifts approved`}
                >
                  <span
                    className="block h-full rounded-full bg-[#0b8a8c]"
                    style={{ width: `${counts.approvedShare}%` }}
                  />
                </span>
              ) : undefined
            }
            footnote="Ready for billing and payroll."
          />
          <AgencyStatCard
            icon={ClipboardList}
            label="Total completed"
            value={loading ? statSkeleton : counts.total}
            footnote={
              loading ? (
                <span aria-hidden="true" className="inline-block h-3 w-24 animate-pulse rounded-md bg-[#e5e7eb] dark:bg-white/10" />
              ) : (
                `Across ${counts.clients} client${counts.clients === 1 ? "" : "s"}.`
              )
            }
          />
        </div>

        <AgencyListCard label={manualTimesheets ? "Submitted timesheets" : "Shift approvals"}>
          <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <AgencySegmented
              label="Approval status"
              value={filterStatus}
              onChange={(next) => {
                setFilterStatus(next);
                setCurrentPage(1);
              }}
              options={[
                { value: "pending", label: "Pending", count: counts.pending },
                { value: "approved", label: "Approved", count: counts.approved },
              ]}
            />
            <AgencySearchField
              value={searchQuery}
              onChange={(value) => {
                setSearchQuery(value);
                setCurrentPage(1);
              }}
              placeholder={`Search client, ${labels.noun}, or location`}
              label="Search approvals"
              className="w-full sm:max-w-[280px]"
            />
          </div>

          {loading ? (
            <div
              aria-busy="true"
              aria-label="Loading approvals"
              className="space-y-3 border-t border-[#eceef0] px-4 py-5 dark:border-white/10"
            >
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  className="h-12 animate-pulse rounded-[10px] bg-[#f4f5f6] dark:bg-white/5"
                />
              ))}
            </div>
          ) : paginatedShifts.length === 0 ? (
            <div className="flex flex-col items-center border-t border-[#eceef0] px-4 py-12 text-center dark:border-white/10">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#f4f5f6] text-[#4b535b] dark:bg-white/5 dark:text-[#c9d1d4]">
                <ClipboardList aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="mt-3 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                {searchQuery.trim()
                  ? "No shifts match your search"
                  : filterStatus === "pending"
                    ? "No pending approvals found"
                    : "No approved shifts yet"}
              </p>
              <p className="mt-1 max-w-sm text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                {searchQuery.trim()
                  ? "Try another client, staff member, or location."
                  : filterStatus === "pending"
                    ? manualTimesheets
                      ? "Submitted Support Coordinator timesheets will appear here once completed."
                      : "Completed shifts awaiting approval will appear here."
                    : "Approved shifts appear here once reviewed."}
              </p>
              {filterStatus === "approved" && counts.pending > 0 && !searchQuery.trim() ? (
                <button
                  type="button"
                  className={cn(agencyOutlineButton, "mt-4 h-9")}
                  onClick={() => {
                    setFilterStatus("pending");
                    setCurrentPage(1);
                  }}
                >
                  View pending ({counts.pending})
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse" aria-label="Shift approvals">
                  <thead>
                    <tr className={agencyTheadRow}>
                      <th scope="col" className={agencyTh}>Client</th>
                      <th scope="col" className={agencyTh}>{staffRoleLabel}</th>
                      <th scope="col" className={agencyTh}>Date &amp; time</th>
                      <th scope="col" className={agencyTh}>Location</th>
                      <th scope="col" className={agencyTh}>Duration</th>
                      <th scope="col" className={agencyTh}>Status</th>
                      <th scope="col" className={cn(agencyTh, "text-right")}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedShifts.map((shift) => {
                      const clientName = clientDisplayName(shift);
                      const employeeName = shift.employee?.fullName || `Unknown ${labels.noun}`;
                      const shiftLocation = formatShiftLocation(shift.location) || "Unknown location";
                      const duration = calculateDuration(shift);
                      const startLabel = shiftTimeLabel(shift, shift.startTime) || shift.startTime || "—";
                      const endLabel = shiftTimeLabel(shift, shift.endTime) || shift.endTime || "—";
                      const isApproved = shift.approved === true;

                      return (
                        <tr key={shift.id} className={agencyTr}>
                          <td className={agencyTd}>
                            <AgencyPerson
                              name={clientName}
                              detail={agencyId ? "Client" : shift.agency?.name || "Unknown agency"}
                              imageUrl={shift.client?.profileImage}
                            />
                          </td>
                          <td className={agencyTd}>
                            <AgencyPerson
                              name={employeeName}
                              detail={staffRoleLabel}
                              imageUrl={shift.employee?.profilePicture}
                            />
                          </td>
                          <td className={agencyTd}>
                            <span className="block whitespace-nowrap font-medium text-[#10141a] dark:text-[#f4f6f7]">
                              {formatShiftDate(shift.date)}
                            </span>
                            <span className="mt-0.5 block whitespace-nowrap text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                              {startLabel} – {endLabel}
                            </span>
                          </td>
                          <td className={cn(agencyTd, "max-w-[220px]")}>
                            <span className="block truncate" title={shiftLocation}>
                              {shiftLocation}
                            </span>
                          </td>
                          <td className={agencyTd}>
                            <AgencyPill tone="teal">{duration}</AgencyPill>
                          </td>
                          <td className={agencyTd}>
                            <AgencyPill tone={isApproved ? "green" : "amber"}>
                              {isApproved ? "Approved" : "Pending"}
                            </AgencyPill>
                          </td>
                          <td className={cn(agencyTd, "text-right")}>
                            <div className="flex items-center justify-end gap-2">
                              {!isApproved ? (
                                <button
                                  type="button"
                                  disabled={!canReview}
                                  onClick={() => handleApprove(shift)}
                                  aria-label={`Approve shift for ${clientName}`}
                                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#003839] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#0b4c4d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden />
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canReview}
                                  onClick={() => handleReject(shift)}
                                  aria-label={`Reject shift for ${clientName}`}
                                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#f3c6c2] bg-white px-3 text-[13px] font-medium text-[#b42318] transition-colors hover:bg-[#fdf1f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b42318] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#ef4444]/40 dark:bg-transparent dark:text-[#f8a1a1] dark:hover:bg-[#ef4444]/10"
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <AgencyPagination
                summary={`Showing ${paginatedShifts.length} of ${filteredShifts.length} ${filteredShifts.length === 1 ? "shift" : "shifts"}`}
                page={safePage}
                pages={totalPages}
                onPage={setCurrentPage}
              />
            </>
          )}
        </AgencyListCard>
      </div>

      {/* Approve Shift Confirmation Dialog */}
      <Dialog
        open={showApproveModal && !!shiftToApprove}
        onOpenChange={(open) => {
          if (isApproving) return;
          setShowApproveModal(open);
          if (!open) setShiftToApprove(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[420px] items-stretch rounded-[20px] bg-white p-6 text-left dark:bg-[#1b232b]"
        >
          {shiftToApprove && (
            <>
              <DialogHeader className="items-start gap-2 text-left">
                <DialogTitle className="text-[20px] font-semibold leading-normal text-[#10141a] dark:text-[#f4f6f7]">
                  Approve shift?
                </DialogTitle>
                <DialogDescription className="text-[14px] leading-[1.6] text-[#5b636b] dark:text-[#9aa4a8]">
                  Are you sure you want to approve this shift for{" "}
                  <span className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                    {clientDisplayName(shiftToApprove)}
                  </span>
                  {` at ${shiftToApprove.agency?.name || agency.name}?`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={() => setShowApproveModal(false)}
                  className={agencyOutlineButton}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={() => void confirmApproveShift(shiftToApprove.id)}
                  className={agencyPrimaryButton}
                >
                  {isApproving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />}
                  Approve Shift
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Shift Confirmation Dialog */}
      <Dialog
        open={showRejectModal && !!shiftToApprove}
        onOpenChange={(open) => {
          if (isRejecting) return;
          setShowRejectModal(open);
          if (!open) setShiftToApprove(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[420px] items-stretch rounded-[20px] bg-white p-6 text-left dark:bg-[#1b232b]"
        >
          {shiftToApprove && (
            <>
              <DialogHeader className="items-start gap-2 text-left">
                <DialogTitle className="text-[20px] font-semibold leading-normal text-[#10141a] dark:text-[#f4f6f7]">
                  Reject shift?
                </DialogTitle>
                <DialogDescription className="text-[14px] leading-[1.6] text-[#5b636b] dark:text-[#9aa4a8]">
                  Are you sure you want to reject this shift for{" "}
                  <span className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                    {clientDisplayName(shiftToApprove)}
                  </span>
                  {` at ${shiftToApprove.agency?.name || agency.name}? It will return to pending approval and can be approved again later.`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={() => setShowRejectModal(false)}
                  className={agencyOutlineButton}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRejecting}
                  onClick={() => void confirmRejectShift(shiftToApprove.id)}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#b42318] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#912018] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b42318] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isRejecting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Reject Shift
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Approval Success Modal */}
      <Dialog
        open={showSuccessModal && !!approvedShiftInfo}
        onOpenChange={(open) => {
          setShowSuccessModal(open);
          if (!open) setApprovedShiftInfo(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[438px] rounded-[20px] bg-white p-6 text-center dark:bg-[#1b232b]"
        >
          {approvedShiftInfo && (
            <>
              <div className="relative flex items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#e6f6ec] dark:bg-[#30a46c]/15">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1a7f37] dark:bg-[#30a46c]">
                    <Check className="h-6 w-6 text-white" strokeWidth={3} aria-hidden />
                  </div>
                </div>
              </div>
              <DialogHeader className="text-center">
                <DialogTitle className="text-[24px] font-semibold leading-normal text-[#10141a] dark:text-[#f4f6f7]">
                  Approved
                </DialogTitle>
                <DialogDescription className="mx-auto max-w-[320px] text-[14px] leading-[1.6] text-[#5b636b] dark:text-[#9aa4a8]">
                  You have approved a shift between {approvedShiftInfo.clientName} (Client) &amp;{" "}
                  {approvedShiftInfo.dspName} ({staffRoleLabel}) for {approvedShiftInfo.duration} on{" "}
                  {approvedShiftInfo.date}.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-2 justify-center sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowSuccessModal(false);
                    setApprovedShiftInfo(null);
                  }}
                  className={agencyPrimaryButton}
                >
                  Done
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Success Modal */}
      <Dialog
        open={showCancelSuccessModal && !!cancelledShiftInfo}
        onOpenChange={(open) => {
          setShowCancelSuccessModal(open);
          if (!open) setCancelledShiftInfo(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="max-w-[438px] rounded-[20px] bg-white p-6 text-center dark:bg-[#1b232b]"
        >
          {cancelledShiftInfo && (
            <>
              <div className="relative flex items-center justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#fde8e6] dark:bg-[#ef4444]/15">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#b42318]">
                    <Trash2 className="h-6 w-6 text-white" strokeWidth={2.5} aria-hidden />
                  </div>
                </div>
              </div>
              <DialogHeader className="text-center">
                <DialogTitle className="text-[24px] font-semibold leading-normal text-[#10141a] dark:text-[#f4f6f7]">
                  Rejected
                </DialogTitle>
                <DialogDescription className="mx-auto max-w-[320px] text-[14px] leading-[1.6] text-[#5b636b] dark:text-[#9aa4a8]">
                  You have rejected a shift between {cancelledShiftInfo.clientName} (Client) &amp;{" "}
                  {cancelledShiftInfo.dspName} ({staffRoleLabel}) for {cancelledShiftInfo.duration} on{" "}
                  {cancelledShiftInfo.date}. It has been returned to pending approval.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-2 justify-center sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelSuccessModal(false);
                    setCancelledShiftInfo(null);
                  }}
                  className={agencyOutlineButton}
                >
                  Done
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
