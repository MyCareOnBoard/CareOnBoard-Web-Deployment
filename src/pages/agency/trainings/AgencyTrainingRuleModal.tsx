import {useEffect, useState} from 'react';
import {AlertTriangle, X} from 'lucide-react';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {agencyField, agencyOutlineButton, agencyPrimaryButton} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {
    type AgencyTrainingProgramScope,
    type AgencyTrainingRule,
    type CreateAgencyTrainingRuleRequest,
    type TrainingDeadlineConfig,
    type UpdateAgencyTrainingRuleRequest,
    parseTrainingApiError,
} from './trainingApi';

export interface AgencyTrainingRuleModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    mode: 'create' | 'edit';
    rule?: AgencyTrainingRule | null;
    editableProgramScopes: AgencyTrainingProgramScope[];
    submitting: boolean;
    onSubmitCreate: (payload: Omit<CreateAgencyTrainingRuleRequest, 'agencyId' | 'expectedSummaryRevision'>) => Promise<void>;
    onSubmitEdit: (
        rule: AgencyTrainingRule,
        patch: Omit<UpdateAgencyTrainingRuleRequest, 'ruleId' | 'agencyId' | 'expectedRevision'>,
    ) => Promise<void>;
}

const SCOPE_LABELS: Record<AgencyTrainingProgramScope, string> = {
    all: 'All agency programs (DDD & HHA)',
    ddd: 'DDD only',
    hha: 'HHA only',
};

