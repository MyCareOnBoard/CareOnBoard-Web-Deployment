import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog, ConfirmDialogContent } from "@/components/ui/confirm-dialog";
import { AgencyPill, type AgencyTone } from "@/components/agency/AgencyListKit";
import {
  parseTrainingPolicyApiError,
  useGetAgencyDiagnosticsQuery,
  useTriggerAgencyReconcileMutation,
  type AgencyHealthStatus,
  type ReconcileAgencyData,
} from "@/lib/api/superAdminTrainingPolicies";
import { formatIsoTimestamp } from "./catalogDiffUtils";

interface AgencyDiagnosticsDrawerProps {
  agencyId: string | null;
  agencyName?: string;
  onClose: () => void;
}

const HEALTH_TONE: Record<AgencyHealthStatus, { tone: AgencyTone; label: string }> = {
  healthy: { tone: "green", label: "Healthy" },
  syncing: { tone: "teal", label: "Syncing" },
  attention: { tone: "amber", label: "Attention" },
  error: { tone: "red", label: "Error" },
};

export function AgencyDiagnosticsDrawer({
  agencyId,
  agencyName,
  onClose,
}: AgencyDiagnosticsDrawerProps) {
  const open = Boolean(agencyId);
  const [pagination, setPagination] = useState<{
    agencyId: string | null;
    cursor: string | null;
    batchNumber: number;
  }>({ agencyId, cursor: null, batchNumber: 1 });
  const [reason, setReason] = useState("");
  const [confirmMode, setConfirmMode] = useState<"step" | "reset_inventory" | null>(null);
  const [lastReconcileResult, setLastReconcileResult] = useState<ReconcileAgencyData | null>(null);
  const [leaseNotice, setLeaseNotice] = useState<string | null>(null);

  const activeAgencyIdRef = useRef<string | null>(agencyId);
  const reconcileGenerationRef = useRef(0);
  activeAgencyIdRef.current = agencyId;

  const cursor = pagination.agencyId === agencyId ? pagination.cursor : null;
  const batchNumber = pagination.agencyId === agencyId ? pagination.batchNumber : 1;

  useEffect(() => {
    reconcileGenerationRef.current += 1;
    setPagination({ agencyId, cursor: null, batchNumber: 1 });
    setReason("");
    setConfirmMode(null);
    setLastReconcileResult(null);
    setLeaseNotice(null);
  }, [agencyId]);

  const {
    currentData,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetAgencyDiagnosticsQuery(
    { agencyId: agencyId || "", cursor },
    { skip: !agencyId },
  );

  const [triggerReconcile, { isLoading: isReconciling }] =
    useTriggerAgencyReconcileMutation();

  const diagnostics =
    currentData?.data?.agencyId === agencyId ? currentData.data : undefined;

  const handleDryRun = async () => {
    if (!agencyId) return;
    const requestAgencyId = agencyId;
    const generation = reconcileGenerationRef.current;
    setLeaseNotice(null);
    try {
      const res = await triggerReconcile({
        agencyId: requestAgencyId,
        mode: "step",
        dryRun: true,
        reason,
      }).unwrap();
      if (
        activeAgencyIdRef.current !== requestAgencyId ||
        reconcileGenerationRef.current !== generation
      ) {
        return;
      }
      setLastReconcileResult(res.data);
      toast.success("Dry-run diagnostics check completed");
    } catch (err) {
      if (
        activeAgencyIdRef.current !== requestAgencyId ||
        reconcileGenerationRef.current !== generation
      ) {
        return;
      }
      const parsed = parseTrainingPolicyApiError(err, "Dry-run check failed.");
      toast.error(parsed.message);
    }
  };

  const handleConfirmedReconcile = async () => {
    if (!agencyId || !confirmMode) return;
    const requestAgencyId = agencyId;
    const generation = reconcileGenerationRef.current;
    setLeaseNotice(null);
    const mode = confirmMode;
    try {
      const res = await triggerReconcile({
        agencyId: requestAgencyId,
        mode,
        dryRun: false,
        reason,
      }).unwrap();
      if (
        activeAgencyIdRef.current !== requestAgencyId ||
        reconcileGenerationRef.current !== generation
      ) {
        return;
      }
      setLastReconcileResult(res.data);
      setConfirmMode(null);
      if (mode === "step") {
        if (res.data.leaseSkipped) {
          setLeaseNotice(
            "An active worker lease was already running for this agency, so this step was safely skipped.",
          );
          toast.info("Agency reconciliation skipped because a worker lease is active.");
        } else {
          toast.success(
            `Step reconcile processed ${res.data.result?.processed ?? 0} item(s).`,
          );
        }
      } else {
        toast.success("Inventory cursor reset. A fresh bounded sweep will run automatically.");
      }
    } catch (err) {
      if (
        activeAgencyIdRef.current !== requestAgencyId ||
        reconcileGenerationRef.current !== generation
      ) {
        return;
      }
      const parsed = parseTrainingPolicyApiError(
        err,
        "Failed to trigger agency reconciliation.",
      );
      setConfirmMode(null);
      if (parsed.status === 409 || parsed.code === "AGENCY_LEASE_ACTIVE") {
        const until = parsed.leaseUntil
          ? ` until ${formatIsoTimestamp(parsed.leaseUntil)}`
          : "";
        setLeaseNotice(
          `Reconciliation lease is currently active${until}. Wait for the lease to expire and retry.`,
        );
      }
      toast.error(parsed.message);
    }
  };

  return (
    <>
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isReconciling) {
            onClose();
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-label="Agency automation diagnostics"
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[680px] flex-col border-l border-[#e4e7ea] bg-white shadow-2xl outline-none dark:border-white/10 dark:bg-[#1b232b]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#007679] dark:text-[#7fd3d3]">
                  Agency Automation Diagnostics
                </p>
                <DialogPrimitive.Title className="mt-0.5 truncate text-[20px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                  {(!isError && diagnostics?.agency.name) || agencyName || agencyId}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 font-mono text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                  {agencyId}
                  {!isError && diagnostics && (
                    <>
                      {" · "}
                      Policy v{diagnostics.automation.appliedCatalogVersion} / v
                      {diagnostics.automation.activeCatalogVersion}
                    </>
                  )}
                </DialogPrimitive.Description>
              </div>
              <div className="flex items-center gap-2">
                {!isError && diagnostics && (
                  <AgencyPill tone={HEALTH_TONE[diagnostics.healthStatus].tone}>
                    {HEALTH_TONE[diagnostics.healthStatus].label}
                  </AgencyPill>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!isReconciling) onClose();
                  }}
                  disabled={isReconciling}
                  aria-label="Close diagnostics"
                  className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[#e4e7ea] bg-[#f4f5f6] text-[#10141a] hover:bg-[#e4e7ea] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-[#f4f6f7] dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {isFetching && !diagnostics && (
                <div className="space-y-3 py-4" data-testid="diagnostics-loading">
                  <div className="h-24 animate-pulse rounded-[12px] bg-[#eef0f2] dark:bg-white/10" />
                  <div className="h-32 animate-pulse rounded-[12px] bg-[#eef0f2] dark:bg-white/10" />
                  <div className="h-32 animate-pulse rounded-[12px] bg-[#eef0f2] dark:bg-white/10" />
                </div>
              )}

              {!isFetching && isError && (
                <div
                  role="alert"
                  className="flex flex-col gap-3 rounded-[12px] border border-[#f5c2c0] bg-[#fdf2f1] p-4 text-[13px] text-[#b42318] dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10 dark:text-[#f8a1a1]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {parseTrainingPolicyApiError(
                        error,
                        "Failed to load agency automation diagnostics.",
                      ).message}
                    </span>
                  </div>
                  <div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => refetch()}
                      className="h-8 gap-1.5 rounded-[8px]"
                    >
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                      Retry diagnostics
                    </Button>
                  </div>
                </div>
              )}

              {!isError && diagnostics && (
                <>
                  {(diagnostics.truncated || batchNumber > 1) && (
                    <div
                      role="status"
                      className="flex flex-col gap-2.5 rounded-[12px] border border-[#f0d58c] bg-[#fff8e6] px-3.5 py-3 text-[13px] text-[#6b4c00] sm:flex-row sm:items-center sm:justify-between dark:border-[#e0b400]/35 dark:bg-[#e0b400]/10 dark:text-[#f4d678]"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          <strong>Bounded scan (Batch #{batchNumber}):</strong>{" "}
                          {diagnostics.truncated
                            ? "Capped at 500 employees / 500 clients per call. Load the next batch to inspect remaining records."
                            : "Showing final batch of bounded diagnostics scan."}
                        </span>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        {batchNumber > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isFetching}
                            onClick={() => {
                              setPagination({
                                agencyId,
                                cursor: null,
                                batchNumber: 1,
                              });
                            }}
                            className="h-8 rounded-[8px] text-[12px]"
                          >
                            First batch
                          </Button>
                        )}
                        {diagnostics.nextCursor && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isFetching}
                            onClick={() => {
                              setPagination({
                                agencyId,
                                cursor: diagnostics.nextCursor,
                                batchNumber: batchNumber + 1,
                              });
                            }}
                            className="h-8 rounded-[8px] bg-[#003839] text-[12px] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d]"
                          >
                            {isFetching ? "Loading..." : "Load next batch"}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {leaseNotice && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] border border-[#f0d58c] bg-[#fff8e6] px-3.5 py-2.5 text-[13px] text-[#6b4c00] dark:border-[#e0b400]/35 dark:bg-[#e0b400]/10 dark:text-[#f4d678]"
                    >
                      <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{leaseNotice}</span>
                    </div>
                  )}

                  {/* Agency Configuration & Status Summary */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11.5px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                        Timezone
                      </p>
                      <p className="mt-1 truncate text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        {diagnostics.agency.timezone.value || "Missing"}
                      </p>
                      <div className="mt-1.5">
                        <AgencyPill
                          tone={diagnostics.agency.timezone.valid ? "green" : "red"}
                        >
                          {diagnostics.agency.timezone.valid ? "Valid" : "Invalid"}
                        </AgencyPill>
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11.5px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                        Monitoring
                      </p>
                      <p className="mt-1 text-[13px] font-semibold capitalize text-[#10141a] dark:text-[#f4f6f7]">
                        {diagnostics.monitoring.state}
                      </p>
                      <div className="mt-1.5">
                        <AgencyPill
                          tone={diagnostics.monitoring.enabled ? "green" : "amber"}
                        >
                          {diagnostics.monitoring.enabled ? "Enabled" : "Not active"}
                        </AgencyPill>
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11.5px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                        Inventory
                      </p>
                      <p className="mt-1 text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        {diagnostics.automation.inventoryComplete
                          ? "Complete"
                          : "In progress"}
                      </p>
                      <div className="mt-1.5">
                        <AgencyPill
                          tone={
                            diagnostics.automation.catalogUpToDate ? "green" : "amber"
                          }
                        >
                          v{diagnostics.automation.appliedCatalogVersion} / v
                          {diagnostics.automation.activeCatalogVersion}
                        </AgencyPill>
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-3 dark:border-white/10 dark:bg-white/[0.03]">
                      <p className="text-[11.5px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
                        Worker lease
                      </p>
                      <p className="mt-1 text-[13px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        {diagnostics.automation.leaseActive ? "Active" : "Idle"}
                      </p>
                      <p className="mt-1 truncate text-[11px] text-[#5b636b] dark:text-[#9aa4a8]">
                        {diagnostics.automation.leaseActive
                          ? formatIsoTimestamp(diagnostics.automation.leaseUntil)
                          : "Ready for step"}
                      </p>
                    </div>
                  </div>

                  {/* Employees & Missing Hire Dates */}
                  <section className="rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        <Users aria-hidden="true" className="h-4 w-4 text-[#007679] dark:text-[#7fd3d3]" />
                        Employees &amp; Missing Hire Dates
                      </h3>
                      <AgencyPill
                        tone={
                          diagnostics.employees.missingHireDates > 0 ? "amber" : "green"
                        }
                      >
                        {diagnostics.employees.missingHireDates} missing hire date
                      </AgencyPill>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5 text-[12.5px] sm:grid-cols-4">
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">Scanned</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.employees.scanned}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">Eligible</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.employees.eligible}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">DDD staff</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.employees.programs.ddd.employees} (
                          {diagnostics.employees.programs.ddd.expectedRequirements} reqs)
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">HHA staff</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.employees.programs.hha.employees} (
                          {diagnostics.employees.programs.hha.expectedRequirements} reqs)
                        </p>
                      </div>
                    </div>

                    {diagnostics.employees.missingHireDateSample.length > 0 && (
                      <div className="mt-3 rounded-[10px] bg-[#f8f9fa] p-3 dark:bg-white/[0.03]">
                        <p className="text-[12px] font-medium text-[#4b535b] dark:text-[#c9d1d4]">
                          Sample staff missing hire dates (showing{" "}
                          {diagnostics.employees.missingHireDateSample.length})
                        </p>
                        <ul className="mt-1.5 divide-y divide-[#eceef0] text-[12.5px] dark:divide-white/10">
                          {diagnostics.employees.missingHireDateSample.map((emp) => (
                            <li
                              key={emp.id}
                              className="flex items-center justify-between gap-2 py-1.5"
                            >
                              <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                {emp.fullName || emp.id}
                              </span>
                              <span className="text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                                {emp.program ? emp.program.toUpperCase() : "—"} ·{" "}
                                {emp.role || "Staff"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>

                  {/* Clients & Unanswered CPR Rows */}
                  <section className="rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[#007679] dark:text-[#7fd3d3]" />
                        DDD Clients &amp; CPR Service Answers
                      </h3>
                      <AgencyPill
                        tone={
                          diagnostics.clients.cpr.unansweredServiceRows > 0
                            ? "amber"
                            : "green"
                        }
                      >
                        {diagnostics.clients.cpr.unansweredServiceRows} unanswered CPR rows
                      </AgencyPill>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5 text-[12.5px] sm:grid-cols-4">
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">DDD clients</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.clients.dddClients} / {diagnostics.clients.scanned}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">CPR required</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.clients.cpr.requiredServiceRows}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">Not required</span>
                        <p className="font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                          {diagnostics.clients.cpr.notRequiredServiceRows}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#5b636b] dark:text-[#9aa4a8]">Unanswered</span>
                        <p className="font-semibold text-[#7a5800] dark:text-[#f0cf6b]">
                          {diagnostics.clients.cpr.unansweredServiceRows}
                        </p>
                      </div>
                    </div>

                    {diagnostics.clients.unansweredCprClientSample.length > 0 && (
                      <div className="mt-3 rounded-[10px] bg-[#f8f9fa] p-3 dark:bg-white/[0.03]">
                        <p className="text-[12px] font-medium text-[#4b535b] dark:text-[#c9d1d4]">
                          Sample clients with unanswered CPR service flags
                        </p>
                        <ul className="mt-1.5 divide-y divide-[#eceef0] text-[12.5px] dark:divide-white/10">
                          {diagnostics.clients.unansweredCprClientSample.map((cli) => (
                            <li
                              key={cli.clientId}
                              className="flex items-center justify-between gap-2 py-1.5"
                            >
                              <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                {cli.clientName || cli.clientId}
                              </span>
                              <span className="text-[12px] text-[#7a5800] dark:text-[#f0cf6b]">
                                {cli.unansweredServiceRows} unanswered row(s)
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {diagnostics.note && (
                      <p className="mt-2.5 text-[12px] text-[#5b636b] dark:text-[#9aa4a8]">
                        {diagnostics.note}
                      </p>
                    )}
                  </section>

                  {/* Work Queue & Errored Work Items */}
                  <section className="rounded-[12px] border border-[#e4e7ea] p-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                        Work Queue &amp; Errored Items
                      </h3>
                      <div className="flex gap-1.5">
                        <AgencyPill tone="grey">
                          {diagnostics.work.pendingCount} pending
                        </AgencyPill>
                        <AgencyPill
                          tone={diagnostics.work.erroredCount > 0 ? "red" : "green"}
                        >
                          {diagnostics.work.erroredCount} errored
                        </AgencyPill>
                      </div>
                    </div>

                    {diagnostics.work.erroredItems.length === 0 ? (
                      <p className="mt-2.5 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">
                        No errored work items in the queue.
                      </p>
                    ) : (
                      <div className="mt-3 overflow-x-auto rounded-[10px] border border-[#eceef0] dark:border-white/10">
                        <table className="w-full border-collapse text-[12.5px]">
                          <thead>
                            <tr className="border-b border-[#eceef0] bg-[#f8f9fa] text-left text-[#5b636b] dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8]">
                              <th className="px-3 py-2 font-medium">Work / Target</th>
                              <th className="px-3 py-2 font-medium">Error</th>
                              <th className="px-3 py-2 font-medium">Retry at</th>
                            </tr>
                          </thead>
                          <tbody>
                            {diagnostics.work.erroredItems.map((item) => (
                              <tr
                                key={item.workId}
                                className="border-b border-[#eceef0] last:border-b-0 dark:border-white/10"
                              >
                                <td className="px-3 py-2 font-mono text-[12px] text-[#10141a] dark:text-[#f4f6f7]">
                                  {item.kind || "work"}: {item.targetId || item.workId}
                                </td>
                                <td className="px-3 py-2 font-mono text-[12px] text-[#b42318] dark:text-[#f8a1a1]">
                                  {item.error || "unknown_error"}
                                </td>
                                <td className="px-3 py-2 text-[#5b636b] dark:text-[#9aa4a8]">
                                  {formatIsoTimestamp(item.retryAt)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Safe Remediation Actions */}
                  <section className="rounded-[12px] border border-[#e4e7ea] bg-[#f8f9fa] p-4 dark:border-white/10 dark:bg-white/[0.03]">
                    <h3 className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      Safe Bounded Reconciliation
                    </h3>
                    <p className="mt-1 text-[12.5px] text-[#5b636b] dark:text-[#9aa4a8]">
                      Step Reconcile runs one worker page capped at 184 reads / 184 writes while respecting active leases. Reset Inventory clears the agency cursor so the worker starts a fresh sweep.
                    </p>

                    <div className="mt-3 flex flex-col gap-1">
                      <Label
                        htmlFor="reconcile-reason"
                        className="text-[12px] text-[#4b535b] dark:text-[#9aa4a8]"
                      >
                        Audit reason (optional)
                      </Label>
                      <Input
                        id="reconcile-reason"
                        maxLength={500}
                        value={reason}
                        disabled={isReconciling}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="e.g. Manual catch-up after timezone fix"
                        className="h-9 rounded-[10px] border-[#dcdfe2] bg-white text-[13px] dark:border-white/15 dark:bg-[#151c22]"
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isReconciling}
                        onClick={() => void handleDryRun()}
                        className="h-9 gap-1.5 rounded-[10px] border-[#dcdfe2] text-[13px] dark:border-white/15"
                      >
                        <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                        Dry Run Check
                      </Button>
                      <Button
                        type="button"
                        disabled={isReconciling}
                        onClick={() => setConfirmMode("step")}
                        className="h-9 gap-1.5 rounded-[10px] bg-[#003839] text-[13px] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
                      >
                        <Play aria-hidden="true" className="h-3.5 w-3.5" />
                        Step Reconcile
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isReconciling}
                        onClick={() => setConfirmMode("reset_inventory")}
                        className="h-9 gap-1.5 rounded-[10px] border-[#f5c2c0] text-[13px] text-[#b42318] hover:bg-[#fdf2f1] dark:border-[#ff6b5e]/40 dark:text-[#f8a1a1] dark:hover:bg-[#ff6b5e]/10"
                      >
                        <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                        Reset Inventory
                      </Button>
                    </div>

                    {lastReconcileResult && (
                      <div
                        data-testid="reconcile-result"
                        className="mt-3 rounded-[10px] border border-[#007679]/25 bg-[#e0f3f3] p-3 text-[12.5px] text-[#005c5e] dark:border-[#7fd3d3]/25 dark:bg-[#0f7e7d]/15 dark:text-[#8ce3e3]"
                      >
                        <p className="font-semibold">
                          {lastReconcileResult.dryRun
                            ? "Dry-run result (no writes performed)"
                            : lastReconcileResult.mode === "reset_inventory"
                              ? "Inventory cursor reset"
                              : lastReconcileResult.leaseSkipped
                                ? "Step skipped (lease active)"
                                : "Step reconcile completed"}
                        </p>
                        {lastReconcileResult.dryRun ? (
                          <p className="mt-1">
                            Pending: {lastReconcileResult.pendingWorkCount ?? 0} · Errored:{" "}
                            {lastReconcileResult.erroredWorkCount ?? 0} · Lease active:{" "}
                            {lastReconcileResult.leaseActive ? "Yes" : "No"}
                            {lastReconcileResult.budget
                              ? ` · Budget: ${lastReconcileResult.budget.reads}R/${lastReconcileResult.budget.writes}W`
                              : ""}
                          </p>
                        ) : lastReconcileResult.mode === "step" && lastReconcileResult.result ? (
                          <p className="mt-1">
                            Processed: {lastReconcileResult.result.processed} · Reads:{" "}
                            {lastReconcileResult.result.reads} · Writes:{" "}
                            {lastReconcileResult.result.writes} · More work:{" "}
                            {lastReconcileResult.result.hasMore ? "Yes" : "No"}
                          </p>
                        ) : (
                          <p className="mt-1">
                            Inventory complete flag cleared for a clean next sweep.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <ConfirmDialog
        open={confirmMode !== null}
        onOpenChange={(next) => {
          if (!next && !isReconciling) setConfirmMode(null);
        }}
      >
        <ConfirmDialogContent
          title={
            confirmMode === "reset_inventory"
              ? "Reset Inventory Cursor?"
              : "Run Step Reconcile?"
          }
          description={
            confirmMode === "reset_inventory"
              ? `This clears the training automation inventory cursor for ${(!isError && diagnostics?.agency.name) || agencyName || agencyId} so the background worker re-sweeps all eligible employees. Existing accepted trainings are preserved.`
              : `Run one bounded worker page (max 184 reads / 184 writes) for ${(!isError && diagnostics?.agency.name) || agencyName || agencyId}. Active worker leases are respected.`
          }
          confirmText={
            confirmMode === "reset_inventory" ? "Reset Inventory" : "Run Step"
          }
          confirmVariant={
            confirmMode === "reset_inventory" ? "destructive" : "default"
          }
          isLoading={isReconciling}
          loadingText="Running..."
          onCancel={() => {
            if (!isReconciling) setConfirmMode(null);
          }}
          onConfirm={() => void handleConfirmedReconcile()}
        />
      </ConfirmDialog>
    </>
  );
}
