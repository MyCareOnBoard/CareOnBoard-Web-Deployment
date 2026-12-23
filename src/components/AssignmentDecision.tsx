import {AlertCircle, CheckCircle2, Loader2, RotateCw, XCircle} from 'lucide-react';
import {lazy, Suspense, useEffect, useId, useRef, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Checkbox} from '@/components/ui/checkbox';
import {Textarea} from '@/components/ui/textarea';
import {IssueAiInsightButton} from '@/components/compliance/IssueAiInsightButton';
import type {ComplianceIssueProgram} from '@/lib/api/compliance-insights';
import {CHECKS_UNAVAILABLE, type AssignmentAcknowledgment, type AssignmentDecision as Decision} from '@/lib/api/assignment-decision';
const ClientCompetencyPanel = lazy(() => import('@/pages/shared/client-details/components/ClientCompetencyPanel').then(m => ({default: m.ClientCompetencyPanel})));
/** Client, staff member and program of a saved-client decision, read from its context key. */
export function decisionScope(decision: Decision | null) {
  try {
    const [agencyId, clientId, employeeId, program] = JSON.parse(decision?.contextKey || '') as unknown[];
    if (typeof agencyId !== 'string' || typeof clientId !== 'string' || clientId === 'new' || typeof employeeId !== 'string' || (program !== 'ddd' && program !== 'hha')) return null;
    return {agencyId, clientId, employeeId, program: program as 'ddd' | 'hha'};
  } catch {return null;}
}
function decisionProgram(decision: Decision | null): ComplianceIssueProgram | undefined {
  try {
    const parsed = JSON.parse(decision?.contextKey || '') as unknown[];
    const program = parsed?.[3];
    return program === 'ddd' || program === 'hha' || program === 'sc' ? program : undefined;
  } catch {return undefined;}
}
function decisionLinkContext(decision: Decision | null) {
  try {
    const parsed = JSON.parse(decision?.contextKey || '') as unknown[];
    const clientId = typeof parsed?.[1] === 'string' && parsed[1] && parsed[1] !== 'new' ? parsed[1] : undefined;
    const employeeId = typeof parsed?.[2] === 'string' && parsed[2] ? parsed[2] : undefined;
    return clientId || employeeId ? {clientId, employeeId} : undefined;
  } catch {return undefined;}
}
function MedicationVerification({decision, refresh, employeeName}: {decision: Decision; refresh: () => unknown; employeeName?: string}) {
  const [open, setOpen] = useState(false);
  const scope = decisionScope(decision);
  if (!scope) return null;
  return <div className="mt-2">
    <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close medication verification' : 'Verify medication training'}</Button>
    {open && <Suspense fallback={<p role="status" className="mt-2">Loading verification…</p>}><ClientCompetencyPanel {...scope} employeeName={employeeName} only="medication_support" startVerifying onSaved={() => void refresh()} /></Suspense>}
  </div>;
}
export type AssignmentConsentDraft = {reason: string; fingerprint?: string; consent: boolean};
export type AssignmentConsentDrafts = Record<string, AssignmentConsentDraft>;
export function assignmentAcknowledgments(decisions: Record<string, Decision>, drafts: AssignmentConsentDrafts): AssignmentAcknowledgment[] {
  return Object.values(decisions).flatMap(d => {
    const draft = drafts[d.contextKey];
    return d.decision === 'WARNING' && d.canAcknowledge && draft?.consent && draft.fingerprint === d.fingerprint && draft.reason.trim().length > 0 && draft.reason.trim().length <= 500
      ? [{contextKey: d.contextKey, fingerprint: d.fingerprint!, reason: draft.reason.trim()}] : [];
  });
}
export function AssignmentDecision({decision, loading, error, refresh, draft, onChange, context = 'shift', employeeName, date, selectionCleared = false}: {decision: Decision | null; loading?: boolean; error?: string | null; refresh: () => unknown; draft?: AssignmentConsentDraft; onChange: (draft: AssignmentConsentDraft) => void; context?: 'staff' | 'shift'; employeeName?: string; date?: string; selectionCleared?: boolean}) {
  const panel = useRef<HTMLDivElement>(null);
  const reasonId = useId();
  useEffect(() => {if (error || decision?.decision === 'BLOCKED') panel.current?.focus();}, [error, decision?.fingerprint, decision?.decision]);
  if (!loading && !error && !decision) return null;
  const unavailable = (!decision && error) || decision?.state === 'unavailable';
  const status = decision?.state === 'inactive' ? 'BLOCKED' : decision?.decision;
  const staffRejected = selectionCleared && decision?.state === 'ready' && status === 'BLOCKED';
  const passed = decision?.checks?.filter(check => check.outcome === 'pass') || [];
  const Icon = loading ? Loader2 : status === 'CLEARED' ? CheckCircle2 : status === 'BLOCKED' && !staffRejected ? XCircle : AlertCircle;
  const inactiveReason = decision?.state === 'inactive' ? decision.inactiveReason : undefined;
  const inactiveTitle = inactiveReason === 'before_cutoff' ? `Blocked · ${context === 'shift' ? 'shift is' : 'service ends'} before assignment checks start`
    : inactiveReason === 'no_applicable_checks' ? 'Blocked · no enabled check applies to this assignment'
    : inactiveReason === 'checks_disabled' ? 'Blocked · assignment checks are turned off' : 'Blocked · no applicable assignment checks enabled';
  const program = decisionProgram(decision);
  const linkContext = decisionLinkContext(decision);
  const insightContext = context === 'staff' ? 'client_staff_assignment' : 'shift_assignment';
  const inactivePlainMessage = inactiveReason === 'before_cutoff'
    ? `${context === 'shift' ? 'This shift is before' : 'This service ends before'} ${decision?.checksStartDate || 'the date'} when assignment checks start, so staff can't be assigned to it.`
    : 'Assignment is blocked. The agency owner must enable applicable requirements in Settings → Assignment checks.';
  const settingsLink = <a href="/agency/agency-settings?tab=assignmentChecks" className="text-primary underline underline-offset-2 hover:no-underline">Settings → Assignment checks</a>;
  const title = loading ? 'Checking requirements…' : unavailable ? 'Checks unavailable' : decision?.state === 'inactive' ? inactiveTitle : status === 'CLEARED' ? 'Cleared · configured requirements passed' : staffRejected ? 'Staff not selected · requirements not met' : status === 'BLOCKED' ? 'Blocked · requirements need attention' : 'Warning · requirements need review';
  const color = loading || unavailable ? 'bg-slate-50 text-foreground' : status === 'CLEARED' ? 'bg-emerald-50 text-emerald-800' : status === 'BLOCKED' && !staffRejected ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900';
  return <section ref={panel} tabIndex={-1} className="my-4 overflow-hidden rounded-2xl border border-[#dce6e8] bg-white text-sm" aria-label="Assignment checks" aria-live="polite">
    <div className={`flex items-start gap-3 px-5 py-4 ${color}`}>
      <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
      <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs">{context === 'staff' ? 'Staff requirements' : 'Staff and client requirements'}{employeeName ? ` · ${employeeName}` : ''}{date ? ` · ${date}` : ''}</p></div>
    </div>
    {!loading && <>
      {unavailable ? <p role="alert" className="px-5 py-4"><span>{error || CHECKS_UNAVAILABLE}</span> <IssueAiInsightButton className="ml-1 inline-flex align-middle" linkContext={linkContext} issue={{message: error || CHECKS_UNAVAILABLE, code: 'checks_unavailable', severity: 'error', context: insightContext, program}} /></p> : decision?.state === 'inactive' ? <p className="px-5 py-4 text-muted-foreground">{inactiveReason === 'before_cutoff'
        ? <>{context === 'shift' ? 'This shift is before' : 'This service ends before'} {decision.checksStartDate ? <strong className="font-medium text-foreground">{decision.checksStartDate}</strong> : 'the date'} when assignment checks start, so staff can't be assigned to it. Update the service to its current authorization dates, or move the start date in {settingsLink}.</>
        : <>Assignment is blocked. The agency owner must enable applicable requirements in {settingsLink}.</>} <IssueAiInsightButton className="ml-1 inline-flex align-middle" linkContext={linkContext} issue={{message: inactivePlainMessage, code: inactiveReason || 'no_applicable_checks', severity: 'mandatory', context: insightContext, program}} /></p> : <>
        {staffRejected && <p className="px-5 pt-4">Search for another staff member. This person's unmet requirements are shown below.</p>}
        {error && <p role="alert" className="px-5 pt-4"><span>{error}</span> <IssueAiInsightButton className="ml-1 inline-flex align-middle" linkContext={linkContext} issue={{message: error, code: 'checks_unavailable', severity: 'error', context: insightContext, program}} /></p>}
        <div className="divide-y divide-border px-5">{decision?.findings.map(f => <div className="flex gap-3 py-3" key={`${f.ruleId}:${f.code}`}>
          {f.severity === 'mandatory' ? <XCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-red-700" /> : <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />}
          <div className="min-w-0 flex-1"><p className="break-words"><span>{f.message}</span>{status === 'BLOCKED' && f.severity === 'mandatory' && <> <IssueAiInsightButton className="ml-1 inline-flex align-middle" linkContext={linkContext} issue={{message: f.message, ruleId: f.ruleId, code: f.code, severity: f.severity, context: insightContext, program}} /></>}</p><p className="mt-1 text-xs text-muted-foreground">{f.severity === 'mandatory' ? 'Required · resolve before assigning' : 'Warning · acknowledgment required'}</p>
            {f.ruleId === 'medication_training' && decision && <MedicationVerification decision={decision} refresh={refresh} employeeName={employeeName} />}</div>
        </div>)}</div>
        {decision?.hasRestrictedFindings && <p className="px-5 py-3"><span>An agency administrator must review requirements you cannot view.</span>{status === 'BLOCKED' && <> <IssueAiInsightButton className="ml-1 inline-flex align-middle" linkContext={linkContext} issue={{message: 'An agency administrator must review requirements you cannot view.', code: 'restricted_findings', severity: 'mandatory', context: insightContext, program}} /></>}</p>}
        {!!passed.length && <details className="border-t border-[#dce6e8] px-5 py-3"><summary className="cursor-pointer text-muted-foreground">{passed.length} {passed.length === 1 ? 'check' : 'checks'} passed</summary><ul className="mt-2 space-y-2">{passed.map(check => <li key={check.ruleId} className="flex items-center gap-3"><CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-700" /><span>{check.label}</span></li>)}</ul></details>}
        {status === 'WARNING' && decision?.canAcknowledge && <div className="space-y-3 border-t border-[#dce6e8] px-5 py-4">
          <Checkbox label="I reviewed these warnings" checked={draft?.consent === true && draft.fingerprint === decision.fingerprint} onChange={event => onChange({reason: draft?.reason || '', consent: event.target.checked, fingerprint: decision.fingerprint})} />
          <div><label htmlFor={reasonId}>Reason for assigning with warnings</label><Textarea id={reasonId} className="mt-2" required maxLength={500} placeholder="Explain why this assignment can proceed" value={draft?.reason || ''} onChange={event => onChange({reason: event.target.value, consent: draft?.consent === true && draft.fingerprint === decision.fingerprint, fingerprint: decision.fingerprint})} /></div>
        </div>}
      </>}
      <div className="space-y-2 border-t border-[#dce6e8] px-5 py-3">
        <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}><RotateCw className="mr-2 h-4 w-4" aria-hidden="true" />{unavailable ? 'Retry checks' : 'Recheck requirements'}</Button>
        <p className="text-xs text-muted-foreground">{context === 'staff' ? 'Client documents are checked when creating a shift.' : 'Checks use the selected shift dates. Requirements are checked again when saving.'}</p>
      </div>
    </>}
  </section>;
}
