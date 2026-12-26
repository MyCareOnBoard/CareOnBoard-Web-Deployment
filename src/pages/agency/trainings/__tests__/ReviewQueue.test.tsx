import {fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter, useLocation} from 'react-router';
import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.unmock('react-router');
import ReviewQueueTable from '../ReviewQueueTable';
import TrainingReadinessBanner from '../TrainingReadinessBanner';
import AgencyTrainings from '../index';
import type {
    TrainingReadinessResponse,
    TrainingReviewQueueQuery,
    TrainingReviewQueueResponse,
    TrainingStaffPage,
} from '../trainingApi';

const state = vi.hoisted(() => ({
    queueArgs: [] as TrainingReviewQueueQuery[],
    queueData: undefined as TrainingReviewQueueResponse | undefined,
    readinessData: undefined as TrainingReadinessResponse | undefined,
    staffData: {items: [], nextCursor: null} as TrainingStaffPage,
    refetchQueue: vi.fn(),
}));

vi.mock('@/hooks/useAssignmentReview', () => ({useAssignmentReviewScope: () => 'scope'}));
vi.mock('@/utils/auth', () => ({useAuth: () => ({user: {agencyId: 'agency-1'}})}));
vi.mock('@/hooks/useStaffLabels', () => ({useStaffLabels: () => ({labels: {noun: 'DSP', nounPlural: 'DSPs'}})}));
vi.mock('@/hooks/useEffectiveAgencyMode', () => ({useEffectiveAgencyMode: () => 'ddd'}));
vi.mock('sonner', () => ({toast: {success: vi.fn(), error: vi.fn()}}));
vi.mock('../assignTraining', () => ({default: () => null}));
vi.mock('../BatchCdsTranscriptModal', () => ({
    default: ({open, employee}: {open: boolean; employee: {fullName: string} | null}) =>
        open ? <div role="dialog" aria-label="Mock Batch CDS Modal">Batch CDS for {employee?.fullName}</div> : null,
}));
vi.mock('../trainingApi', async () => {
    const actual = await vi.importActual<typeof import('../trainingApi')>('../trainingApi');
    return {
        ...actual,
        useGetTrainingsQuery: () => ({currentData: state.staffData, isFetching: false, isError: false}),
        useGetTrainingReadinessQuery: () => ({currentData: state.readinessData, isFetching: false, isError: false}),
        useGetTrainingReviewQueueQuery: (args: TrainingReviewQueueQuery) => {
            state.queueArgs.push(args);
            return {currentData: state.queueData, isFetching: false, isError: false, refetch: state.refetchQueue};
        },
        useGetAgencyTrainingPoliciesQuery: () => ({
            currentData: {
                agencyId: 'agency-1',
                platformCatalog: {version: 2, publishedAt: null, locked: true, requirements: []},
                agencyRules: [],
                summaryRevision: 0,
                activeRuleCount: 1,
                ruleCount: 1,
                maxRules: 20,
                supportedClientTypes: ['ddd'],
                allowedModes: ['ddd'],
                canEdit: true,
                editableProgramScopes: ['ddd'],
            },
            isFetching: false,
            isError: false,
            refetch: vi.fn(),
        }),
        useSaveTrainingMutation: () => [vi.fn(), {isLoading: false}],
        useCreateAgencyTrainingRuleMutation: () => [vi.fn(), {isLoading: false}],
        useUpdateAgencyTrainingRuleMutation: () => [vi.fn(), {isLoading: false}],
        useSetAgencyTrainingRuleStatusMutation: () => [vi.fn(), {isLoading: false}],
    };
});

