import {useCallback, useEffect, useRef, useState} from 'react';
import {toast} from 'sonner';
import {
    type EvidenceOptionItem,
    type EvidenceOptionKind,
    type PolicyEvidenceLinkResponse,
    type TrainingData,
    parseTrainingApiError,
    useLazyGetEvidenceOptionsQuery,
    usePolicyEvidenceMutation,
} from '../trainingApi';
import {buildSourceEvidenceRef, createRequestId} from '../evidenceHelpers';
import {todayDateKey} from '../TrainingPolicyFields';

export interface UseLinkEvidenceOptions {
    training: TrainingData;
    onChanged: () => void;
    onLinked?: () => void;
}

export function useLinkEvidence({training, onChanged, onLinked}: UseLinkEvidenceOptions) {
    const [kind, setKindState] = useState<EvidenceOptionKind>('training_certificate');
    const [items, setItems] = useState<EvidenceOptionItem[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [optionsError, setOptionsError] = useState('');
    const [selectedOption, setSelectedOption] = useState<EvidenceOptionItem | null>(null);
    const [completedOnDate, setCompletedOnDateState] = useState('');
    const [printedExpiryDate, setPrintedExpiryDateState] = useState('');
    const [requestId, setRequestId] = useState<string>(() => createRequestId('link'));
    const [linkedResult, setLinkedResult] = useState<{certificateId: string; reviewRevision: number} | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [conflict, setConflict] = useState(false);
    const [selfUploadWarning, setSelfUploadWarning] = useState('');
    const [success, setSuccess] = useState('');

    const [fetchOptions] = useLazyGetEvidenceOptionsQuery();
    const [mutatePolicy] = usePolicyEvidenceMutation();
    const generationRef = useRef(0);

    const loadOptions = useCallback(async (targetKind: EvidenceOptionKind, cursor?: string) => {
        if (!training.id) return;
        const generation = ++generationRef.current;
        setLoadingOptions(true);
        setOptionsError('');
        if (!cursor) {
            setItems([]);
            setNextCursor(null);
        }
        try {
            const response = await fetchOptions({
                trainingId: training.id,
                kind: targetKind,
                limit: 25,
                cursor,
            }).unwrap();
            if (generation !== generationRef.current) return;
            setItems(prev => (cursor ? [...prev, ...response.items] : response.items));
            setNextCursor(response.nextCursor);
        } catch {
            if (generation === generationRef.current) {
                setOptionsError('Unable to load existing staff files. Try again.');
            }
        } finally {
            if (generation === generationRef.current) {
                setLoadingOptions(false);
            }
        }
    }, [fetchOptions, training.id]);

    useEffect(() => {
        generationRef.current += 1;
        setSelectedOption(null);
        setCompletedOnDateState('');
        setPrintedExpiryDateState('');
        setLinkedResult(null);
        setError('');
        setConflict(false);
        setSelfUploadWarning('');
        setSuccess('');
        setRequestId(createRequestId('link'));
    }, [training.id]);

    const setKind = (nextKind: EvidenceOptionKind) => {
        setKindState(nextKind);
        setSelectedOption(null);
        setCompletedOnDateState('');
        setPrintedExpiryDateState('');
        setLinkedResult(null);
        setError('');
        setConflict(false);
        setSelfUploadWarning('');
        setRequestId(createRequestId('link'));
        void loadOptions(nextKind);
    };

    const selectOption = (option: EvidenceOptionItem) => {
        setSelectedOption(option);
        setLinkedResult(null);
        setError('');
        setConflict(false);
        setSelfUploadWarning('');
        setCompletedOnDateState(option.completedOnDate ?? '');
        setPrintedExpiryDateState(option.printedExpiryDate ?? '');
        setRequestId(createRequestId('link'));
    };

    const setCompletedOnDate = (value: string) => {
        setCompletedOnDateState(value);
        setLinkedResult(null);
        setError('');
        setRequestId(createRequestId('link'));
    };

    const setPrintedExpiryDate = (value: string) => {
        setPrintedExpiryDateState(value);
        setLinkedResult(null);
        setError('');
        setRequestId(createRequestId('link'));
    };

    const futureCompletion = Boolean(completedOnDate) && completedOnDate > todayDateKey();
    const canSubmit = Boolean(
        training.id
        && selectedOption
        && completedOnDate
        && !futureCompletion
        && !submitting,
    );

    const submit = async (approveImmediately: boolean) => {
        const sourceEvidence = buildSourceEvidenceRef(kind, selectedOption);
        if (!training.id || !sourceEvidence || !completedOnDate) return;
        if (futureCompletion) {
            setError("The completion date can't be in the future.");
            return;
        }
        setSubmitting(true);
        setError('');
        setConflict(false);
        setSelfUploadWarning('');
        setSuccess('');
        const expectedReviewRevision = training.reviewRevision ?? 0;

        try {
            let activeLink = linkedResult;
            if (!activeLink) {
                const linked = (await mutatePolicy({
                    trainingId: training.id,
                    employeeId: training.assignedDsp,
                    action: 'link-evidence',
                    data: {
                        sourceEvidence,
                        completedOnDate,
                        ...(printedExpiryDate ? {printedExpiryDate} : {}),
                        requestId,
                        expectedReviewRevision,
                    },
                }).unwrap()) as PolicyEvidenceLinkResponse | undefined;

                if (linked?.certificateId) {
                    activeLink = {
                        certificateId: linked.certificateId,
                        reviewRevision: linked.reviewRevision ?? expectedReviewRevision + 1,
                    };
                    setLinkedResult(activeLink);
                }
            }

            if (approveImmediately && activeLink?.certificateId) {
                try {
                    await mutatePolicy({
                        trainingId: training.id,
                        employeeId: training.assignedDsp,
                        action: 'review',
                        data: {
                            certificateId: activeLink.certificateId,
                            decision: 'accept',
                            expectedReviewRevision: Math.max(
                                activeLink.reviewRevision,
                                training.reviewRevision ?? 0,
                            ),
                        },
                    }).unwrap();
                    setLinkedResult(null);
                    setSuccess('Existing evidence linked and approved.');
                    toast.success('Existing evidence linked and approved.');
                    onChanged();
                    onLinked?.();
                    return;
                } catch (reviewCause) {
                    const reviewErr = parseTrainingApiError(reviewCause);
                    onChanged();
                    if (reviewErr.status === 403) {
                        setSelfUploadWarning(
                            'Evidence was linked for review, but because you uploaded this source file, another authorized reviewer must approve it.',
                        );
                        return;
                    }
                    if (reviewErr.status === 409) {
                        setLinkedResult(null);
                        setConflict(true);
                        setError('Evidence was linked, but the training changed before approval completed. Reload and approve from the refreshed review panel.');
                        return;
                    }
                    setError(reviewErr.message || 'Evidence was linked, but approval could not be saved. Reload and review the linked certificate.');
                    return;
                }
            }

            setLinkedResult(null);
            setSuccess('Existing evidence linked for review.');
            toast.success('Existing evidence linked for review.');
            onChanged();
            onLinked?.();
        } catch (cause) {
            const parsed = parseTrainingApiError(cause);
            if (parsed.status === 409) {
                setConflict(true);
                onChanged();
                setError(
                    parsed.message
                    || 'Training requirements or the linked file changed. Reload before linking again.',
                );
            } else {
                setError(parsed.message || 'Unable to link this evidence. Check your permissions and try again.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    const isCprEmployeeDocument =
        training.requirementId === 'cpr-certification' && kind === 'employee_document';

    return {
        kind,
        setKind,
        items,
        nextCursor,
        loadingOptions,
        optionsError,
        loadOptions,
        selectedOption,
        selectOption,
        completedOnDate,
        setCompletedOnDate,
        printedExpiryDate,
        setPrintedExpiryDate,
        futureCompletion,
        canSubmit,
        submitting,
        error,
        conflict,
        selfUploadWarning,
        success,
        isCprEmployeeDocument,
        submit,
    };
}
