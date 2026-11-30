import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { getStaffTimesheet, getStaffTimesheetErrorMessage, reviewStaffTimesheet, type StaffTimesheet } from "@/lib/api/staff-timesheets";
import { NETWORK_BILLING_QUERY_OPTIONS, networkBillingApi, type TimesheetsNetworkBillingArgs } from "@/lib/api/network-billing";
import StaffTimesheetsTable, { StaffTimesheetStatusPill } from "@/pages/agency/billing/staff-timesheets/StaffTimesheetsTable";
import { useBillingWorkspaceContext } from "../BillingWorkspaceContext";
import type { NetworkBillingOption, NetworkBillingTimesheetRow } from "../types";

type AgencyTimesheet = StaffTimesheet & { agencyName?: string };

function iso(value: unknown, fallback: string) {
  return typeof value === "string" && value ? value : fallback;
}

function rowToTimesheet(row: NetworkBillingTimesheetRow, startDate: string, endDate: string): AgencyTimesheet {
  return {
    id: row.id, agencyId: row.agencyId, agencyName: row.agencyName, staffUid: row.staffUid ?? row.staffKey,
    staffName: row.staffName ?? row.staffKey, role: "—", mode: row.mode ?? "ddd",
    periodStart: iso(row.periodStart, startDate), periodEnd: iso(row.periodEnd, endDate), entries: [], totalHours: row.totalHours,
    signature: null, signatureInfo: "Signature is loaded only when this timesheet is opened.", status: row.status,
    reviewedAt: null, reviewedBy: null, reviewerNotes: null, payrollInvoiceId: null,
    createdAt: iso(row.createdAt, startDate), updatedAt: iso(row.createdAt, endDate),
  };
}

function dedupe(rows: readonly NetworkBillingTimesheetRow[]) {
  return [...new Map(rows.map((row) => [`${row.agencyId}:${row.id}`, row])).values()];
}