export default function AgencyTrainingRuleModal({
    open,
    onOpenChange,
    mode,
    rule,
    editableProgramScopes,
    submitting,
    onSubmitCreate,
    onSubmitEdit,
}: AgencyTrainingRuleModalProps) {
    const defaultScope: AgencyTrainingProgramScope =
        editableProgramScopes.includes('all')
            ? 'all'
            : editableProgramScopes[0] ?? 'ddd';

    const [label, setLabel] = useState('');
    const [description, setDescription] = useState('');
    const [evidenceCriteria, setEvidenceCriteria] = useState('');
    const [programScope, setProgramScope] = useState<AgencyTrainingProgramScope>(defaultScope);
    const [deadlineType, setDeadlineType] = useState<'before_work' | 'days_from_hire'>('days_from_hire');
    const [deadlineDays, setDeadlineDays] = useState('30');
    const [hasRenewal, setHasRenewal] = useState(false);
    const [renewalMonths, setRenewalMonths] = useState('12');
    const [renewalWindowDays, setRenewalWindowDays] = useState('30');
    const [enforceInAssignmentChecks, setEnforceInAssignmentChecks] = useState(false);
    const [requireRecertification, setRequireRecertification] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        setError('');
        setRequireRecertification(false);
        if (mode === 'edit' && rule) {
            setLabel(rule.label);
            setDescription(rule.description || '');
            setEvidenceCriteria(rule.evidenceCriteria || '');
            setProgramScope(rule.programScope);
            if (rule.deadline.type === 'days_from_hire') {
                setDeadlineType('days_from_hire');
                setDeadlineDays(String(rule.deadline.days));
            } else {
                setDeadlineType('before_work');
                setDeadlineDays('30');
            }
            if (rule.renewalMonths != null) {
                setHasRenewal(true);
                setRenewalMonths(String(rule.renewalMonths));
                setRenewalWindowDays(String(rule.renewalWindowDays ?? 30));
            } else {
                setHasRenewal(false);
                setRenewalMonths('12');
                setRenewalWindowDays('30');
            }
            setEnforceInAssignmentChecks(rule.enforceInAssignmentChecks === true);
        } else {
            setLabel('');
            setDescription('');
            setEvidenceCriteria('');
            setProgramScope(defaultScope);
            setDeadlineType('days_from_hire');
            setDeadlineDays('30');
            setHasRenewal(false);
            setRenewalMonths('12');
            setRenewalWindowDays('30');
            setEnforceInAssignmentChecks(false);
        }
    }, [open, mode, rule, defaultScope]);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError('');
        const trimmedLabel = label.trim();
        if (trimmedLabel.length < 2 || trimmedLabel.length > 140) {
            setError('Course name must be between 2 and 140 characters.');
            return;
        }
        let deadline: TrainingDeadlineConfig;
        if (deadlineType === 'days_from_hire') {
            const parsedDays = Number(deadlineDays);
            if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) {
                setError('Days from hire must be a whole number between 1 and 365.');
                return;
            }
            deadline = {type: 'days_from_hire', days: parsedDays};
        } else {
            deadline = {type: 'before_work'};
        }

        let parsedRenewalMonths: number | null = null;
        let parsedRenewalWindow = 30;
        if (hasRenewal) {
            parsedRenewalMonths = Number(renewalMonths);
            parsedRenewalWindow = Number(renewalWindowDays);
            if (!Number.isInteger(parsedRenewalMonths) || parsedRenewalMonths < 6 || parsedRenewalMonths > 60) {
                setError('Renewal cycle must be a whole number between 6 and 60 months.');
                return;
            }
            if (!Number.isInteger(parsedRenewalWindow) || parsedRenewalWindow < 7 || parsedRenewalWindow > 90) {
                setError('Renewal reminder window must be a whole number between 7 and 90 days.');
                return;
            }
        }

        try {
            if (mode === 'create') {
                await onSubmitCreate({
                    label: trimmedLabel,
                    description: description.trim(),
                    evidenceCriteria: evidenceCriteria.trim(),
                    programScope,
                    deadline,
                    renewalMonths: parsedRenewalMonths,
                    renewalWindowDays: parsedRenewalWindow,
                    enforceInAssignmentChecks,
                });
            } else if (rule) {
                await onSubmitEdit(rule, {
                    label: trimmedLabel,
                    description: description.trim(),
                    evidenceCriteria: evidenceCriteria.trim(),
                    programScope,
                    deadline,
                    renewalMonths: parsedRenewalMonths,
                    renewalWindowDays: parsedRenewalWindow,
                    enforceInAssignmentChecks,
                    ...(requireRecertification ? {requireRecertification: true} : {}),
                });
            }
            onOpenChange(false);
        } catch (cause) {
            const parsed = parseTrainingApiError(cause);
            setError(parsed.message || 'Unable to save this auto-assign rule. Check your inputs and try again.');
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={nextOpen => {
                if (!nextOpen && submitting) return;
                onOpenChange(nextOpen);
            }}
        >
            <DialogContent
                aria-describedby={undefined}
                showCloseButton={false}
                className="flex max-h-[92vh] w-[min(580px,95vw)] flex-col gap-0 overflow-hidden rounded-[24px] border border-[#e2eaea] bg-white p-0 dark:border-white/10 dark:bg-[#1b232b]"
            >
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#e2eaea] px-5 py-5 sm:px-6 dark:border-white/10">
                    <div>
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#007679] dark:text-[#7fd3d3]">
                            Agency auto-assign rule
                        </p>
                        <DialogTitle className="text-xl font-semibold text-[#162a2c] dark:text-[#f4f6f7]">
                            {mode === 'create' ? 'New auto-assign rule' : 'Edit auto-assign rule'}
                        </DialogTitle>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Close auto-assign rule dialog"
                        disabled={submitting}
                        onClick={() => onOpenChange(false)}
                        className="rounded-full bg-[#f5f9f9] text-[#627476] dark:bg-white/10 dark:text-[#c9d1d4]"
                    >
                        <X className="size-4" />
                    </Button>
                </div>

                <form onSubmit={event => void handleSubmit(event)} className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm sm:px-6">
                        <div className="space-y-1.5">
                            <label htmlFor="agency-rule-label" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                Course name <span className="text-[#b42318]">*</span>
                            </label>
                            <input
                                id="agency-rule-label"
                                type="text"
                                required
                                maxLength={140}
                                value={label}
                                onChange={e => setLabel(e.target.value)}
                                placeholder="e.g., Agency Fleet & Vehicle Safety Orientation"
                                disabled={submitting}
                                className={cn(agencyField, 'h-10')}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="agency-rule-description" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                Description (optional)
                            </label>
                            <textarea
                                id="agency-rule-description"
                                rows={2}
                                maxLength={500}
                                value={description}
                                onChange={e => setDescription(e.target.value)}
                                placeholder="Short internal summary shown to managers."
                                disabled={submitting}
                                className={cn(agencyField, 'py-2.5')}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="agency-rule-evidence" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                Evidence criteria (optional)
                            </label>
                            <textarea
                                id="agency-rule-evidence"
                                rows={2}
                                maxLength={500}
                                value={evidenceCriteria}
                                onChange={e => setEvidenceCriteria(e.target.value)}
                                placeholder="What proof staff must upload (e.g., signed checklist or completion certificate)."
                                disabled={submitting}
                                className={cn(agencyField, 'py-2.5')}
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <label htmlFor="agency-rule-program" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                    Program scope
                                </label>
                                <select
                                    id="agency-rule-program"
                                    value={programScope}
                                    onChange={e => setProgramScope(e.target.value as AgencyTrainingProgramScope)}
                                    disabled={submitting}
                                    className={cn(agencyField, 'h-10')}
                                >
                                    {editableProgramScopes.map(scope => (
                                        <option key={scope} value={scope}>
                                            {SCOPE_LABELS[scope]}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="agency-rule-deadline-type" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                    Deadline type
                                </label>
                                <select
                                    id="agency-rule-deadline-type"
                                    value={deadlineType}
                                    onChange={e => setDeadlineType(e.target.value as 'before_work' | 'days_from_hire')}
                                    disabled={submitting}
                                    className={cn(agencyField, 'h-10')}
                                >
                                    <option value="before_work">Before work</option>
                                    <option value="days_from_hire">Days from hire</option>
                                </select>
                            </div>
                        </div>

                        {deadlineType === 'days_from_hire' && (
                            <div className="space-y-1.5">
                                <label htmlFor="agency-rule-deadline-days" className="block text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                    Days from hire (1–365)
                                </label>
                                <input
                                    id="agency-rule-deadline-days"
                                    type="number"
                                    min={1}
                                    max={365}
                                    step={1}
                                    value={deadlineDays}
                                    onChange={e => setDeadlineDays(e.target.value)}
                                    disabled={submitting}
                                    className={cn(agencyField, 'h-10 max-w-[180px]')}
                                />
                            </div>
                        )}

                        <div className="space-y-3 rounded-xl border border-[#e4e7ea] bg-[#f8f9fa] p-3.5 dark:border-white/10 dark:bg-white/5">
                            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                <input
                                    type="checkbox"
                                    checked={hasRenewal}
                                    onChange={e => setHasRenewal(e.target.checked)}
                                    disabled={submitting}
                                    className="h-4 w-4 rounded border-[#cdd3d8] accent-[#003839]"
                                />
                                Requires periodic renewal
                            </label>
                            {hasRenewal && (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <label htmlFor="agency-rule-renewal-months" className="block text-xs text-[#4b535b] dark:text-[#9aa4a8]">
                                            Renewal cycle (months, 6–60)
                                        </label>
                                        <input
                                            id="agency-rule-renewal-months"
                                            type="number"
                                            min={6}
                                            max={60}
                                            step={1}
                                            value={renewalMonths}
                                            onChange={e => setRenewalMonths(e.target.value)}
                                            disabled={submitting}
                                            className={cn(agencyField, 'h-9')}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label htmlFor="agency-rule-renewal-window" className="block text-xs text-[#4b535b] dark:text-[#9aa4a8]">
                                            Reminder window (days, 7–90)
                                        </label>
                                        <input
                                            id="agency-rule-renewal-window"
                                            type="number"
                                            min={7}
                                            max={90}
                                            step={1}
                                            value={renewalWindowDays}
                                            onChange={e => setRenewalWindowDays(e.target.value)}
                                            disabled={submitting}
                                            className={cn(agencyField, 'h-9')}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="space-y-1.5 rounded-xl border border-[#e4e7ea] p-3.5 dark:border-white/10">
                            <label className="flex cursor-pointer items-start gap-2.5 text-xs font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                <input
                                    type="checkbox"
                                    checked={enforceInAssignmentChecks}
                                    onChange={e => setEnforceInAssignmentChecks(e.target.checked)}
                                    disabled={submitting}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#cdd3d8] accent-[#003839]"
                                />
                                <span>
                                    Enforce in staff assignment checks
                                    <span className="mt-0.5 block font-normal text-[#4b535b] dark:text-[#9aa4a8]">
                                        Off by default. When enabled, staff missing this active training will be flagged during shift and client assignment checks.
                                    </span>
                                </span>
                            </label>
                        </div>

                        {mode === 'edit' && (
                            <div className="space-y-1.5 rounded-xl border border-[#f0d58c] bg-[#fff8e6] p-3.5 dark:border-[#e0b400]/40 dark:bg-[#e0b400]/10">
                                <label className="flex cursor-pointer items-start gap-2.5 text-xs font-medium text-[#6b4c00] dark:text-[#f4d678]">
                                    <input
                                        type="checkbox"
                                        checked={requireRecertification}
                                        onChange={e => setRequireRecertification(e.target.checked)}
                                        disabled={submitting}
                                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#d69e00] accent-[#003839]"
                                    />
                                    <span>
                                        Require staff to re-submit evidence
                                        <span className="mt-0.5 block font-normal opacity-90">
                                            Only check this if updated requirements invalidate previously approved certificates.
                                        </span>
                                    </span>
                                </label>
                            </div>
                        )}

                        {error && (
                            <div
                                role="alert"
                                className="flex items-start gap-2 rounded-xl border border-[#f5c2bd] bg-[#fdf2f1] p-3 text-xs text-[#b42318] dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]"
                            >
                                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#e2eaea] px-5 py-4 sm:px-6 dark:border-white/10">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={() => onOpenChange(false)}
                            className={agencyOutlineButton}
                        >
                            Cancel
                        </button>
                        <button type="submit" disabled={submitting} className={agencyPrimaryButton}>
                            {submitting
                                ? 'Saving…'
                                : mode === 'create'
                                    ? 'Create rule'
                                    : 'Save changes'}
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
