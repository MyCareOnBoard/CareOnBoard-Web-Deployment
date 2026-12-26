import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import AgencyTrainingPoliciesSection from '../AgencyTrainingPoliciesSection';
import type {AgencyTrainingPoliciesResponse} from '../trainingApi';

const mocks = vi.hoisted(() => ({
    policiesData: undefined as AgencyTrainingPoliciesResponse | undefined,
    refetch: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    setStatus: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock('sonner', () => ({toast: {success: mocks.toastSuccess, error: mocks.toastError}}));
vi.mock('../trainingApi', async () => {
    const actual = await vi.importActual<typeof import('../trainingApi')>('../trainingApi');
    return {
        ...actual,
        useGetAgencyTrainingPoliciesQuery: () => ({
            currentData: mocks.policiesData,
            isFetching: false,
            isError: false,
            refetch: mocks.refetch,
        }),
        useCreateAgencyTrainingRuleMutation: () => [mocks.createRule, {isLoading: false}],
        useUpdateAgencyTrainingRuleMutation: () => [mocks.updateRule, {isLoading: false}],
        useSetAgencyTrainingRuleStatusMutation: () => [mocks.setStatus, {isLoading: false}],
    };
});

const samplePolicies: AgencyTrainingPoliciesResponse = {
    agencyId: 'agency-1',
    platformCatalog: {
        version: 3,
        publishedAt: '2026-12-01T00:00:00.000Z',
        locked: true,
        requirements: [
            {
                id: 'ddd-life-threatening-emergencies',
                label: 'DDD Life Threatening Emergencies',
                courseSource: 'CDS',
                applicabilityMode: 'always',
                systemLocked: true,
                minAcceptedPolicyVersion: 1,
                programs: {
                    ddd: {
                        enabled: true,
                        label: 'DDD Life Threatening Emergencies',
                        deadline: {type: 'before_work'},
                        renewalMonths: null,
                        renewalWindowDays: 30,
                    },
                },
            },
            {
                id: 'cpr-certification',
                label: 'CPR Certification',
                courseSource: 'PDT',
                applicabilityMode: 'cpr_service',
                systemLocked: true,
                minAcceptedPolicyVersion: 1,
                programs: {
                    ddd: {
                        enabled: true,
                        label: 'CPR Certification',
                        deadline: {type: 'days_from_hire', days: 30},
                        renewalMonths: 24,
                        renewalWindowDays: 30,
                    },
                    hha: {
                        enabled: true,
                        label: 'CPR Certification',
                        deadline: {type: 'before_work'},
                        renewalMonths: 24,
                        renewalWindowDays: 30,
                    },
                },
            },
        ],
    },
    agencyRules: [
        {
            ruleId: 'rule-fleet',
            agencyId: 'agency-1',
            requirementId: 'agency:rule-fleet',
            policyScope: 'agency',
            label: 'Agency Fleet Safety',
            description: 'Safe driving checklist',
            evidenceCriteria: 'Signed checklist',
            programScope: 'ddd',
            deadline: {type: 'days_from_hire', days: 30},
            renewalMonths: 12,
            renewalWindowDays: 30,
            enforceInAssignmentChecks: false,
            status: 'active',
            revision: 2,
            minAcceptedRevision: 1,
            canEdit: true,
            createdAt: null,
            createdBy: null,
            updatedAt: null,
            updatedBy: null,
        },
        {
            ruleId: 'rule-all',
            agencyId: 'agency-1',
            requirementId: 'agency:rule-all',
            policyScope: 'agency',
            label: 'Cross-Program HIPAA Addendum',
            description: '',
            evidenceCriteria: '',
            programScope: 'all',
            deadline: {type: 'before_work'},
            renewalMonths: null,
            renewalWindowDays: 30,
            enforceInAssignmentChecks: true,
            status: 'active',
            revision: 1,
            minAcceptedRevision: 1,
            canEdit: false,
            createdAt: null,
            createdBy: null,
            updatedAt: null,
            updatedBy: null,
        },
    ],
    summaryRevision: 5,
    activeRuleCount: 2,
    ruleCount: 2,
    maxRules: 20,
    supportedClientTypes: ['ddd', 'hha'],
    allowedModes: ['ddd'],
    canEdit: true,
    editableProgramScopes: ['ddd'],
};

describe('AgencyTrainingPoliciesSection', () => {
    beforeEach(() => {
        mocks.policiesData = structuredClone(samplePolicies);
        mocks.refetch.mockReset();
        mocks.createRule.mockReset();
        mocks.updateRule.mockReset();
        mocks.setStatus.mockReset();
        mocks.toastSuccess.mockReset();
        mocks.toastError.mockReset();
    });

    it('renders locked Layer 1 platform baselines with program/source filters and per-rule scope permissions', () => {
        render(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        expect(screen.getByText('Locked · Policy v3')).toBeInTheDocument();
        expect(screen.getByText('DDD Life Threatening Emergencies')).toBeInTheDocument();
        expect(screen.getByText('CPR Certification')).toBeInTheDocument();
        expect(screen.getByText('2 / 20 rules')).toBeInTheDocument();

        // Filter platform catalog by source PDT
        fireEvent.change(screen.getByLabelText(/Source:/i), {target: {value: 'PDT'}});
        expect(screen.queryByText('DDD Life Threatening Emergencies')).not.toBeInTheDocument();
        expect(screen.getByText('CPR Certification')).toBeInTheDocument();

        // Agency custom rules reflect per-rule canEdit
        expect(screen.getByText('Agency Fleet Safety')).toBeInTheDocument();
        expect(screen.getByText('Cross-Program HIPAA Addendum')).toBeInTheDocument();
        expect(screen.getByText('Outside your program scope')).toBeInTheDocument();
    });

    it('creates a new custom agency rule with enforceInAssignmentChecks unchecked by default', async () => {
        mocks.createRule.mockReturnValueOnce({
            unwrap: async () => ({rule: samplePolicies.agencyRules[0], summaryRevision: 6, ruleCount: 3}),
        });

        render(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        fireEvent.click(screen.getByRole('button', {name: /New auto-assign rule/i}));

        const enforceCheckbox = screen.getByLabelText(/Enforce in staff assignment checks/i);
        expect(enforceCheckbox).not.toBeChecked();

        fireEvent.change(screen.getByLabelText(/Course name/i), {target: {value: 'EVV Shift Notes Training'}});
        fireEvent.click(screen.getByRole('button', {name: 'Create rule'}));

        await waitFor(() => expect(mocks.createRule).toHaveBeenCalledTimes(1));
        expect(mocks.createRule).toHaveBeenCalledWith({
            agencyId: 'agency-1',
            expectedSummaryRevision: 5,
            label: 'EVV Shift Notes Training',
            description: '',
            evidenceCriteria: '',
            programScope: 'ddd',
            deadline: {type: 'days_from_hire', days: 30},
            renewalMonths: null,
            renewalWindowDays: 30,
            enforceInAssignmentChecks: false,
        });
    });

    it('pauses a rule and recovers from 409 AGENCY_RULE_CONFLICT by showing reload banner', async () => {
        mocks.setStatus.mockReturnValueOnce({
            unwrap: async () => {
                throw {status: 409, data: {code: 'AGENCY_RULE_CONFLICT', error: 'Rule changed in another tab.'}};
            },
        });

        render(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        fireEvent.click(screen.getByRole('button', {name: /Pause/i}));

        expect(await screen.findByRole('alert')).toHaveTextContent('Rule changed in another tab.');
        expect(screen.getByRole('button', {name: 'Reload rules'})).toBeInTheDocument();
        expect(mocks.refetch).toHaveBeenCalled();
    });

    it('hides create button when canEdit is false and disables it when 20-rule cap is reached', () => {
        mocks.policiesData = {...structuredClone(samplePolicies), canEdit: false, editableProgramScopes: []};
        const {rerender} = render(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        expect(screen.queryByRole('button', {name: /New auto-assign rule/i})).not.toBeInTheDocument();
        expect(screen.getByText(/view-only access/i)).toBeInTheDocument();

        mocks.policiesData = {...structuredClone(samplePolicies), canEdit: true, ruleCount: 20, maxRules: 20};
        rerender(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        expect(screen.getByRole('button', {name: /New auto-assign rule/i})).toBeDisabled();
        expect(screen.getByText(/Maximum of 20 active or paused custom rules reached/i)).toBeInTheDocument();
    });

    it('consumes createTrigger once and does not reopen the modal on archive or remount', async () => {
        const onConsumed = vi.fn();
        mocks.setStatus.mockReturnValueOnce({
            unwrap: async () => ({
                rule: {...samplePolicies.agencyRules[0], status: 'archived'},
                summaryRevision: 6,
                ruleCount: 19,
            }),
        });

        const {rerender, unmount} = render(
            <AgencyTrainingPoliciesSection
                scopeKey="scope"
                agencyId="agency-1"
                createTrigger={1}
                onCreateTriggerConsumed={onConsumed}
            />,
        );

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        expect(onConsumed).toHaveBeenCalledTimes(1);

        // Close modal (parent resets createTrigger to 0, or even if trigger stayed 1)
        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

        // Simulate being at cap then archiving a rule (atLimit flips true -> false) with trigger still 1
        mocks.policiesData = {...structuredClone(samplePolicies), ruleCount: 20, maxRules: 20};
        rerender(
            <AgencyTrainingPoliciesSection
                scopeKey="scope"
                agencyId="agency-1"
                createTrigger={1}
                onCreateTriggerConsumed={onConsumed}
            />,
        );
        mocks.policiesData = {...structuredClone(samplePolicies), ruleCount: 19, maxRules: 20};
        rerender(
            <AgencyTrainingPoliciesSection
                scopeKey="scope"
                agencyId="agency-1"
                createTrigger={1}
                onCreateTriggerConsumed={onConsumed}
            />,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(onConsumed).toHaveBeenCalledTimes(1);

        // Remount after parent consumed trigger (reset to 0): modal must not open
        unmount();
        render(
            <AgencyTrainingPoliciesSection
                scopeKey="scope"
                agencyId="agency-1"
                createTrigger={0}
                onCreateTriggerConsumed={onConsumed}
            />,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('refreshes editingRule revision after 409 AGENCY_RULE_CONFLICT so retrying Save sends the updated expectedRevision', async () => {
        mocks.updateRule
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {
                        status: 409,
                        data: {code: 'AGENCY_RULE_CONFLICT', error: 'Rule changed in another tab.'},
                    };
                },
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    rule: {...samplePolicies.agencyRules[0], revision: 4, label: 'Agency Fleet Safety v4'},
                    summaryRevision: 7,
                    ruleCount: 2,
                }),
            });

        const {rerender} = render(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        fireEvent.click(screen.getByRole('button', {name: /Edit/i}));
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText(/Course name/i), {target: {value: 'Agency Fleet Safety v3'}});
        fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));

        await waitFor(() => expect(mocks.updateRule).toHaveBeenCalledTimes(1));
        expect(mocks.updateRule).toHaveBeenCalledWith(
            expect.objectContaining({ruleId: 'rule-fleet', expectedRevision: 2}),
        );
        expect(mocks.refetch).toHaveBeenCalled();

        // Simulate refetched policies arriving with updated revision 3 for rule-fleet
        const refreshed = structuredClone(samplePolicies);
        refreshed.agencyRules[0].revision = 3;
        mocks.policiesData = refreshed;
        rerender(<AgencyTrainingPoliciesSection scopeKey="scope" agencyId="agency-1" />);

        fireEvent.change(screen.getByLabelText(/Course name/i), {target: {value: 'Agency Fleet Safety v4'}});
        fireEvent.click(screen.getByRole('button', {name: 'Save changes'}));

        await waitFor(() => expect(mocks.updateRule).toHaveBeenCalledTimes(2));
        expect(mocks.updateRule.mock.calls[1][0]).toEqual(
            expect.objectContaining({
                ruleId: 'rule-fleet',
                expectedRevision: 3,
                label: 'Agency Fleet Safety v4',
            }),
        );
    });
});