export default function NetworkTimesheets() {
  const workspace = useBillingWorkspaceContext();
  const dispatch = useDispatch();
  const { toast } = useToast();
  const [staff, setStaff] = useState<NetworkBillingOption | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const [rows, setRows] = useState<NetworkBillingTimesheetRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const seenCursors = useRef(new Set<string>());
  const activeSearch = useRef<{ abort?: () => void } | null>(null);
  const [viewing, setViewing] = useState<{ row: AgencyTimesheet; loading: boolean; error?: string; detail?: StaffTimesheet } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AgencyTimesheet | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const base = { actorUid: workspace.actorUid, environment: workspace.environment, scope: workspace.scope, startDate: workspace.startDate, endDate: workspace.endDate };
  const mode = workspace.mode === "ddd" || workspace.mode === "hha" ? workspace.mode : undefined;
  const args: TimesheetsNetworkBillingArgs = staff
    ? { ...base, tab: "list", ...(mode ? { mode } : {}), employeeId: staff.id, employeeAgencyId: staff.agencyId }
    : { ...base, tab: "list", ...(mode ? { mode } : {}) };
  const initial = networkBillingApi.useGetTimesheetsPageQuery(args, NETWORK_BILLING_QUERY_OPTIONS);
  const [loadPage, page] = networkBillingApi.useLazyGetTimesheetsPageQuery();
  const [searchOptions, options] = networkBillingApi.useLazySearchBillingOptionsQuery();

  useEffect(() => {
    setStaff(null); setRows([]); setCursor(null); setViewing(null); setRejectTarget(null); setRejectNotes(""); setLoadMoreError(null); seenCursors.current.clear();
  }, [workspace.startDate, workspace.endDate, workspace.mode, workspace.scope]);

  useEffect(() => {
    // Selection changes replace the dataset; clear any row-bound review action first.
    setViewing(null); setRejectTarget(null); setRejectNotes("");
  }, [staff]);

  useEffect(() => {
    activeSearch.current?.abort?.();
    const q = staffSearch.trim();
    if (staff || q.length < 2) return;
    const timer = window.setTimeout(() => {
      const request = searchOptions({ actorUid: workspace.actorUid, environment: workspace.environment, scope: workspace.scope, kind: "staff", q });
      activeSearch.current = request;
      void request.unwrap().catch(() => undefined);
    }, 300);
    return () => { window.clearTimeout(timer); activeSearch.current?.abort?.(); activeSearch.current = null; };
  }, [staff, staffSearch, searchOptions, workspace.actorUid, workspace.environment, workspace.scope]);

  useEffect(() => {
    if (!initial.data) return;
    setRows(dedupe(initial.data.page.rows)); setCursor(initial.data.page.nextCursor); seenCursors.current.clear();
  }, [initial.data]);

  const timesheets = useMemo(() => rows.map((row) => rowToTimesheet(row, workspace.startDate, workspace.endDate)), [rows, workspace.startDate, workspace.endDate]);
  const invalidate = (agencyId: string) => dispatch(networkBillingApi.util.invalidateTags([{ type: "Timesheets", id: "NETWORK" }, { type: "NETWORK", id: agencyId }]));

  async function loadMore() {
    const requestedCursor = cursor;
    if (!requestedCursor || page.isFetching || seenCursors.current.has(requestedCursor)) return;
    seenCursors.current.add(requestedCursor);
    try { const result = await loadPage({ ...args, cursor: requestedCursor }).unwrap(); setRows((current) => dedupe([...current, ...result.page.rows])); setCursor(result.page.nextCursor === requestedCursor ? null : result.page.nextCursor); setLoadMoreError(null); }
    catch { seenCursors.current.delete(requestedCursor); setLoadMoreError("Couldn't load more timesheets. Your current rows are still available."); }
  }

  async function openTimesheet(row: AgencyTimesheet) {
    if (busyId) return;
    setViewing({ row, loading: true });
    try { setViewing({ row, loading: false, detail: await getStaffTimesheet({ context: { agencyId: row.agencyId }, timesheetId: row.id }) }); }
    catch (error) { setViewing({ row, loading: false, error: getStaffTimesheetErrorMessage(error) }); }
  }

  async function approve(row: AgencyTimesheet) {
    if (busyId) return;
    setBusyId(row.id);
    try { await reviewStaffTimesheet({ context: { agencyId: row.agencyId }, timesheetId: row.id, status: "approved" }); invalidate(row.agencyId); if (viewing?.row.id === row.id) setViewing(null); }
    catch (error) { toast({ title: "Approval failed", description: getStaffTimesheetErrorMessage(error), variant: "destructive" }); }
    finally { setBusyId(null); }
  }

  async function reject() {
    if (!rejectTarget || busyId || !rejectNotes.trim()) return;
    setBusyId(rejectTarget.id);
    try { await reviewStaffTimesheet({ context: { agencyId: rejectTarget.agencyId }, timesheetId: rejectTarget.id, status: "rejected", reviewerNotes: rejectNotes.trim() }); invalidate(rejectTarget.agencyId); setRejectTarget(null); setRejectNotes(""); }
    catch (error) { toast({ title: "Rejection failed", description: getStaffTimesheetErrorMessage(error), variant: "destructive" }); }
    finally { setBusyId(null); }
  }

  const detail = viewing?.detail;
  return <section aria-label="Network timesheets" aria-busy={initial.isLoading || page.isFetching} className="min-w-0 space-y-6 pb-8">
    <div className="flex flex-col gap-2 sm:flex-row sm:justify-end"><label className="sr-only" htmlFor="network-timesheet-staff">Find a staff member</label><input id="network-timesheet-staff" value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} placeholder="Search staff across agencies" className="min-h-11 w-full rounded-md border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] px-3 text-sm sm:max-w-xs" />{staff ? <Button type="button" variant="outline" className="min-h-11" onClick={() => { setViewing(null); setRejectTarget(null); setStaff(null); setStaffSearch(""); }}>Clear staff</Button> : null}</div>
    {options.data?.length ? <div role="listbox" aria-label="Authorized staff" className="rounded-xl border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] p-2">{options.data.map((option) => <button key={`${option.agencyId}:${option.id}`} type="button" role="option" className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-[#f4f6f7] dark:hover:bg-white/5" onClick={() => { setViewing(null); setRejectTarget(null); setStaff(option); setStaffSearch(option.name); }}>{option.name} <span className="text-[#4b535b] dark:text-[#9aa4a8]">· {option.agencyName}</span></button>)}</div> : null}
    <StaffTimesheetsTable timesheets={timesheets} loading={initial.isLoading} isRefetching={page.isFetching} nextCursor={cursor} onLoadMore={() => void loadMore()} showAgency busyId={busyId} onView={(row) => void openTimesheet(row)} onApprove={(row) => void approve(row)} onReject={(row) => { setRejectTarget(row); setRejectNotes(""); }} />
    {loadMoreError ? <p role="alert" className="text-sm text-[#b42318] dark:text-[#f8a1a1]">{loadMoreError}</p> : null}
    <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}><DialogContent className="flex w-[560px] max-w-[95vw] flex-col gap-4 rounded-[16px] bg-white dark:bg-[#1b232b] p-6">{viewing?.loading ? <DialogDescription>Loading the selected agency timesheet...</DialogDescription> : viewing?.error ? <DialogDescription>{viewing.error}</DialogDescription> : detail ? <><DialogHeader><DialogTitle className="pr-6 text-[20px] font-semibold leading-snug text-[#10141a] dark:text-[#f4f6f7]">{detail.staffName || "Staff timesheet"}</DialogTitle><DialogDescription>{viewing!.row.agencyName} · {detail.periodStart} – {detail.periodEnd}</DialogDescription><div className="mt-2 flex flex-wrap items-center gap-2"><StaffTimesheetStatusPill status={detail.status} /><span className="text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">{detail.periodStart} – {detail.periodEnd}</span></div></DialogHeader><div className="grid grid-cols-3 gap-x-6 gap-y-3"><div><p className="mb-0.5 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Role</p><p className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">{detail.role || "—"}</p></div><div><p className="mb-0.5 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Total hours</p><p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">{detail.totalHours}h</p></div><div><p className="mb-0.5 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Program</p><p className="text-[14px] uppercase text-[#5b636b] dark:text-[#9aa4a8]">{detail.mode}</p></div></div>{detail.reviewerNotes ? <div className="rounded-lg bg-[#fdf2f1] dark:bg-[#ff6b5e]/10 p-3"><p className="mb-0.5 text-[12px] font-medium text-[#b42318] dark:text-[#f8a1a1]">Review notes</p><p className="text-[13px] text-[#b42318] dark:text-[#f8a1a1]">{detail.reviewerNotes}</p></div> : null}<div><p className="mb-2 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Entries</p><div className="overflow-hidden rounded-lg border border-[#e4e7ea] dark:border-white/10"><div className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] gap-2 bg-[#f4f5f6] dark:bg-white/5 px-3 py-2 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]"><span>Day</span><span>Date</span><span>In</span><span>Out</span><span>Hrs</span></div><div className="max-h-56 overflow-y-auto">{detail.entries.map((entry, index) => <div key={`${entry.week}-${entry.day}-${index}`} className="grid grid-cols-[1fr_1fr_1fr_1fr_60px] gap-2 border-t border-[#e4e7ea] dark:border-white/10 px-3 py-2 text-[13px] text-[#10141a] dark:text-[#f4f6f7]"><span>{entry.day}</span><span>{entry.date}</span><span>{entry.checkIn}</span><span>{entry.checkOut}</span><span>{entry.hours ?? "—"}</span></div>)}</div></div></div><div><p className="mb-2 text-[12px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">Signature</p><div className="flex min-h-[60px] items-center rounded-lg border border-[#e4e7ea] dark:border-white/10 px-3 py-2 text-[13px] text-[#5b636b] dark:text-[#9aa4a8]">{detail.signature ? "Signature received. Its content is redacted in network review." : "Not signed"}</div></div><DialogFooter><Button variant="outline" onClick={() => setViewing(null)}>Close</Button>{detail.status === "pending" ? <><Button variant="outline" onClick={() => { setRejectTarget({ ...viewing!.row, ...detail, agencyName: viewing!.row.agencyName }); setRejectNotes(""); setViewing(null); }}>Reject</Button><Button onClick={() => void approve({ ...viewing!.row, ...detail, agencyName: viewing!.row.agencyName })}>Approve</Button></> : null}</DialogFooter></> : null}</DialogContent></Dialog>
    <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}><DialogContent><DialogHeader><DialogTitle>Reject timesheet</DialogTitle><DialogDescription>Explain why this timesheet needs changes before it can be approved.</DialogDescription></DialogHeader><Textarea value={rejectNotes} onChange={(event) => setRejectNotes(event.target.value)} aria-label="Reason for rejection" placeholder="Reason for rejection…" rows={4} /><DialogFooter><Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button><Button variant="destructive" disabled={!rejectNotes.trim() || busyId === rejectTarget?.id} onClick={() => void reject()}>Reject timesheet</Button></DialogFooter></DialogContent></Dialog>
  </section>;
}
