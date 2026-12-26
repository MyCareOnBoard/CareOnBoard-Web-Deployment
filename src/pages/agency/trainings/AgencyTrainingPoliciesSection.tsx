import {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, Archive, Lock, Pause, Pencil, Play, Plus} from 'lucide-react';
import {toast} from 'sonner';
import {ConfirmDialog, ConfirmDialogContent} from '@/components/ui/confirm-dialog';
import {
    AgencyFilterSelect,
    AgencyListCard,
    AgencyPill,
    AgencySearchField,
    agencyOutlineButton,
    agencyPrimaryButton,
    agencyRowLink,
    agencyTd,
    agencyTh,
    agencyTheadRow,
    agencyTr,
} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {
    type AgencyTrainingProgramScope,
    type AgencyTrainingRule,
    type PlatformCatalogRequirement,
    type TrainingDeadlineConfig,
    parseTrainingApiError,
} from './trainingApi';
import {useAgencyTrainingRules} from './hooks/useAgencyTrainingRules';
import AgencyTrainingRuleModal from './AgencyTrainingRuleModal';

export interface AgencyTrainingPoliciesSectionProps {
    scopeKey: string;
    agencyId?: string;
    /** Increment to trigger opening the Create Rule modal from a parent header button. */
    createTrigger?: number;
    onCreateTriggerConsumed?: () => void;
}

function formatDeadline(deadline: TrainingDeadlineConfig, renewalMonths: number | null): string {
    const base = deadline.type === 'days_from_hire'
        ? `${deadline.days} ${deadline.days === 1 ? 'day' : 'days'} from hire`
        : 'Before work';
    if (renewalMonths) {
        return `${base} · Every ${renewalMonths}m`;
    }
    return `${base} · No renewal`;
}

function formatScopeLabel(scope: AgencyTrainingProgramScope): string {
    if (scope === 'all') return 'DDD · HHA';
    return scope.toUpperCase();
}

