import {useCallback, useEffect, useRef, useState} from 'react';
import {AlertTriangle, CheckSquare, FileText, X} from 'lucide-react';
import {Dialog, DialogContent, DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {AgencyPill, AgencySegmented} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {toast} from 'sonner';
import {TrainingDateField, trainingPolicyLabel} from './TrainingPolicyFields';
import {SOURCE_TABS} from './evidenceHelpers';
import {
    type TrainingData,
    useLazyGetEmployeeTrainingsQuery,
} from './trainingApi';
import {
    type InitialBatchSource,
    MAX_BATCH_CDS_ITEMS,
    useBatchCdsTranscript,
} from './hooks/useBatchCdsTranscript';

export interface BatchCdsTranscriptModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    agencyId?: string;
    mode?: string;
    scopeKey?: string;
    employee: {id: string; fullName: string; role?: string} | null;
    /** Pre-loaded trainings when opened from ReviewTrainingsModal. When omitted, modal loads them lazily. */
    courses?: TrainingData[];
    initialSource?: InitialBatchSource | null;
    onCompleted?: () => void;
}

const MAX_COURSE_PAGES = 4;

export default function BatchCdsTranscriptModal({
    open,
    onOpenChange,
    agencyId,
    mode,
    scopeKey,
    employee,
    courses: externalCourses,
    initialSource = null,
    onCompleted,
}: BatchCdsTranscriptModalProps) {
    const [fetchedCourses, setFetchedCourses] = useState<TrainingData[]>([]);
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [coursesError, setCoursesError] = useState('');
    const [loadEmployeeTrainings] = useLazyGetEmployeeTrainingsQuery();
    const loadGeneration = useRef(0);
    const clearStaleStateRef = useRef<(() => void) | null>(null);

    const loadAllCourses = useCallback(async (): Promise<boolean> => {
        if (!employee?.id) return false;
        const generation = ++loadGeneration.current;
        setLoadingCourses(true);
        setCoursesError('');
        setFetchedCourses([]);
        try {
            const collected: TrainingData[] = [];
            let cursor: string | undefined;
            for (let pageIndex = 0; pageIndex < MAX_COURSE_PAGES; pageIndex += 1) {
                const page = await loadEmployeeTrainings({
                    ...(scopeKey ? {scopeKey} : {}),
                    employeeId: employee.id,
                    agencyId,
                    mode,
                    limit: 25,
                    cursor,
                }).unwrap();
                if (generation !== loadGeneration.current) return false;
                collected.push(...page.items);
                if (!page.nextCursor) break;
                cursor = page.nextCursor;
            }
            setFetchedCourses(collected);
            return true;
        } catch {
            if (generation === loadGeneration.current) {
                setCoursesError('Unable to load pending CDS trainings. Try again.');
            }
            return false;
        } finally {
            if (generation === loadGeneration.current) {
                setLoadingCourses(false);
            }
        }
    }, [agencyId, employee?.id, loadEmployeeTrainings, mode, scopeKey]);

    useEffect(() => {
        loadGeneration.current += 1;
        setFetchedCourses([]);
        setCoursesError('');
        if (!open || !employee?.id || externalCourses !== undefined) {
            setLoadingCourses(false);
            return;
        }
        void loadAllCourses();
        return () => {
            loadGeneration.current += 1;
        };
    }, [open, employee?.id, externalCourses, loadAllCourses]);

    const effectiveCourses = externalCourses !== undefined ? externalCourses : fetchedCourses;

    const handleReloadRequired = useCallback(() => {
        if (externalCourses === undefined) {
            void loadAllCourses().then(loaded => {
                if (loaded) {
                    clearStaleStateRef.current?.();
                }
            });
        }
        onCompleted?.();
    }, [externalCourses, loadAllCourses, onCompleted]);

    const batch = useBatchCdsTranscript({
        open,
        agencyId,
        employeeId: employee?.id ?? '',
        courses: effectiveCourses,
        initialSource,
        onCompleted: ({count, decision, alreadyProcessed}) => {
            if (alreadyProcessed) {
                toast.success(`CDS transcript was already applied to ${count} ${count === 1 ? 'course' : 'courses'}.`);
            } else if (decision === 'accept') {
                toast.success(`Approved ${count} CDS ${count === 1 ? 'course' : 'courses'} from transcript.`);
            } else {
                toast.success(`Linked transcript to ${count} CDS ${count === 1 ? 'course' : 'courses'} for review.`);
            }
            onCompleted?.();
            onOpenChange(false);
        },
        onReloadRequired: handleReloadRequired,
    });
    clearStaleStateRef.current = batch.clearStaleState;

    const handleDialogOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && batch.submitting) return;
        onOpenChange(nextOpen);
    };

    if (!employee) return null;

    const cappedCount = Math.min(batch.eligibleCourses.length, MAX_BATCH_CDS_ITEMS);
    const allSelected = cappedCount > 0 && batch.selectedIds.length === cappedCount;
    const staleSet = new Set(batch.staleTrainingIds);

    return (
        <Dialog open={open} onOpenChange={handleDialogOpenChange}>
            <DialogContent
                aria-describedby={undefined}
                showCloseButton={false}
                className="flex max-h-[92vh] w-[min(700px,95vw)] flex-col gap-0 overflow-hidden rounded-[24px] border border-[#e2eaea] bg-white p-0 dark:border-white/10 dark:bg-[#1b232b]"
            >
                <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#e2eaea] px-5 py-5 sm:px-6 dark:border-white/10">
                    <div>
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#007679] dark:text-[#7fd3d3]">
                            Multi-course CDS transcript
                        </p>
                        <DialogTitle className="text-xl font-semibold text-[#162a2c] dark:text-[#f4f6f7]">
                            Batch credit CDS trainings
                        </DialogTitle>
                        <p className="mt-1 text-xs text-[#627476] dark:text-[#9aa4a8]">
                            Apply one uploaded transcript to pending College of Direct Support (CDS) courses for{' '}
                            <strong className="font-semibold text-[#162a2c] dark:text-[#f4f6f7]">{employee.fullName}</strong>.
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Close batch CDS credit"
                        disabled={batch.submitting}
                        onClick={() => handleDialogOpenChange(false)}
                        className="rounded-full bg-[#f5f9f9] text-[#627476] dark:bg-white/10 dark:text-[#c9d1d4]"
                    >
                        <X className="size-4" />
                    </Button>
                </div>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 text-sm sm:px-6">
                    {loadingCourses ? (
                        <p role="status" className="py-6 text-center text-sm text-[#627476] dark:text-[#9aa4a8]">
                            Loading pending CDS courses…
                        </p>
                    ) : coursesError ? (
                        <div role="alert" className="rounded-xl border border-[#f5c2bd] bg-[#fdf2f1] p-4 text-sm text-[#b42318]">
                            <p>{coursesError}</p>
                            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void loadAllCourses()}>
                                Retry
                            </Button>
                        </div>
                    ) : batch.eligibleCourses.length === 0 ? (
                        <div className="rounded-xl border border-[#e4e7ea] bg-[#f8f9fa] p-6 text-center text-sm text-[#4b535b] dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8]">
                            <p className="font-medium text-[#10141a] dark:text-[#f4f6f7]">No pending CDS courses available</p>
                            <p className="mt-1 text-xs">
                                Batch transcript credit only applies to pending regulatory courses from the CDS course source (non-CDS and custom agency rules are excluded).
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Step 1: Source evidence file */}
                            <section aria-label="Transcript source file" className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4b535b] dark:text-[#9aa4a8]">
                                        1. Choose transcript file
                                    </h3>
                                    <AgencySegmented
                                        label="Transcript source type"
                                        value={batch.sourceKind}
                                        onChange={batch.setSourceKind}
                                        options={SOURCE_TABS}
                                    />
                                </div>

                                {batch.selectedSource && (
                                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#007679]/40 bg-[#e0f3f3]/50 px-3 py-2 text-xs dark:border-[#0f7e7d]/50 dark:bg-[#0f7e7d]/20">
                                        <span className="flex min-w-0 items-center gap-2 font-medium text-[#004e50] dark:text-[#8ce3e3]">
                                            <FileText aria-hidden="true" className="h-4 w-4 shrink-0" />
                                            <span className="truncate">
                                                Selected: {batch.selectedSource.fileName || 'Uploaded transcript'}
                                            </span>
                                        </span>
                                        <AgencyPill tone="teal">
                                            {batch.sourceKind === 'employee_document' ? 'Staff document' : 'Training certificate'}
                                        </AgencyPill>
                                    </div>
                                )}

                                {batch.loadingOptions && batch.options.length === 0 && (
                                    <p role="status" className="text-xs text-[#627476] dark:text-[#9aa4a8]">Loading files…</p>
                                )}
                                {batch.optionsError && (
                                    <p role="alert" className="text-xs text-[#b42318] dark:text-[#fca5a5]">{batch.optionsError}</p>
                                )}
                                {!batch.loadingOptions && !batch.optionsError && batch.options.length === 0 && !batch.selectedSource && (
                                    <p className="text-xs text-[#627476] dark:text-[#9aa4a8]">
                                        No {batch.sourceKind === 'employee_document' ? 'staff documents' : 'training certificates'} found for this employee.
                                    </p>
                                )}
                                {batch.options.length > 0 && (
                                    <div role="radiogroup" aria-label="Available transcript files" className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                                        {batch.options.map(option => {
                                            const key = `${option.trainingId ?? ''}-${option.id}`;
                                            const isSelected =
                                                batch.selectedSource?.id === option.id
                                                && batch.selectedSource?.trainingId === option.trainingId;
                                            return (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={isSelected}
                                                    onClick={() => batch.selectSource(option)}
                                                    className={cn(
                                                        'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                                                        isSelected
                                                            ? 'border-[#007679] bg-[#e0f3f3]/60 dark:border-[#0f7e7d] dark:bg-[#0f7e7d]/20'
                                                            : 'border-[#e4e7ea] bg-white hover:bg-[#f8f9fa] dark:border-white/10 dark:bg-[#151c22] dark:hover:bg-white/5',
                                                    )}
                                                >
                                                    <span className="min-w-0 truncate font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                        {option.fileName || 'Uploaded file'}
                                                    </span>
                                                    <span className="shrink-0 text-[11px] text-[#627476] dark:text-[#9aa4a8]">
                                                        {option.completedOnDate || (isSelected ? 'Selected' : 'Select')}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                                {batch.nextCursor && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={batch.loadingOptions}
                                        onClick={() => void batch.loadOptions(batch.sourceKind, batch.nextCursor!)}
                                    >
                                        Load more files
                                    </Button>
                                )}
                            </section>

                            {/* Step 2: Completion dates */}
                            <section aria-label="Completion dates" className="space-y-2.5 border-t border-[#eceef0] pt-4 dark:border-white/10">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4b535b] dark:text-[#9aa4a8]">
                                    2. Completion date
                                </h3>
                                <div className="flex flex-wrap items-end gap-4">
                                    {!batch.usePerCourseDates && (
                                        <TrainingDateField
                                            label="Shared completion date"
                                            value={batch.sharedDate}
                                            onChange={batch.setSharedDate}
                                            disabled={batch.submitting}
                                            noFutureDates
                                        />
                                    )}
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#4b535b] dark:text-[#c9d1d4]">
                                        <input
                                            type="checkbox"
                                            checked={batch.usePerCourseDates}
                                            onChange={e => batch.setUsePerCourseDates(e.target.checked)}
                                            className="h-4 w-4 rounded border-[#cdd3d8] accent-[#003839]"
                                        />
                                        Use different completion dates per course
                                    </label>
                                </div>
                                {batch.hasFutureDate && (
                                    <p role="alert" className="text-xs text-[#b42318] dark:text-[#fca5a5]">
                                        Completion dates cannot be in the future.
                                    </p>
                                )}
                            </section>

                            {/* Step 3: Pending CDS courses */}
                            <section aria-label="Pending CDS courses" className="space-y-2.5 border-t border-[#eceef0] pt-4 dark:border-white/10">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4b535b] dark:text-[#9aa4a8]">
                                        3. Select pending CDS courses ({batch.selectedIds.length} selected · max {MAX_BATCH_CDS_ITEMS})
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={batch.toggleSelectAll}
                                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#007679] underline underline-offset-4 hover:text-[#005c5e] dark:text-[#7fd3d3]"
                                    >
                                        <CheckSquare aria-hidden="true" className="h-3.5 w-3.5" />
                                        {allSelected ? 'Clear selection' : `Select all (${cappedCount})`}
                                    </button>
                                </div>
                                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                                    {batch.eligibleCourses.map(course => {
                                        const id = course.id!;
                                        const checked = batch.selectedIds.includes(id);
                                        const isStale = staleSet.has(id);
                                        const limitReached = !checked && batch.selectedIds.length >= MAX_BATCH_CDS_ITEMS;
                                        return (
                                            <div
                                                key={id}
                                                className={cn(
                                                    'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                                                    isStale
                                                        ? 'border-[#f0d58c] bg-[#fff8e6] dark:border-[#e0b400]/40 dark:bg-[#e0b400]/15'
                                                        : checked
                                                            ? 'border-[#007679]/40 bg-[#f5fbfb] dark:border-[#0f7e7d]/40 dark:bg-[#0f7e7d]/10'
                                                            : 'border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#151c22]',
                                                )}
                                            >
                                                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        disabled={limitReached || batch.submitting}
                                                        onChange={() => batch.toggleCourse(id)}
                                                        aria-label={course.name}
                                                        className="h-4 w-4 shrink-0 rounded border-[#cdd3d8] accent-[#003839]"
                                                    />
                                                    <span className="min-w-0">
                                                        <span className="block break-words font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                                            {course.name}
                                                        </span>
                                                        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#627476] dark:text-[#9aa4a8]">
                                                            <span>{trainingPolicyLabel(course)}</span>
                                                            {course.deadlineType === 'days_from_hire' && course.deadlineDays && (
                                                                <span>· {course.deadlineDays}d</span>
                                                            )}
                                                            {course.deadlineType === 'before_work' && <span>· Before work</span>}
                                                        </span>
                                                    </span>
                                                </label>
                                                <div className="flex items-center gap-2">
                                                    {isStale && <AgencyPill tone="amber">Changed — reload</AgencyPill>}
                                                    <AgencyPill tone="teal">CDS</AgencyPill>
                                                    {batch.usePerCourseDates && checked && (
                                                        <TrainingDateField
                                                            label={`Completion date for ${course.name}`}
                                                            value={batch.perCourseDates[id] || ''}
                                                            onChange={val => batch.setCourseDate(id, val)}
                                                            disabled={batch.submitting}
                                                            noFutureDates
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>

                            {/* Step 4: Decision */}
                            <section aria-label="Review decision" className="space-y-2 border-t border-[#eceef0] pt-4 dark:border-white/10">
                                <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#4b535b] dark:text-[#9aa4a8]">
                                    4. Review action
                                </h3>
                                <div className="flex flex-wrap gap-3 text-xs">
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#e4e7ea] px-3 py-2 dark:border-white/10">
                                        <input
                                            type="radio"
                                            name="batch-cds-decision"
                                            value="accept"
                                            checked={batch.decision === 'accept'}
                                            onChange={() => batch.setDecision('accept')}
                                            className="accent-[#003839]"
                                        />
                                        <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                            Link &amp; approve immediately
                                        </span>
                                    </label>
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#e4e7ea] px-3 py-2 dark:border-white/10">
                                        <input
                                            type="radio"
                                            name="batch-cds-decision"
                                            value="link_only"
                                            checked={batch.decision === 'link_only'}
                                            onChange={() => batch.setDecision('link_only')}
                                            className="accent-[#003839]"
                                        />
                                        <span className="font-medium text-[#10141a] dark:text-[#f4f6f7]">
                                            Link for review only
                                        </span>
                                    </label>
                                </div>
                            </section>

                            {batch.error && (
                                <div
                                    role="alert"
                                    className="space-y-2 rounded-xl border border-[#f5c2bd] bg-[#fdf2f1] p-3 text-xs text-[#b42318] dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]"
                                >
                                    <p className="flex items-start gap-2">
                                        <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                                        <span>{batch.error}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {(batch.staleReloadRequired || batch.staleTrainingIds.length > 0) && (
                                            <Button type="button" size="sm" variant="outline" onClick={handleReloadRequired}>
                                                Reload courses
                                            </Button>
                                        )}
                                        {batch.selfUploadBlocked && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => batch.setDecision('link_only')}
                                            >
                                                Switch to link for review only
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#e2eaea] px-5 py-4 sm:px-6 dark:border-white/10">
                    <Button type="button" variant="outline" disabled={batch.submitting} onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    {batch.eligibleCourses.length > 0 && (
                        <Button
                            type="button"
                            disabled={!batch.canSubmit}
                            onClick={() => void batch.submit()}
                            className="bg-[#003839] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
                        >
                            {batch.submitting
                                ? 'Applying transcript…'
                                : batch.decision === 'accept'
                                    ? `Approve ${batch.selectedIds.length} selected ${batch.selectedIds.length === 1 ? 'course' : 'courses'}`
                                    : `Link ${batch.selectedIds.length} selected ${batch.selectedIds.length === 1 ? 'course' : 'courses'}`}
                        </Button>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
