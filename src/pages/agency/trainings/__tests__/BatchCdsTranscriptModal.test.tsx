import {useState} from 'react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import BatchCdsTranscriptModal from '../BatchCdsTranscriptModal';
import type {TrainingData} from '../trainingApi';

const mocks = vi.hoisted(() => ({
    batchCredit: vi.fn(),
    fetchOptions: vi.fn(),
    loadTrainings: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock('sonner', () => ({toast: {success: mocks.toastSuccess, error: mocks.toastError}}));
vi.mock('../TrainingPolicyFields', () => ({
    todayDateKey: () => '2026-12-26',
    trainingPolicyLabel: (t: TrainingData) => t.deadlineState || 'Not assessed',
    TrainingDateField: ({label, value, onChange, disabled}: {
        label: string;
        value: string;
        onChange: (date: string) => void;
        disabled?: boolean;
    }) => (
        <label>
            {label}
            <input
                aria-label={label}
                type="text"
                value={value}
                disabled={disabled}
                onChange={e => onChange(e.target.value)}
            />
        </label>
    ),
}));
vi.mock('../trainingApi', async () => {
    const actual = await vi.importActual<typeof import('../trainingApi')>('../trainingApi');
    return {
        ...actual,
        useBatchCreditCdsTranscriptMutation: () => [mocks.batchCredit, {isLoading: false}],
        useLazyGetEvidenceOptionsQuery: () => [mocks.fetchOptions, {isFetching: false}],
        useLazyGetEmployeeTrainingsQuery: () => [mocks.loadTrainings, {isFetching: false}],
    };
});

const mixedCourses: TrainingData[] = [
    {
        id: 'cds-1',
        name: 'Shifting Expectations',
        assignedDsp: 'emp-1',
        timeFrame: '',
        trainingType: 'policy',
        completedAt: null,
        status: 'Awaiting Review',
        approved: false,
        source: 'policy',
        policyScope: 'platform',
        policyContextState: 'current',
        courseSource: 'CDS',
        deadlineState: 'upcoming',
        reviewRevision: 1,
    },
    {
        id: 'cds-2',
        name: 'Overview of Developmental Disabilities',
        assignedDsp: 'emp-1',
        timeFrame: '',
        trainingType: 'policy',
        completedAt: null,
        status: 'Not Completed',
        approved: false,
        source: 'policy',
        policyScope: 'platform',
        policyContextState: 'current',
        courseSource: 'CDS',
        deadlineState: 'overdue',
        reviewRevision: 2,
    },
    {
        id: 'cds-done',
        name: 'Already Satisfied CDS',
        assignedDsp: 'emp-1',
        timeFrame: '',
        trainingType: 'policy',
        completedAt: '2026-01-01',
        status: 'Completed',
        approved: true,
        source: 'policy',
        policyScope: 'platform',
        policyContextState: 'current',
        courseSource: 'CDS',
        deadlineState: 'satisfied',
        reviewRevision: 3,
    },
    {
        id: 'cpr-pdt',
        name: 'CPR Certification',
        assignedDsp: 'emp-1',
        timeFrame: '',
        trainingType: 'policy',
        completedAt: null,
        status: 'Not Completed',
        approved: false,
        source: 'policy',
        policyScope: 'platform',
        policyContextState: 'current',
        courseSource: 'PDT',
        deadlineState: 'overdue',
        reviewRevision: 0,
    },
    {
        id: 'agency-custom',
        name: 'Agency Fleet Safety',
        assignedDsp: 'emp-1',
        timeFrame: '',
        trainingType: 'policy',
        completedAt: null,
        status: 'Not Completed',
        approved: false,
        source: 'policy',
        policyScope: 'agency',
        policyContextState: 'current',
        courseSource: 'CDS',
        deadlineState: 'upcoming',
        reviewRevision: 0,
    },
    {
        id: 'manual-1',
        name: 'Manual Orientation',
        assignedDsp: 'emp-1',
        timeFrame: '30 days',
        trainingType: 'manual',
        completedAt: null,
        status: 'Not Completed',
        approved: false,
        source: 'manual',
    },
];

describe('BatchCdsTranscriptModal', () => {
    beforeEach(() => {
        mocks.batchCredit.mockReset();
        mocks.fetchOptions.mockReset();
        mocks.loadTrainings.mockReset();
        mocks.toastSuccess.mockReset();
        mocks.toastError.mockReset();
        mocks.fetchOptions.mockReturnValue({
            unwrap: async () => ({
                items: [
                    {
                        id: 'c'.repeat(64),
                        trainingId: 'cds-1',
                        certificateId: 'c'.repeat(64),
                        fileName: 'CDS_Transcript_Maya.pdf',
                        completedOnDate: '2026-12-20',
                    },
                ],
                nextCursor: null,
            }),
        });
    });

    it('filters strictly to pending platform CDS courses and submits per-course completion dates', async () => {
        const onCompleted = vi.fn();
        const onOpenChange = vi.fn();
        mocks.batchCredit.mockReturnValueOnce({
            unwrap: async () => ({
                batchCreditId: 'd'.repeat(64),
                results: [
                    {trainingId: 'cds-1', certificateId: 'e'.repeat(64), reviewId: 'f'.repeat(64), reviewRevision: 2, decision: 'accept', status: 'Completed'},
                    {trainingId: 'cds-2', certificateId: 'e'.repeat(64), reviewId: 'f'.repeat(64), reviewRevision: 3, decision: 'accept', status: 'Completed'},
                ],
                alreadyProcessed: false,
            }),
        });

        render(
            <BatchCdsTranscriptModal
                open
                onOpenChange={onOpenChange}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel', role: 'DSP'}}
                courses={mixedCourses}
                onCompleted={onCompleted}
            />,
        );

        expect(await screen.findByText('Shifting Expectations')).toBeInTheDocument();
        expect(screen.getByText('Overview of Developmental Disabilities')).toBeInTheDocument();
        expect(screen.queryByText('Already Satisfied CDS')).not.toBeInTheDocument();
        expect(screen.queryByText('CPR Certification')).not.toBeInTheDocument();
        expect(screen.queryByText('Agency Fleet Safety')).not.toBeInTheDocument();
        expect(screen.queryByText('Manual Orientation')).not.toBeInTheDocument();

        fireEvent.click(await screen.findByRole('radio', {name: /CDS_Transcript_Maya\.pdf/i}));

        fireEvent.click(screen.getByLabelText('Use different completion dates per course'));
        fireEvent.change(screen.getByLabelText('Completion date for Shifting Expectations'), {target: {value: '2026-12-18'}});
        fireEvent.change(screen.getByLabelText('Completion date for Overview of Developmental Disabilities'), {target: {value: '2026-12-19'}});

        fireEvent.click(screen.getByRole('button', {name: /Approve 2 selected courses/i}));

        await waitFor(() => expect(mocks.batchCredit).toHaveBeenCalledTimes(1));
        const payload = mocks.batchCredit.mock.calls[0][0];
        expect(payload).toMatchObject({
            agencyId: 'agency-1',
            employeeId: 'emp-1',
            sourceEvidence: {
                kind: 'training_certificate',
                trainingId: 'cds-1',
                certificateId: 'c'.repeat(64),
            },
            decision: 'accept',
            items: [
                {trainingId: 'cds-1', completedOnDate: '2026-12-18', expectedReviewRevision: 1},
                {trainingId: 'cds-2', completedOnDate: '2026-12-19', expectedReviewRevision: 2},
            ],
        });
        expect(payload.requestId.length).toBeGreaterThanOrEqual(16);
        expect(onCompleted).toHaveBeenCalled();
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('keeps stale banner and changed pills visible on 409 STALE_REVISIONS until user clicks Reload courses', async () => {
        const onCompleted = vi.fn();
        mocks.batchCredit.mockReturnValueOnce({
            unwrap: async () => {
                throw {
                    status: 409,
                    data: {
                        code: 'STALE_REVISIONS',
                        staleTrainingIds: ['cds-2'],
                        error: 'One or more trainings changed. Reload before crediting.',
                    },
                };
            },
        });

        function StatefulExternalHarness() {
            const [courses, setCourses] = useState<TrainingData[]>(mixedCourses);
            return (
                <BatchCdsTranscriptModal
                    open
                    onOpenChange={vi.fn()}
                    agencyId="agency-1"
                    employee={{id: 'emp-1', fullName: 'Maya Patel'}}
                    courses={courses}
                    onCompleted={() => {
                        onCompleted();
                        setCourses(prev => prev.map(c => (c.id === 'cds-2' ? {...c, reviewRevision: 3} : c)));
                    }}
                />
            );
        }

        render(<StatefulExternalHarness />);

        fireEvent.click(await screen.findByRole('radio', {name: /CDS_Transcript_Maya\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: /Approve 2 selected courses/i}));

        expect(await screen.findByText('Changed — reload')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(/changed while you were reviewing/i);
        expect(screen.getByRole('button', {name: 'Reload courses'})).toBeInTheDocument();
        // Must NOT auto-reload on 409; user sees the stale pills and clicks Reload explicitly
        expect(onCompleted).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', {name: 'Reload courses'}));
        expect(onCompleted).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByText('Changed — reload')).not.toBeInTheDocument());
        expect(screen.queryByRole('button', {name: 'Reload courses'})).not.toBeInTheDocument();
    });

    it('keeps 409 STALE_REVISIONS banner visible in self-loaded mode until user clicks Reload courses', async () => {
        mocks.loadTrainings
            .mockReturnValueOnce({
                unwrap: async () => ({items: [mixedCourses[0], mixedCourses[1]], nextCursor: null, summary: null, localDate: null}),
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    items: [mixedCourses[0], {...mixedCourses[1], reviewRevision: 4}],
                    nextCursor: null,
                    summary: null,
                    localDate: null,
                }),
            });
        mocks.batchCredit
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {
                        status: 409,
                        data: {code: 'STALE_REVISIONS', staleTrainingIds: ['cds-2']},
                    };
                },
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    batchCreditId: '9'.repeat(64),
                    results: [
                        {trainingId: 'cds-1', certificateId: 'a'.repeat(64), reviewId: 'b'.repeat(64), reviewRevision: 2, decision: 'accept', status: 'Completed'},
                        {trainingId: 'cds-2', certificateId: 'a'.repeat(64), reviewId: 'b'.repeat(64), reviewRevision: 5, decision: 'accept', status: 'Completed'},
                    ],
                    alreadyProcessed: false,
                }),
            });

        render(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel'}}
            />,
        );

        expect(await screen.findByText('Shifting Expectations')).toBeInTheDocument();
        expect(mocks.loadTrainings).toHaveBeenCalledTimes(1);

        fireEvent.click(await screen.findByRole('radio', {name: /CDS_Transcript_Maya\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: /Approve 2 selected courses/i}));

        expect(await screen.findByText('Changed — reload')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(/changed while you were reviewing/i);
        // Must NOT auto-call loadTrainings on 409
        expect(mocks.loadTrainings).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', {name: 'Reload courses'}));
        await waitFor(() => expect(mocks.loadTrainings).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByText('Changed — reload')).not.toBeInTheDocument());

        // Resubmitting uses the reloaded reviewRevision (4)
        fireEvent.click(screen.getByRole('button', {name: /Approve 2 selected courses/i}));
        await waitFor(() => expect(mocks.batchCredit).toHaveBeenCalledTimes(2));
        expect(mocks.batchCredit.mock.calls[1][0].items).toEqual(
            expect.arrayContaining([
                expect.objectContaining({trainingId: 'cds-2', expectedReviewRevision: 4}),
            ]),
        );
    });

    it('allows switching to link_only when self-uploaded approval is rejected with 403', async () => {
        mocks.batchCredit
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {
                        status: 403,
                        data: {error: 'Another authorized reviewer must approve evidence you uploaded.'},
                    };
                },
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    batchCreditId: '1'.repeat(64),
                    results: [{trainingId: 'cds-1', certificateId: '2'.repeat(64), reviewId: null, reviewRevision: 2, decision: 'link_only', status: 'Awaiting Review'}],
                    alreadyProcessed: false,
                }),
            });

        render(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel'}}
                courses={[mixedCourses[0]]}
            />,
        );

        fireEvent.click(await screen.findByRole('radio', {name: /CDS_Transcript_Maya\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: /Approve 1 selected course/i}));

        const switchButton = await screen.findByRole('button', {name: 'Switch to link for review only'});
        fireEvent.click(switchButton);

        fireEvent.click(screen.getByRole('button', {name: /Link 1 selected course/i}));
        await waitFor(() => expect(mocks.batchCredit).toHaveBeenCalledTimes(2));
        expect(mocks.batchCredit.mock.calls[1][0].decision).toBe('link_only');
    });

    it('lazy-loads multi-page courses and clears stale courses/errors on employee switch and close', async () => {
        const emp1Page1: TrainingData = {...mixedCourses[0], id: 'emp1-cds-1', name: 'Emp1 Course Page 1'};
        const emp1Page2: TrainingData = {...mixedCourses[1], id: 'emp1-cds-2', name: 'Emp1 Course Page 2'};
        const emp2Course: TrainingData = {
            ...mixedCourses[0],
            id: 'emp2-cds-1',
            assignedDsp: 'emp-2',
            name: 'Emp2 Fresh CDS Course',
        };

        let resolveEmp2!: (value: {items: TrainingData[]; nextCursor: null; summary: null; localDate: null}) => void;
        mocks.loadTrainings
            .mockReturnValueOnce({
                unwrap: async () => ({items: [emp1Page1], nextCursor: 'page-2', summary: null, localDate: null}),
            })
            .mockReturnValueOnce({
                unwrap: async () => ({items: [emp1Page2], nextCursor: null, summary: null, localDate: null}),
            })
            .mockReturnValueOnce({
                unwrap: () => new Promise(resolve => {
                    resolveEmp2 = resolve;
                }),
            });

        const {rerender} = render(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel'}}
            />,
        );

        expect(await screen.findByText('Emp1 Course Page 1')).toBeInTheDocument();
        expect(screen.getByText('Emp1 Course Page 2')).toBeInTheDocument();
        expect(mocks.loadTrainings).toHaveBeenCalledTimes(2);
        expect(mocks.loadTrainings).toHaveBeenLastCalledWith(expect.objectContaining({
            employeeId: 'emp-1',
            cursor: 'page-2',
        }));

        // Switch employee while open: emp-1 courses must clear immediately while emp-2 loads
        rerender(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-2', fullName: 'Devon Brooks'}}
            />,
        );

        expect(screen.queryByText('Emp1 Course Page 1')).not.toBeInTheDocument();
        expect(screen.queryByText('Emp1 Course Page 2')).not.toBeInTheDocument();
        expect(screen.getByText(/Loading pending CDS courses/i)).toBeInTheDocument();

        resolveEmp2({items: [emp2Course], nextCursor: null, summary: null, localDate: null});
        expect(await screen.findByText('Emp2 Fresh CDS Course')).toBeInTheDocument();
        expect(screen.queryByText('Emp1 Course Page 1')).not.toBeInTheDocument();
    });

    it('replaces shared completion date when switching transcript options and clears stale banner on fresh courses', async () => {
        mocks.fetchOptions.mockReturnValue({
            unwrap: async () => ({
                items: [
                    {
                        id: 'a'.repeat(64),
                        trainingId: 'cds-1',
                        certificateId: 'a'.repeat(64),
                        fileName: 'Transcript_First.pdf',
                        completedOnDate: '2026-10-05',
                    },
                    {
                        id: 'b'.repeat(64),
                        trainingId: 'cds-2',
                        certificateId: 'b'.repeat(64),
                        fileName: 'Transcript_Second.pdf',
                        completedOnDate: '2026-11-12',
                    },
                    {
                        id: 'c'.repeat(64),
                        trainingId: 'cds-2',
                        certificateId: 'c'.repeat(64),
                        fileName: 'Transcript_Undated.pdf',
                        completedOnDate: null,
                    },
                ],
                nextCursor: null,
            }),
        });
        mocks.batchCredit.mockReturnValueOnce({
            unwrap: async () => {
                throw {
                    status: 409,
                    data: {code: 'STALE_REVISIONS', staleTrainingIds: ['cds-2']},
                };
            },
        });

        const {rerender} = render(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel'}}
                courses={mixedCourses}
            />,
        );

        fireEvent.click(await screen.findByRole('radio', {name: /Transcript_First\.pdf/i}));
        expect(screen.getByLabelText('Shared completion date')).toHaveValue('2026-10-05');

        fireEvent.click(screen.getByRole('radio', {name: /Transcript_Second\.pdf/i}));
        expect(screen.getByLabelText('Shared completion date')).toHaveValue('2026-11-12');

        fireEvent.click(screen.getByRole('radio', {name: /Transcript_Undated\.pdf/i}));
        expect(screen.getByLabelText('Shared completion date')).toHaveValue('');

        // Re-select dated transcript and trigger stale 409, then supply refreshed courses
        fireEvent.click(screen.getByRole('radio', {name: /Transcript_Second\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: /Approve 2 selected courses/i}));
        expect(await screen.findByText('Changed — reload')).toBeInTheDocument();

        const refreshedCourses = mixedCourses.map(c => (c.id === 'cds-2' ? {...c, reviewRevision: 3} : c));
        rerender(
            <BatchCdsTranscriptModal
                open
                onOpenChange={vi.fn()}
                agencyId="agency-1"
                employee={{id: 'emp-1', fullName: 'Maya Patel'}}
                courses={refreshedCourses}
            />,
        );

        await waitFor(() => expect(screen.queryByText('Changed — reload')).not.toBeInTheDocument());
        expect(screen.queryByRole('button', {name: 'Reload courses'})).not.toBeInTheDocument();
    });
});