describe('ReviewQueueTable, TrainingReadinessBanner & Option A Hub', () => {
    beforeEach(() => {
        state.queueArgs.length = 0;
        state.refetchQueue.mockReset();
        state.readinessData = {
            agencyId: 'agency-1',
            timezone: {value: 'America/New_York', valid: true},
            monitoring: {state: 'active', enabled: true, canEnable: true},
            automation: {
                inventoryComplete: true,
                appliedCatalogVersion: 2,
                activeCatalogVersion: 2,
                pendingWorkCount: 0,
                erroredWorkCount: 0,
            },
            blockers: {
                missingHireDateCount: 2,
                missingHireDateSample: [{id: 'emp-missing', fullName: 'Devon Brooks'}],
                unansweredCprServiceRowCount: 3,
                unansweredCprClientSample: [{clientId: 'cli-1', clientName: 'Daniel Ortiz', unansweredRows: 3}],
                scanTruncated: false,
            },
        };
        state.queueData = {
            bucket: 'awaiting_review',
            items: [
                {
                    id: 'tr-1',
                    trainingId: 'tr-1',
                    agencyId: 'agency-1',
                    employeeId: 'emp-1',
                    employeeName: 'Maya Patel',
                    employeeRole: 'DSP',
                    employeeStatus: 'Assigned',
                    employeeProfilePictureUrl: '',
                    name: 'Shifting Expectations',
                    timeFrame: '',
                    assignedDsp: 'emp-1',
                    trainingType: 'policy',
                    completedAt: null,
                    status: 'Awaiting Review',
                    approved: false,
                    source: 'policy',
                    policyScope: 'platform',
                    policyContextState: 'current',
                    courseSource: 'CDS',
                    deadlineState: 'upcoming',
                    dueDateKey: '2026-12-30',
                    latestCertificate: {
                        id: 'a'.repeat(64),
                        fileName: 'CDS_Transcript.pdf',
                        completedOnDate: '2026-12-20',
                        printedExpiryDate: null,
                    },
                },
            ],
            nextCursor: 'cursor-next',
            counts: {awaitingReview: 4, overdue: 2, expired: 1, dueSoon: 5, changesRequested: 1},
            localDate: '2026-12-26',
        };
        state.staffData = {
            items: [
                {
                    id: 'emp-1',
                    fullName: 'Maya Patel',
                    profilePictureUrl: '',
                    status: 'Assigned',
                    assignedCount: 29,
                    requiredCount: 29,
                    completedCount: 24,
                    awaitingReviewCount: 3,
                    overdueCount: 1,
                    expiredCount: 1,
                    missingHireDate: false,
                },
                {
                    id: 'emp-2',
                    fullName: 'Devon Brooks',
                    profilePictureUrl: '',
                    status: 'Assigned',
                    assignedCount: 2,
                    requiredCount: 29,
                    missingHireDate: true,
                },
            ],
            nextCursor: null,
        };
    });

    it('switches queue buckets, filters by rule scope, paginates, and opens Review and Batch CDS triggers', () => {
        const onReview = vi.fn();
        render(
            <ReviewQueueTable
                scopeKey="scope"
                agencyId="agency-1"
                mode="ddd"
                onReviewEmployee={onReview}
            />,
        );

        expect(screen.getByText('Maya Patel')).toBeInTheDocument();
        expect(screen.getByText('Shifting Expectations')).toBeInTheDocument();
        expect(screen.getByText('CDS_Transcript.pdf')).toBeInTheDocument();

        // Bucket counts rendered
        expect(screen.getByRole('button', {name: /Awaiting review\s*4/i})).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', {name: /Overdue\s*2/i})).toBeInTheDocument();
        expect(screen.getByRole('button', {name: /Expired\s*1/i})).toBeInTheDocument();

        // Switch bucket to Overdue
        fireEvent.click(screen.getByRole('button', {name: /Overdue\s*2/i}));
        expect(state.queueArgs.at(-1)?.bucket).toBe('overdue');

        // Change policy scope filter
        fireEvent.change(screen.getByLabelText(/Rule type:/i), {target: {value: 'agency'}});
        expect(state.queueArgs.at(-1)?.policyScope).toBe('agency');

        // Cursor pagination
        fireEvent.click(screen.getByRole('button', {name: 'Next queue page'}));
        expect(state.queueArgs.at(-1)?.cursor).toBe('cursor-next');

        // One-click Review action
        fireEvent.click(screen.getByRole('button', {name: 'Review'}));
        expect(onReview).toHaveBeenCalledWith({
            id: 'emp-1',
            fullName: 'Maya Patel',
            role: 'DSP',
            profilePictureUrl: '',
        });

        // Batch CDS modal trigger
        fireEvent.click(screen.getByRole('button', {name: /Batch CDS/i}));
        expect(screen.getByRole('dialog', {name: 'Mock Batch CDS Modal'})).toHaveTextContent('Batch CDS for Maya Patel');
    });

    it('renders collapsible TrainingReadinessBanner blockers with SPA Links and invokes Fix hire dates', () => {
        const onFixHireDates = vi.fn();
        state.readinessData = {
            ...state.readinessData!,
            timezone: {value: null, valid: false},
            monitoring: {state: 'paused', enabled: false, canEnable: false},
        };

        function LocationDisplay() {
            const location = useLocation();
            return <output data-testid="router-location">{location.pathname}</output>;
        }

        render(
            <MemoryRouter initialEntries={['/agency/trainings']}>
                <TrainingReadinessBanner
                    scopeKey="scope"
                    agencyId="agency-1"
                    mode="ddd"
                    onFilterMissingHireDate={onFixHireDates}
                />
                <LocationDisplay />
            </MemoryRouter>,
        );

        expect(screen.getByText(/2 staff members missing hire dates/i)).toBeInTheDocument();
        expect(screen.getByText(/3 DDD client services missing CPR answer/i)).toBeInTheDocument();

        const settingsLink = screen.getByRole('link', {name: 'Agency settings'});
        expect(settingsLink).toHaveAttribute('href', '/agency/agency-settings');

        fireEvent.click(screen.getByRole('button', {name: 'Show details'}));
        const empLink = screen.getByRole('link', {name: 'Devon Brooks'});
        const clientLink = screen.getByRole('link', {name: 'Daniel Ortiz'});
        expect(empLink).toHaveAttribute('href', '/agency/dsp-management/emp-missing');
        expect(clientLink).toHaveAttribute('href', '/agency/clients/cli-1');

        // Clicking a React Router <Link> updates router location in-place (SPA navigation)
        fireEvent.click(empLink);
        expect(screen.getByTestId('router-location')).toHaveTextContent('/agency/dsp-management/emp-missing');

        fireEvent.click(screen.getByRole('button', {name: 'Fix hire dates'}));
        expect(onFixHireDates).toHaveBeenCalledTimes(1);
    });

    it('renders Option A segmented hub with enriched Staff overview pills, URL-derived tabs, and clears stale queue counts', () => {
        render(
            <MemoryRouter initialEntries={['/agency/trainings']}>
                <AgencyTrainings />
            </MemoryRouter>,
        );

        // Option A segmented tabs
        expect(screen.getByRole('button', {name: 'Staff overview'})).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', {name: /Review queue/i})).toBeInTheDocument();
        expect(screen.getByRole('button', {name: /Auto-assign rules/i})).toBeInTheDocument();

        // Enriched status pills in Staff overview
        const staffTable = within(screen.getByRole('table'));
        expect(staffTable.getByText('Awaiting review (3)')).toBeInTheDocument();
        expect(staffTable.getByText('Overdue (1)')).toBeInTheDocument();
        expect(staffTable.getByText('Expired (1)')).toBeInTheDocument();
        expect(staffTable.getByText('Missing hire date')).toBeInTheDocument();

        // Switch to Review queue tab -> queue count badge appears
        fireEvent.click(screen.getByRole('button', {name: /Review queue/i}));
        expect(screen.getByRole('region', {name: 'Training review queue'})).toBeInTheDocument();
        expect(screen.getByRole('button', {name: /Review queue\s*4/i})).toBeInTheDocument();

        // Switch to Auto-assign rules tab -> stale queue count is cleared
        fireEvent.click(screen.getByRole('button', {name: /Auto-assign rules/i}));
        expect(screen.getByText('Platform regulatory requirements')).toBeInTheDocument();
        expect(screen.getByText('Agency custom auto-assign rules')).toBeInTheDocument();
        expect(screen.queryByRole('button', {name: /Review queue\s*4/i})).not.toBeInTheDocument();
    });
});
