import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
    type EvidenceOptionItem,
    type EvidenceOptionKind,
    type TrainingData,
    parseTrainingApiError,
    useBatchCreditCdsTranscriptMutation,
    useLazyGetEvidenceOptionsQuery,
} from '../trainingApi';
import {buildSourceEvidenceRef, createRequestId} from '../evidenceHelpers';
import {todayDateKey} from '../TrainingPolicyFields';

export const MAX_BATCH_CDS_ITEMS = 25;

/** Strictly filters to pending, current, platform CDS policy trainings eligible for batch transcript credit. */
export function filterEligibleCdsTrainings(courses: TrainingData[]): TrainingData[] {
    return courses.filter(
        training =>
            Boolean(training.id)
            && training.source === 'policy'
            && training.policyScope !== 'agency'
            && training.policyContextState === 'current'
            && training.courseSource === 'CDS'
            && training.deadlineState !== 'satisfied'
            && training.deadlineState !== 'not_required',
    );
}

export interface InitialBatchSource {
    kind: EvidenceOptionKind;
    id: string;
    trainingId?: string;
    certificateId?: string;
    fileName?: string | null;
    completedOnDate?: string | null;
}

export interface UseBatchCdsTranscriptParams {
    open: boolean;
    agencyId?: string;
    employeeId: string;
    courses: TrainingData[];
    initialSource?: InitialBatchSource | null;
    onCompleted: (summary: {count: number; decision: 'accept' | 'link_only'; alreadyProcessed: boolean}) => void;
    onReloadRequired?: () => void;
}