export default function AgencyTrainingPoliciesSection({
    scopeKey,
    agencyId,
    createTrigger = 0,
    onCreateTriggerConsumed,
}: AgencyTrainingPoliciesSectionProps) {
    const rules = useAgencyTrainingRules({scopeKey, agencyId});
    const [programFilter, setProgramFilter] = useState<'all' | 'ddd' | 'hha'>('all');
    const [sourceFilter, setSourceFilter] = useState<'all' | 'CDS' | 'BC' | 'PDT'>('all');
    const [catalogSearch, setCatalogSearch] = useState('');

    const [modalOpen, setModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
    const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
    const [archivingRule, setArchivingRule] = useState<AgencyTrainingRule | null>(null);
    const lastConsumedTriggerRef = useRef(0);

    const editingRule = useMemo(
        () => (editingRuleId ? rules.agencyRules.find(r => r.ruleId === editingRuleId) ?? null : null),
        [editingRuleId, rules.agencyRules],
    );

    const atLimit = rules.ruleCount >= rules.maxRules;

    useEffect(() => {
        if (createTrigger === 0) {
            lastConsumedTriggerRef.current = 0;
            return;
        }
        if (createTrigger === lastConsumedTriggerRef.current || !rules.data) return;
        lastConsumedTriggerRef.current = createTrigger;
        if (rules.canEdit && !atLimit) {
            setModalMode('create');
            setEditingRuleId(null);
            setModalOpen(true);
        }
        onCreateTriggerConsumed?.();
    }, [createTrigger, rules.data, rules.canEdit, atLimit, onCreateTriggerConsumed]);

    const filteredPlatformRequirements = useMemo(() => {
        const list = rules.platformCatalog?.requirements ?? [];
        const needle = catalogSearch.trim().toLowerCase();
        return list.filter((req: PlatformCatalogRequirement) => {
            if (programFilter !== 'all' && !req.programs[programFilter]?.enabled) return false;
            if (sourceFilter !== 'all' && req.courseSource !== sourceFilter) return false;
            if (needle && !req.label.toLowerCase().includes(needle) && !req.id.toLowerCase().includes(needle)) {
                return false;
            }
            return true;
        });
    }, [rules.platformCatalog?.requirements, programFilter, sourceFilter, catalogSearch]);

    const openCreate = () => {
        setModalMode('create');
        setEditingRuleId(null);
        setModalOpen(true);
    };

    const openEdit = (rule: AgencyTrainingRule) => {
        setModalMode('edit');
        setEditingRuleId(rule.ruleId);
        setModalOpen(true);
    };

    const handleTogglePause = async (rule: AgencyTrainingRule) => {
        const nextStatus = rule.status === 'paused' ? 'active' : 'paused';
        try {
            await rules.setRuleStatus(rule, nextStatus);
            toast.success(
                nextStatus === 'paused'
                    ? `"${rule.label}" paused. Existing completions are preserved.`
                    : `"${rule.label}" resumed.`,
            );
        } catch (cause) {
            const parsed = parseTrainingApiError(cause);
            toast.error(parsed.message || 'Unable to update rule status.');
        }
    };

    const handleConfirmArchive = async () => {
        if (!archivingRule) return;
        const target = archivingRule;
        try {
            await rules.setRuleStatus(target, 'archived');
            toast.success(`"${target.label}" archived. Historical records are retained.`);
            setArchivingRule(null);
        } catch (cause) {
            const parsed = parseTrainingApiError(cause);
            toast.error(parsed.message || 'Unable to archive rule.');
            setArchivingRule(null);
        }
    };

    if (rules.isFetching && !rules.data) {
        return (
            <div role="status" aria-label="Loading auto-assign rules" className="mt-5 space-y-4">
                <div className="h-32 animate-pulse rounded-[16px] bg-[#f8f9fa] dark:bg-white/5" />
                <div className="h-48 animate-pulse rounded-[16px] bg-[#f8f9fa] dark:bg-white/5" />
            </div>
        );
    }

    if (rules.isError) {
        return (
            <AgencyListCard label="Auto-assign rules error" className="mt-5 px-6 py-12 text-center">
                <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                    Unable to load auto-assign rules
                </p>
                <p className="mt-1 text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">
                    Refresh the page or try again.
                </p>
                <button type="button" onClick={() => void rules.refetch()} className={cn(agencyOutlineButton, 'mt-4')}>
                    Retry
                </button>
            </AgencyListCard>
        );
    }

    return (
        <div className="mt-5 space-y-5">
            {rules.conflictMessage && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#f5c2bd] bg-[#fdf2f1] px-4 py-3 text-[13px] text-[#b42318] dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]"
                >
                    <span className="flex items-center gap-2">
                        <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                        {rules.conflictMessage}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            rules.clearConflict();
                            void rules.refetch();
                        }}
                        className={cn(agencyOutlineButton, 'h-8 px-3 text-[12px]')}
                    >
                        Reload rules
                    </button>
                </div>
            )}

            {/* Layer 1: Locked Platform Regulatory Baseline */}
            <AgencyListCard label="Platform regulatory baseline">
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                Platform regulatory requirements
                            </h2>
                            <AgencyPill tone="teal">
                                <Lock aria-hidden="true" className="h-3 w-3" />
                                Locked · Policy v{rules.platformCatalog?.version ?? 1}
                            </AgencyPill>
                        </div>
                        <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                            Managed by CareOnBoard · Read-only. Automatically assigned to eligible active staff.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <AgencyFilterSelect
                            label="Program"
                            value={programFilter}
                            onChange={val => setProgramFilter(val as 'all' | 'ddd' | 'hha')}
                            options={[
                                {value: 'all', label: 'All'},
                                {value: 'ddd', label: 'DDD'},
                                {value: 'hha', label: 'HHA'},
                            ]}
                        />
                        <AgencyFilterSelect
                            label="Source"
                            value={sourceFilter}
                            onChange={val => setSourceFilter(val as 'all' | 'CDS' | 'BC' | 'PDT')}
                            options={[
                                {value: 'all', label: 'All'},
                                {value: 'CDS', label: 'CDS'},
                                {value: 'BC', label: 'BC'},
                                {value: 'PDT', label: 'PDT'},
                            ]}
                        />
                        <AgencySearchField
                            label="Search regulatory requirements"
                            placeholder="Search baseline..."
                            value={catalogSearch}
                            onChange={setCatalogSearch}
                            className="w-full sm:w-[210px]"
                        />
                    </div>
                </div>

                {filteredPlatformRequirements.length === 0 ? (
                    <div className="border-t border-[#eceef0] px-6 py-10 text-center text-[14px] text-[#4b535b] dark:border-white/10 dark:text-[#9aa4a8]">
                        No regulatory requirements match these filters.
                    </div>
                ) : (
                    <div className="max-h-[380px] overflow-auto">
                        <table className="w-full min-w-[720px]">
                            <thead>
                                <tr className={agencyTheadRow}>
                                    <th scope="col" className={agencyTh}>Requirement</th>
                                    <th scope="col" className={agencyTh}>Source</th>
                                    <th scope="col" className={agencyTh}>Programs &amp; deadlines</th>
                                    <th scope="col" className={agencyTh}>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPlatformRequirements.map(req => {
                                    const programEntries = Object.entries(req.programs).filter(
                                        ([, cfg]) => cfg && cfg.enabled,
                                    );
                                    return (
                                        <tr key={req.id} className={agencyTr}>
                                            <td className={agencyTd}>
                                                <span className="block font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                    {req.label}
                                                </span>
                                                <span className="mt-0.5 block text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                    {req.applicabilityMode === 'cpr_service'
                                                        ? 'Conditional on CPR service (DDD) · All HHA staff'
                                                        : 'All eligible staff'}
                                                </span>
                                            </td>
                                            <td className={agencyTd}>
                                                <AgencyPill tone="teal">{req.courseSource}</AgencyPill>
                                            </td>
                                            <td className={agencyTd}>
                                                <div className="space-y-1 text-[13px]">
                                                    {programEntries.map(([prog, cfg]) => cfg && (
                                                        <div key={prog} className="flex flex-wrap items-center gap-1.5">
                                                            <AgencyPill tone="slate">{prog.toUpperCase()}</AgencyPill>
                                                            <span>{formatDeadline(cfg.deadline, cfg.renewalMonths)}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className={agencyTd}>
                                                <AgencyPill tone="grey">
                                                    <Lock aria-hidden="true" className="h-3 w-3" />
                                                    Locked
                                                </AgencyPill>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </AgencyListCard>

            {/* Layer 2: Agency Custom Auto-Assign Rules */}
            <AgencyListCard label="Agency custom auto-assign rules">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                                Agency custom auto-assign rules
                            </h2>
                            <AgencyPill tone={atLimit ? 'amber' : 'grey'}>
                                {rules.ruleCount} / {rules.maxRules} rules
                            </AgencyPill>
                        </div>
                        <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                            Custom training templates automatically assigned to matching staff alongside regulatory baselines.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                            <input
                                type="checkbox"
                                checked={rules.includeArchived}
                                onChange={e => rules.setIncludeArchived(e.target.checked)}
                                className="h-4 w-4 rounded border-[#cdd3d8] accent-[#003839]"
                            />
                            Show archived
                        </label>
                        {rules.canEdit && (
                            <button
                                type="button"
                                disabled={atLimit || rules.mutating}
                                onClick={openCreate}
                                className={agencyPrimaryButton}
                            >
                                <Plus aria-hidden="true" className="h-4 w-4" />
                                New auto-assign rule
                            </button>
                        )}
                    </div>
                </div>

                {!rules.canEdit && (
                    <div className="border-t border-[#eceef0] bg-[#f8f9fa] px-4 py-2.5 text-[12px] text-[#4b535b] dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8]">
                        You have view-only access to agency auto-assign rules.
                    </div>
                )}

                {rules.canEdit && atLimit && (
                    <div className="border-t border-[#f0d58c] bg-[#fff8e6] px-4 py-2.5 text-[12px] text-[#6b4c00] dark:border-[#e0b400]/40 dark:bg-[#e0b400]/15 dark:text-[#f4d678]">
                        Maximum of {rules.maxRules} active or paused custom rules reached. Archive an unused rule before creating a new one.
                    </div>
                )}

                {rules.agencyRules.length === 0 ? (
                    <div className="border-t border-[#eceef0] px-6 py-12 text-center dark:border-white/10">
                        <p className="text-[15px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                            No custom auto-assign rules yet
                        </p>
                        <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                            {rules.canEdit
                                ? 'Create a custom rule to automatically assign agency-specific courses to eligible staff.'
                                : 'Custom rules created by your agency will appear here.'}
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px]">
                            <thead>
                                <tr className={agencyTheadRow}>
                                    <th scope="col" className={agencyTh}>Course template</th>
                                    <th scope="col" className={agencyTh}>Program</th>
                                    <th scope="col" className={agencyTh}>Deadline &amp; renewal</th>
                                    <th scope="col" className={agencyTh}>Assignment checks</th>
                                    <th scope="col" className={agencyTh}>Status</th>
                                    <th scope="col" className={agencyTh}><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {rules.agencyRules.map(rule => (
                                    <tr key={rule.ruleId} className={agencyTr}>
                                        <td className={agencyTd}>
                                            <span className="block font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                {rule.label}
                                            </span>
                                            {rule.description && (
                                                <span className="mt-0.5 block text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                    {rule.description}
                                                </span>
                                            )}
                                        </td>
                                        <td className={agencyTd}>
                                            <AgencyPill tone="slate">{formatScopeLabel(rule.programScope)}</AgencyPill>
                                        </td>
                                        <td className={agencyTd}>
                                            {formatDeadline(rule.deadline, rule.renewalMonths)}
                                        </td>
                                        <td className={agencyTd}>
                                            <AgencyPill tone={rule.enforceInAssignmentChecks ? 'teal' : 'grey'}>
                                                {rule.enforceInAssignmentChecks ? 'Enforced' : 'Tracking only'}
                                            </AgencyPill>
                                        </td>
                                        <td className={agencyTd}>
                                            <AgencyPill
                                                tone={
                                                    rule.status === 'active'
                                                        ? 'green'
                                                        : rule.status === 'paused'
                                                            ? 'amber'
                                                            : 'grey'
                                                }
                                            >
                                                {rule.status === 'active'
                                                    ? 'Active'
                                                    : rule.status === 'paused'
                                                        ? 'Paused'
                                                        : 'Archived'}
                                            </AgencyPill>
                                        </td>
                                        <td className={cn(agencyTd, 'whitespace-nowrap text-right')}>
                                            {rule.status === 'archived' ? (
                                                <span className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">Archived</span>
                                            ) : rule.canEdit ? (
                                                <div className="flex items-center justify-end gap-3">
                                                    <button
                                                        type="button"
                                                        disabled={rules.mutating}
                                                        onClick={() => openEdit(rule)}
                                                        className={agencyRowLink}
                                                    >
                                                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={rules.mutating}
                                                        onClick={() => void handleTogglePause(rule)}
                                                        className={cn(agencyOutlineButton, 'h-8 px-2.5 text-[12px]')}
                                                    >
                                                        {rule.status === 'paused' ? (
                                                            <>
                                                                <Play aria-hidden="true" className="h-3.5 w-3.5" />
                                                                Resume
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                                                                Pause
                                                            </>
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={rules.mutating}
                                                        onClick={() => setArchivingRule(rule)}
                                                        className={cn(
                                                            agencyOutlineButton,
                                                            'h-8 border-[#f5c2bd] px-2.5 text-[12px] text-[#b42318] hover:bg-[#fdf2f1] dark:border-[#ef4444]/40 dark:text-[#fca5a5]',
                                                        )}
                                                    >
                                                        <Archive aria-hidden="true" className="h-3.5 w-3.5" />
                                                        Archive
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                    {rules.canEdit ? 'Outside your program scope' : 'Read-only'}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </AgencyListCard>

            <AgencyTrainingRuleModal
                open={modalOpen}
                onOpenChange={nextOpen => {
                    setModalOpen(nextOpen);
                    if (!nextOpen) setEditingRuleId(null);
                }}
                mode={modalMode}
                rule={editingRule}
                editableProgramScopes={rules.editableProgramScopes}
                submitting={rules.mutating}
                onSubmitCreate={async payload => {
                    await rules.createRule(payload);
                    toast.success(`Auto-assign rule "${payload.label}" created.`);
                }}
                onSubmitEdit={async (rule, patch) => {
                    await rules.updateRule(rule, patch);
                    toast.success(`Auto-assign rule "${patch.label || rule.label}" updated.`);
                }}
            />

            <ConfirmDialog
                open={Boolean(archivingRule)}
                onOpenChange={open => {
                    if (!open && !rules.mutating) setArchivingRule(null);
                }}
            >
                <ConfirmDialogContent
                    className="max-w-md"
                    title="Archive auto-assign rule?"
                    description={`Archive "${archivingRule?.label ?? 'this rule'}"? Existing completion history is retained for audits, but the rule can no longer be edited or resumed and frees 1 slot toward your ${rules.maxRules}-rule limit.`}
                    confirmText="Archive rule"
                    cancelText="Keep rule"
                    isLoading={rules.mutating}
                    loadingText="Archiving…"
                    onConfirm={() => void handleConfirmArchive()}
                    onCancel={() => setArchivingRule(null)}
                />
            </ConfirmDialog>
        </div>
    );
}
