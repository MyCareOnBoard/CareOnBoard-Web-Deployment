import {useState} from 'react';
import {
    type AgencyTrainingRule,
    type AgencyTrainingRuleStatus,
    type CreateAgencyTrainingRuleRequest,
    type UpdateAgencyTrainingRuleRequest,
    parseTrainingApiError,
    useCreateAgencyTrainingRuleMutation,
    useGetAgencyTrainingPoliciesQuery,
    useSetAgencyTrainingRuleStatusMutation,
    useUpdateAgencyTrainingRuleMutation,
} from '../trainingApi';

export interface UseAgencyTrainingRulesParams {
    scopeKey: string;
    agencyId?: string;
    skip?: boolean;
}

export function useAgencyTrainingRules({scopeKey, agencyId, skip = false}: UseAgencyTrainingRulesParams) {
    const [includeArchived, setIncludeArchived] = useState(false);
    const [conflictMessage, setConflictMessage] = useState('');

    const query = useGetAgencyTrainingPoliciesQuery(
        {scopeKey, agencyId, ...(includeArchived ? {includeArchived: true} : {})},
        {skip: skip || !agencyId, refetchOnMountOrArgChange: true},
    );

    const [createRuleMutation, {isLoading: creating}] = useCreateAgencyTrainingRuleMutation();
    const [updateRuleMutation, {isLoading: updating}] = useUpdateAgencyTrainingRuleMutation();
    const [setStatusMutation, {isLoading: changingStatus}] = useSetAgencyTrainingRuleStatusMutation();

    const data = query.currentData;

    const handleMutationError = (cause: unknown): never => {
        const parsed = parseTrainingApiError(cause);
        if (parsed.status === 409 && (parsed.code === 'AGENCY_POLICY_CONFLICT' || parsed.code === 'AGENCY_RULE_CONFLICT')) {
            setConflictMessage(parsed.message || 'Agency training rules changed in another session. Reload to get the latest revision.');
            void query.refetch();
        }
        throw cause;
    };

    const createRule = async (payload: Omit<CreateAgencyTrainingRuleRequest, 'agencyId' | 'expectedSummaryRevision'>) => {
        setConflictMessage('');
        try {
            return await createRuleMutation({
                ...payload,
                ...(agencyId ? {agencyId} : {}),
                expectedSummaryRevision: data?.summaryRevision ?? 0,
            }).unwrap();
        } catch (cause) {
            return handleMutationError(cause);
        }
    };

    const updateRule = async (
        rule: AgencyTrainingRule,
        patch: Omit<UpdateAgencyTrainingRuleRequest, 'ruleId' | 'agencyId' | 'expectedRevision'>,
    ) => {
        setConflictMessage('');
        try {
            return await updateRuleMutation({
                ...patch,
                ruleId: rule.ruleId,
                ...(agencyId ? {agencyId} : {}),
                expectedRevision: rule.revision,
            }).unwrap();
        } catch (cause) {
            return handleMutationError(cause);
        }
    };

    const setRuleStatus = async (rule: AgencyTrainingRule, status: AgencyTrainingRuleStatus) => {
        setConflictMessage('');
        try {
            return await setStatusMutation({
                ruleId: rule.ruleId,
                ...(agencyId ? {agencyId} : {}),
                expectedRevision: rule.revision,
                status,
            }).unwrap();
        } catch (cause) {
            return handleMutationError(cause);
        }
    };

    const clearConflict = () => setConflictMessage('');

    return {
        data,
        platformCatalog: data?.platformCatalog ?? null,
        agencyRules: data?.agencyRules ?? [],
        summaryRevision: data?.summaryRevision ?? 0,
        activeRuleCount: data?.activeRuleCount ?? 0,
        ruleCount: data?.ruleCount ?? 0,
        maxRules: data?.maxRules ?? 20,
        canEdit: Boolean(data?.canEdit),
        editableProgramScopes: data?.editableProgramScopes ?? [],
        supportedClientTypes: data?.supportedClientTypes ?? [],
        allowedModes: data?.allowedModes ?? [],
        includeArchived,
        setIncludeArchived,
        conflictMessage,
        clearConflict,
        createRule,
        updateRule,
        setRuleStatus,
        mutating: creating || updating || changingStatus,
        isFetching: query.isFetching,
        isError: query.isError,
        refetch: query.refetch,
    };
}