export function useBatchCdsTranscript({
    open,
    agencyId,
    employeeId,
    courses,
    initialSource,
    onCompleted,
}: UseBatchCdsTranscriptParams) {
    const eligibleCourses = useMemo(() => filterEligibleCdsTrainings(courses), [courses]);
    const anchorTrainingId = initialSource?.trainingId || eligibleCourses[0]?.id || courses.find(c => c.source === 'policy' && c.id)?.id;

    const [sourceKind, setSourceKindState] = useState<EvidenceOptionKind>(initialSource?.kind ?? 'training_certificate');
    const [options, setOptions] = useState<EvidenceOptionItem[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [optionsError, setOptionsError] = useState('');
    const [selectedSource, setSelectedSourceState] = useState<EvidenceOptionItem | null>(null);

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [usePerCourseDates, setUsePerCourseDatesState] = useState(false);
    const [sharedDate, setSharedDateState] = useState('');
    const [perCourseDates, setPerCourseDates] = useState<Record<string, string>>({});
    const [decision, setDecisionState] = useState<'accept' | 'link_only'>('accept');
    const [requestId, setRequestId] = useState<string>(() => createRequestId('batch-cds'));

    const [error, setError] = useState('');
    const [staleTrainingIds, setStaleTrainingIds] = useState<string[]>([]);
    const [staleReloadRequired, setStaleReloadRequired] = useState(false);
    const [selfUploadBlocked, setSelfUploadBlocked] = useState(false);

    const [fetchOptions] = useLazyGetEvidenceOptionsQuery();
    const [batchCredit, {isLoading: submitting}] = useBatchCreditCdsTranscriptMutation();
    const generationRef = useRef(0);
    const staleTrainingIdsRef = useRef<string[]>([]);
    staleTrainingIdsRef.current = staleTrainingIds;
    const staleReloadRequiredRef = useRef(false);
    staleReloadRequiredRef.current = staleReloadRequired;
    const prevCoursesRef = useRef(courses);

    const clearStaleState = useCallback(() => {
        setStaleTrainingIds([]);
        setStaleReloadRequired(false);
        setError('');
    }, []);

    const loadOptions = useCallback(async (kind: EvidenceOptionKind, cursor?: string) => {
        if (!anchorTrainingId) return;
        const generation = ++generationRef.current;
        setLoadingOptions(true);
        setOptionsError('');
        if (!cursor) {
            setOptions([]);
            setNextCursor(null);
        }
        try {
            const response = await fetchOptions({
                trainingId: anchorTrainingId,
                kind,
                limit: 25,
                cursor,
            }).unwrap();
            if (generation !== generationRef.current) return;
            setOptions(prev => (cursor ? [...prev, ...response.items] : response.items));
            setNextCursor(response.nextCursor);
        } catch {
            if (generation === generationRef.current) {
                setOptionsError('Unable to load transcript files. Try again.');
            }
        } finally {
            if (generation === generationRef.current) {
                setLoadingOptions(false);
            }
        }
    }, [anchorTrainingId, fetchOptions]);

    useEffect(() => {
        if (!open) return;
        const kind = initialSource?.kind ?? 'training_certificate';
        setSourceKindState(kind);
        setSelectedSourceState(
            initialSource
                ? {
                    id: initialSource.id,
                    trainingId: initialSource.trainingId,
                    certificateId: initialSource.certificateId,
                    fileName: initialSource.fileName ?? 'Uploaded CDS transcript',
                    completedOnDate: initialSource.completedOnDate ?? null,
                }
                : null,
        );
        setSharedDateState(initialSource?.completedOnDate || '');
        setPerCourseDates({});
        setUsePerCourseDatesState(false);
        setDecisionState('accept');
        setError('');
        setStaleTrainingIds([]);
        setStaleReloadRequired(false);
        setSelfUploadBlocked(false);
        setRequestId(createRequestId('batch-cds'));
    }, [open, employeeId, initialSource?.id, initialSource?.kind, initialSource?.trainingId, initialSource?.certificateId]);

    useEffect(() => {
        if (prevCoursesRef.current !== courses) {
            prevCoursesRef.current = courses;
            if (staleTrainingIdsRef.current.length > 0 || staleReloadRequiredRef.current) {
                clearStaleState();
            }
        }
    }, [courses, clearStaleState]);

    useEffect(() => {
        if (!open) return;
        setSelectedIds(prev => {
            const validIds = new Set(eligibleCourses.map(c => c.id!));
            const kept = prev.filter(id => validIds.has(id));
            if (kept.length > 0) return kept.slice(0, MAX_BATCH_CDS_ITEMS);
            return eligibleCourses.slice(0, MAX_BATCH_CDS_ITEMS).map(c => c.id!);
        });
    }, [open, eligibleCourses]);

    useEffect(() => {
        if (!open || !anchorTrainingId) return;
        void loadOptions(sourceKind);
    }, [open, anchorTrainingId, sourceKind, loadOptions]);

    const setSourceKind = (next: EvidenceOptionKind) => {
        setSourceKindState(next);
        setSelectedSourceState(null);
        setError('');
        setSelfUploadBlocked(false);
        setRequestId(createRequestId('batch-cds'));
    };

    const selectSource = (option: EvidenceOptionItem) => {
        setSelectedSourceState(option);
        setSharedDateState(option.completedOnDate ?? '');
        setError('');
        setSelfUploadBlocked(false);
        setRequestId(createRequestId('batch-cds'));
    };

    const toggleCourse = (trainingId: string) => {
        setSelectedIds(prev => {
            if (prev.includes(trainingId)) {
                return prev.filter(id => id !== trainingId);
            }
            if (prev.length >= MAX_BATCH_CDS_ITEMS) return prev;
            return [...prev, trainingId];
        });
        setError('');
        setStaleTrainingIds([]);
        setStaleReloadRequired(false);
        setRequestId(createRequestId('batch-cds'));
    };

    const toggleSelectAll = () => {
        const cap = eligibleCourses.slice(0, MAX_BATCH_CDS_ITEMS).map(c => c.id!);
        setSelectedIds(prev => (prev.length === cap.length ? [] : cap));
        setError('');
        setStaleTrainingIds([]);
        setStaleReloadRequired(false);
        setRequestId(createRequestId('batch-cds'));
    };

    const setSharedDate = (value: string) => {
        setSharedDateState(value);
        setError('');
        setRequestId(createRequestId('batch-cds'));
    };

    const setUsePerCourseDates = (enabled: boolean) => {
        setUsePerCourseDatesState(enabled);
        if (enabled && sharedDate) {
            setPerCourseDates(prev => {
                const next = {...prev};
                for (const id of selectedIds) {
                    if (!next[id]) next[id] = sharedDate;
                }
                return next;
            });
        }
        setError('');
        setRequestId(createRequestId('batch-cds'));
    };

    const setCourseDate = (trainingId: string, value: string) => {
        setPerCourseDates(prev => ({...prev, [trainingId]: value}));
        setError('');
        setRequestId(createRequestId('batch-cds'));
    };

    const setDecision = (next: 'accept' | 'link_only') => {
        setDecisionState(next);
        setError('');
        setSelfUploadBlocked(false);
        setRequestId(createRequestId('batch-cds'));
    };

    const today = todayDateKey();
    const resolvedItems = useMemo(() => {
        const byId = new Map(eligibleCourses.map(c => [c.id!, c]));
        return selectedIds
            .map(id => {
                const course = byId.get(id);
                if (!course) return null;
                const date = usePerCourseDates ? (perCourseDates[id] || '') : sharedDate;
                return {
                    trainingId: id,
                    completedOnDate: date,
                    expectedReviewRevision: course.reviewRevision ?? 0,
                };
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
    }, [eligibleCourses, selectedIds, usePerCourseDates, perCourseDates, sharedDate]);

    const hasMissingDate = resolvedItems.some(item => !item.completedOnDate);
    const hasFutureDate = resolvedItems.some(item => item.completedOnDate > today);
    const sourceRef = buildSourceEvidenceRef(sourceKind, selectedSource);

    const canSubmit = Boolean(
        sourceRef
        && resolvedItems.length >= 1
        && resolvedItems.length <= MAX_BATCH_CDS_ITEMS
        && !hasMissingDate
        && !hasFutureDate
        && !submitting,
    );

    const submit = async () => {
        if (!sourceRef || !canSubmit) return;
        setError('');
        setStaleTrainingIds([]);
        setStaleReloadRequired(false);
        setSelfUploadBlocked(false);
        try {
            const response = await batchCredit({
                ...(agencyId ? {agencyId} : {}),
                employeeId,
                sourceEvidence: sourceRef,
                items: resolvedItems,
                decision,
                requestId,
            }).unwrap();
            onCompleted({
                count: response.results.length,
                decision,
                alreadyProcessed: response.alreadyProcessed,
            });
        } catch (cause) {
            const parsed = parseTrainingApiError(cause);
            if (parsed.status === 409 && parsed.code === 'STALE_REVISIONS') {
                setStaleTrainingIds(parsed.staleTrainingIds ?? []);
                setStaleReloadRequired(true);
                setError('One or more selected courses changed while you were reviewing. Reload courses and submit again.');
                setRequestId(createRequestId('batch-cds'));
                return;
            }
            if (parsed.status === 409 && parsed.code === 'BATCH_REQUEST_CONFLICT') {
                setRequestId(createRequestId('batch-cds'));
                setError('This batch request key was already used for different selections. A fresh request key is ready—submit again.');
                return;
            }
            if (parsed.status === 403 && decision === 'accept') {
                setSelfUploadBlocked(true);
                setError(
                    parsed.message
                    || 'You uploaded this source file, so another authorized reviewer must approve it. Switch to "Link for review only" to attach the transcript now.',
                );
                return;
            }
            setError(parsed.message || 'Unable to credit the CDS transcript. Check the selected courses and dates, then try again.');
        }
    };

    return {
        eligibleCourses,
        sourceKind,
        setSourceKind,
        options,
        nextCursor,
        loadingOptions,
        optionsError,
        loadOptions,
        selectedSource,
        selectSource,
        selectedIds,
        toggleCourse,
        toggleSelectAll,
        usePerCourseDates,
        setUsePerCourseDates,
        sharedDate,
        setSharedDate,
        perCourseDates,
        setCourseDate,
        decision,
        setDecision,
        hasMissingDate,
        hasFutureDate,
        canSubmit,
        submitting,
        error,
        staleTrainingIds,
        staleReloadRequired,
        clearStaleState,
        selfUploadBlocked,
        submit,
    };
}
