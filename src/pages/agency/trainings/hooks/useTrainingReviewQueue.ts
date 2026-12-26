import {useEffect, useState} from 'react';
import {
    type TrainingPolicyScopeFilter,
    type TrainingQueueBucket,
    type TrainingReviewQueueCounts,
    useGetTrainingReviewQueueQuery,
} from '../trainingApi';

const DEFAULT_QUEUE_LIMIT = 20;

export interface UseTrainingReviewQueueParams {
    scopeKey: string;
    agencyId?: string;
    mode?: string;
    initialBucket?: TrainingQueueBucket;
    skip?: boolean;
}

export function useTrainingReviewQueue({
    scopeKey,
    agencyId,
    mode,
    initialBucket = 'awaiting_review',
    skip = false,
}: UseTrainingReviewQueueParams) {
    const [bucket, setBucketState] = useState<TrainingQueueBucket>(initialBucket);
    const [policyScope, setPolicyScopeState] = useState<TrainingPolicyScopeFilter>('all');
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
    const [cachedCounts, setCachedCounts] = useState<TrainingReviewQueueCounts | null>(null);
    const [countsApproximate, setCountsApproximate] = useState(false);

    useEffect(() => {
        setCursor(undefined);
        setCursorHistory([]);
        setCachedCounts(null);
        setCountsApproximate(false);
    }, [agencyId, mode, scopeKey]);

    const query = useGetTrainingReviewQueueQuery(
        {
            scopeKey,
            agencyId,
            mode,
            bucket,
            policyScope,
            limit: DEFAULT_QUEUE_LIMIT,
            cursor,
            includeCounts: !cursor,
        },
        {
            skip: skip || !agencyId,
            refetchOnMountOrArgChange: true,
        },
    );

    useEffect(() => {
        if (query.currentData?.counts) {
            setCachedCounts(query.currentData.counts);
            setCountsApproximate(Boolean(query.currentData.countsApproximate));
        }
    }, [query.currentData?.counts, query.currentData?.countsApproximate]);

    const setBucket = (next: TrainingQueueBucket) => {
        if (next === bucket) return;
        setBucketState(next);
        setCursor(undefined);
        setCursorHistory([]);
    };

    const setPolicyScope = (next: TrainingPolicyScopeFilter) => {
        if (next === policyScope) return;
        setPolicyScopeState(next);
        setCursor(undefined);
        setCursorHistory([]);
        setCachedCounts(null);
        setCountsApproximate(false);
    };

    const goNext = () => {
        const next = query.currentData?.nextCursor;
        if (!next) return;
        setCursorHistory(prev => [...prev, cursor]);
        setCursor(next);
    };

    const goPrevious = () => {
        if (cursorHistory.length === 0) return;
        const previous = cursorHistory[cursorHistory.length - 1];
        setCursorHistory(prev => prev.slice(0, -1));
        setCursor(previous);
    };

    const resetPage = () => {
        setCursor(undefined);
        setCursorHistory([]);
    };

    return {
        bucket,
        setBucket,
        policyScope,
        setPolicyScope,
        items: query.currentData?.items ?? [],
        counts: query.currentData?.counts ?? cachedCounts,
        countsApproximate: query.currentData?.counts ? Boolean(query.currentData.countsApproximate) : countsApproximate,
        localDate: query.currentData?.localDate ?? null,
        timezoneInvalid: Boolean(query.currentData?.timezoneInvalid),
        nextCursor: query.currentData?.nextCursor ?? null,
        pageNumber: cursorHistory.length + 1,
        hasPrevious: cursorHistory.length > 0,
        hasNext: Boolean(query.currentData?.nextCursor),
        hasPaging: cursorHistory.length > 0 || Boolean(query.currentData?.nextCursor),
        goNext,
        goPrevious,
        resetPage,
        refetch: query.refetch,
        isFetching: query.isFetching,
        isError: query.isError,
    };
}
