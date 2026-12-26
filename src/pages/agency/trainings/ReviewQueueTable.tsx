import {useEffect, useState} from 'react';
import {AlertTriangle, ChevronRight, FileStack} from 'lucide-react';
import {
    AgencyFilterSelect,
    AgencyListCard,
    AgencyPerson,
    AgencyPill,
    type AgencyTone,
    agencyOutlineButton,
    agencyRowLink,
    agencyTd,
    agencyTh,
    agencyTheadRow,
    agencyTr,
} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {trainingPolicyLabel} from './TrainingPolicyFields';
import {
    type TrainingPolicyScopeFilter,
    type TrainingQueueBucket,
    type TrainingReviewQueueCounts,
    type TrainingReviewQueueItem,
} from './trainingApi';
import {useTrainingReviewQueue} from './hooks/useTrainingReviewQueue';
import BatchCdsTranscriptModal from './BatchCdsTranscriptModal';
import type {InitialBatchSource} from './hooks/useBatchCdsTranscript';
import {pageButton} from './evidenceHelpers';

const BUCKETS: {value: TrainingQueueBucket; label: string; countKey: keyof TrainingReviewQueueCounts}[] = [
    {value: 'awaiting_review', label: 'Awaiting review', countKey: 'awaitingReview'},
    {value: 'overdue', label: 'Overdue', countKey: 'overdue'},
    {value: 'expired', label: 'Expired', countKey: 'expired'},
    {value: 'due_soon', label: 'Due soon', countKey: 'dueSoon'},
    {value: 'changes_requested', label: 'Changes requested', countKey: 'changesRequested'},
];

function bucketTone(item: TrainingReviewQueueItem, bucket: TrainingQueueBucket): AgencyTone {
    if (bucket === 'overdue' || bucket === 'expired') return 'red';
    if (bucket === 'awaiting_review' || bucket === 'changes_requested' || bucket === 'due_soon') return 'amber';
    if (['overdue', 'expired'].includes(item.deadlineState || '')) return 'red';
    return 'grey';
}

export interface ReviewQueueTableProps {
    scopeKey: string;
    agencyId?: string;
    mode?: string;
    onReviewEmployee: (employee: {
        id: string;
        fullName: string;
        role: string;
        profilePictureUrl?: string;
    }) => void;
    onCountsChange?: (counts: TrainingReviewQueueCounts | null) => void;
}

export default function ReviewQueueTable({
    scopeKey,
    agencyId,
    mode,
    onReviewEmployee,
    onCountsChange,
}: ReviewQueueTableProps) {
    const queue = useTrainingReviewQueue({scopeKey, agencyId, mode});
    const [batchTarget, setBatchTarget] = useState<{
        employee: {id: string; fullName: string; role: string};
        initialSource: InitialBatchSource | null;
    } | null>(null);

    useEffect(() => {
        onCountsChange?.(queue.counts);
    }, [queue.counts, onCountsChange]);

    const openBatchForRow = (item: TrainingReviewQueueItem) => {
        const cert = item.latestCertificate;
        const initialSource: InitialBatchSource | null = cert?.id
            ? {
                kind: 'training_certificate',
                id: cert.id,
                trainingId: item.trainingId || item.id,
                certificateId: cert.id,
                fileName: cert.fileName,
                completedOnDate: cert.completedOnDate,
            }
            : null;
        setBatchTarget({
            employee: {
                id: item.employeeId,
                fullName: item.employeeName || 'Staff member',
                role: item.employeeRole || 'Staff',
            },
            initialSource,
        });
    };

    return (
        <>
            <AgencyListCard label="Training review queue" className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div role="group" aria-label="Review queue buckets" className="flex flex-wrap items-center gap-1.5">
                        {BUCKETS.map(entry => {
                            const active = queue.bucket === entry.value;
                            const rawCount = queue.counts?.[entry.countKey];
                            return (
                                <button
                                    key={entry.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => queue.setBucket(entry.value)}
                                    className={cn(
                                        'inline-flex h-9 cursor-pointer items-center gap-2 rounded-[9px] border px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679]',
                                        active
                                            ? 'border-[#003839] bg-[#003839] font-medium text-white dark:border-[#0f7e7d] dark:bg-[#0f7e7d]'
                                            : 'border-[#dcdfe2] bg-white text-[#4b535b] hover:bg-[#f4f6f7] dark:border-white/15 dark:bg-transparent dark:text-[#c9d1d4] dark:hover:bg-white/5',
                                    )}
                                >
                                    <span>{entry.label}</span>
                                    {typeof rawCount === 'number' && (
                                        <span
                                            className={cn(
                                                'grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
                                                active
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-[#eef0f2] text-[#2a3138] dark:bg-white/10 dark:text-[#d2d9dc]',
                                            )}
                                        >
                                            {rawCount}{queue.countsApproximate ? '+' : ''}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    <AgencyFilterSelect
                        label="Rule type"
                        value={queue.policyScope}
                        onChange={val => queue.setPolicyScope(val as TrainingPolicyScopeFilter)}
                        options={[
                            {value: 'all', label: 'All rules'},
                            {value: 'platform', label: 'Regulatory baseline'},
                            {value: 'agency', label: 'Agency rules'},
                        ]}
                    />
                </div>

                {queue.timezoneInvalid && (
                    <div
                        role="alert"
                        className="mx-4 mb-4 flex items-center gap-2 rounded-[10px] border border-[#f5c2bd] bg-[#fdf2f1] px-3.5 py-2.5 text-[13px] text-[#b42318] dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]"
                    >
                        <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                        <span>
                            Set a valid agency time zone in Agency settings to evaluate overdue, expired, and due-soon deadlines.
                        </span>
                    </div>
                )}

                {queue.isFetching ? (
                    <div role="status" aria-label="Loading review queue" className="space-y-px border-t border-[#eceef0] dark:border-white/10">
                        <span className="sr-only">Loading review queue…</span>
                        {Array.from({length: 5}, (_, index) => (
                            <div key={index} aria-hidden="true" className="h-[62px] animate-pulse bg-[#f8f9fa] dark:bg-white/5" />
                        ))}
                    </div>
                ) : queue.isError ? (
                    <div className="border-t border-[#eceef0] px-6 py-14 text-center dark:border-white/10">
                        <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Unable to load review queue</p>
                        <p className="mt-1 text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">Try refreshing this view.</p>
                        <button type="button" onClick={() => void queue.refetch()} className={cn(agencyOutlineButton, 'mt-4')}>
                            Retry
                        </button>
                    </div>
                ) : queue.items.length === 0 ? (
                    queue.hasNext ? null : (
                        <div className="border-t border-[#eceef0] px-6 py-14 text-center dark:border-white/10">
                            <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">No trainings in this bucket</p>
                            <p className="mt-1 text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">
                                Everything in this queue is clear for the current filters.
                            </p>
                        </div>
                    )
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px]">
                            <thead>
                                <tr className={agencyTheadRow}>
                                    <th scope="col" className={agencyTh}>Staff</th>
                                    <th scope="col" className={agencyTh}>Training &amp; rule</th>
                                    <th scope="col" className={agencyTh}>Status</th>
                                    <th scope="col" className={agencyTh}>Evidence</th>
                                    <th scope="col" className={agencyTh}><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {queue.items.map(item => {
                                    const canBatchCds =
                                        item.policyScope !== 'agency'
                                        && item.courseSource === 'CDS'
                                        && item.policyContextState === 'current';
                                    return (
                                        <tr key={item.id} className={agencyTr}>
                                            <td className={agencyTd}>
                                                <AgencyPerson
                                                    name={item.employeeName || 'Staff member'}
                                                    detail={item.employeeRole || undefined}
                                                    imageUrl={item.employeeProfilePictureUrl || null}
                                                />
                                            </td>
                                            <td className={agencyTd}>
                                                <span className="block font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                    {item.name}
                                                </span>
                                                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                                    <AgencyPill tone={item.policyScope === 'agency' ? 'slate' : 'teal'}>
                                                        {item.policyScope === 'agency' ? 'Agency rule' : 'Regulatory'}
                                                    </AgencyPill>
                                                    {item.courseSource && (
                                                        <AgencyPill tone="grey">{item.courseSource}</AgencyPill>
                                                    )}
                                                </span>
                                            </td>
                                            <td className={agencyTd}>
                                                <AgencyPill tone={bucketTone(item, queue.bucket)}>
                                                    {queue.bucket === 'awaiting_review'
                                                        ? 'Awaiting review'
                                                        : queue.bucket === 'changes_requested'
                                                            ? 'Changes requested'
                                                            : trainingPolicyLabel(item)}
                                                </AgencyPill>
                                                {(item.dueDateKey || item.effectiveExpiryDateKey) && (
                                                    <span className="mt-1 block text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                        {item.effectiveExpiryDateKey
                                                            ? `Expires ${item.effectiveExpiryDateKey}`
                                                            : `Due ${item.dueDateKey}`}
                                                    </span>
                                                )}
                                            </td>
                                            <td className={agencyTd}>
                                                {item.latestCertificate ? (
                                                    <>
                                                        <span className="block max-w-[200px] truncate font-medium">
                                                            {item.latestCertificate.fileName}
                                                        </span>
                                                        <span className="mt-0.5 block text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                            Completed {item.latestCertificate.completedOnDate}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <span className="text-[13px] text-[#6b737a] dark:text-[#9aa4a8]">
                                                        No certificate uploaded
                                                    </span>
                                                )}
                                            </td>
                                            <td className={cn(agencyTd, 'whitespace-nowrap text-right')}>
                                                <div className="flex items-center justify-end gap-3">
                                                    {canBatchCds && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openBatchForRow(item)}
                                                            className={cn(agencyOutlineButton, 'h-8 px-2.5 text-[12px]')}
                                                        >
                                                            <FileStack aria-hidden="true" className="h-3.5 w-3.5" />
                                                            Batch CDS
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onReviewEmployee({
                                                                id: item.employeeId,
                                                                fullName: item.employeeName || 'Staff member',
                                                                role: item.employeeRole || 'Staff',
                                                                profilePictureUrl: item.employeeProfilePictureUrl || '',
                                                            })
                                                        }
                                                        className={agencyRowLink}
                                                    >
                                                        Review
                                                        <ChevronRight aria-hidden="true" className="h-4 w-4 no-underline" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {!queue.isFetching && !queue.isError && (queue.items.length > 0 || queue.hasPaging) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eceef0] px-4 py-3 text-[13px] text-[#4b535b] dark:border-white/10 dark:text-[#9aa4a8]">
                        <span>
                            {queue.items.length
                                ? `Showing ${queue.items.length} ${queue.items.length === 1 ? 'item' : 'items'}${queue.hasPaging ? ` · page ${queue.pageNumber}` : ''}`
                                : 'No more results on this page'}
                        </span>
                        {queue.hasPaging && (
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    aria-label="Previous queue page"
                                    className={pageButton}
                                    onClick={queue.goPrevious}
                                    disabled={!queue.hasPrevious}
                                >
                                    Previous
                                </button>
                                <button
                                    type="button"
                                    aria-label="Next queue page"
                                    className={pageButton}
                                    onClick={queue.goNext}
                                    disabled={!queue.hasNext}
                                >
                                    Next
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </AgencyListCard>

            {batchTarget && (
                <BatchCdsTranscriptModal
                    key={batchTarget.employee.id}
                    open
                    onOpenChange={open => {
                        if (!open) setBatchTarget(null);
                    }}
                    agencyId={agencyId}
                    mode={mode}
                    scopeKey={scopeKey}
                    employee={batchTarget.employee}
                    initialSource={batchTarget.initialSource}
                    onCompleted={() => {
                        void queue.refetch();
                    }}
                />
            )}
        </>
    );
}
