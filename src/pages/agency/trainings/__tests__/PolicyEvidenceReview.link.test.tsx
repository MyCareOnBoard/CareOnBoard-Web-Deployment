import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import PolicyEvidenceReview from '../PolicyEvidenceReview';
import type {TrainingData} from '../trainingApi';

const mocks = vi.hoisted(() => ({
    policyMutation: vi.fn(),
    fetchOptions: vi.fn(),
    axiosGet: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock('sonner', () => ({toast: {success: mocks.toastSuccess, error: mocks.toastError}}));
vi.mock('@/lib/axios', () => ({default: {get: mocks.axiosGet}}));
vi.mock('../TrainingPolicyFields', () => ({
    todayDateKey: () => '2026-12-26',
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
        usePolicyEvidenceMutation: () => [mocks.policyMutation, {isLoading: false}],
        useLazyGetEvidenceOptionsQuery: () => [mocks.fetchOptions, {isFetching: false}],
    };
});

const baseTraining: TrainingData = {
    id: 'training-cpr',
    name: 'CPR Certification',
    timeFrame: '30 days',
    assignedDsp: 'emp-1',
    trainingType: 'policy',
    completedAt: null,
    status: 'Not Completed',
    approved: false,
    source: 'policy',
    policyScope: 'platform',
    policyContextState: 'current',
    policyProgram: 'ddd',
    requirementId: 'cpr-certification',
    renewalMonths: 24,
    reviewRevision: 3,
    requiresCertificate: true,
};

describe('PolicyEvidenceReview link-evidence integration', () => {
    beforeEach(() => {
        mocks.policyMutation.mockReset();
        mocks.fetchOptions.mockReset();
        mocks.axiosGet.mockReset();
        mocks.toastSuccess.mockReset();
        mocks.toastError.mockReset();
    });

    it('loads evidence options lazily, supports pagination, and shows CPR documentLinks ownership note', async () => {
        mocks.fetchOptions
            .mockReturnValueOnce({
                unwrap: async () => ({
                    items: [{id: 'cert-1', trainingId: 'training-other', fileName: 'other-cert.pdf', completedOnDate: '2026-10-01'}],
                    nextCursor: 'cursor-2',
                }),
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    items: [{id: 'cert-2', trainingId: 'training-other-2', fileName: 'second-cert.pdf'}],
                    nextCursor: null,
                }),
            })
            .mockReturnValueOnce({
                unwrap: async () => ({
                    items: [{id: 'doc-cpr', fileName: 'AHA_CPR_Card.pdf'}],
                    nextCursor: null,
                }),
            });

        render(<PolicyEvidenceReview training={baseTraining} onChanged={vi.fn()} />);

        expect(mocks.fetchOptions).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        expect(await screen.findByText('other-cert.pdf')).toBeInTheDocument();
        expect(mocks.fetchOptions).toHaveBeenCalledWith({
            trainingId: 'training-cpr',
            kind: 'training_certificate',
            limit: 25,
            cursor: undefined,
        });

        fireEvent.click(screen.getByRole('button', {name: 'Load more files'}));
        expect(await screen.findByText('second-cert.pdf')).toBeInTheDocument();
        expect(mocks.fetchOptions).toHaveBeenLastCalledWith({
            trainingId: 'training-cpr',
            kind: 'training_certificate',
            limit: 25,
            cursor: 'cursor-2',
        });

        fireEvent.click(screen.getByRole('button', {name: 'Staff documents'}));
        expect(await screen.findByText('AHA_CPR_Card.pdf')).toBeInTheDocument();
        expect(
            screen.getByText(/CPR expiry monitoring will track this linked document through Trainings/i),
        ).toBeInTheDocument();
    });

    it('links and approves an employee-uploaded document directly with idempotent requestId and revision chaining', async () => {
        const onChanged = vi.fn();
        mocks.fetchOptions
            .mockReturnValueOnce({unwrap: async () => ({items: [], nextCursor: null})})
            .mockReturnValueOnce({
                unwrap: async () => ({
                    items: [{id: 'doc-cpr', fileName: 'AHA_CPR_Card.pdf'}],
                    nextCursor: null,
                }),
            });

        mocks.policyMutation
            .mockReturnValueOnce({unwrap: async () => ({certificateId: 'a'.repeat(64)})})
            .mockReturnValueOnce({unwrap: async () => ({reviewRevision: 4})});

        render(<PolicyEvidenceReview training={baseTraining} onChanged={onChanged} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Staff documents'}));
        fireEvent.click(await screen.findByRole('radio', {name: /AHA_CPR_Card\.pdf/i}));

        fireEvent.change(screen.getByLabelText('Completion date'), {target: {value: '2026-11-10'}});
        fireEvent.change(screen.getByLabelText(/Printed expiry date/i), {target: {value: '2028-11-10'}});

        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));

        await waitFor(() => expect(mocks.policyMutation).toHaveBeenCalledTimes(2));
        expect(mocks.policyMutation.mock.calls[0][0]).toMatchObject({
            trainingId: 'training-cpr',
            employeeId: 'emp-1',
            action: 'link-evidence',
            data: {
                sourceEvidence: {kind: 'employee_document', documentId: 'doc-cpr'},
                completedOnDate: '2026-11-10',
                printedExpiryDate: '2028-11-10',
                expectedReviewRevision: 3,
            },
        });
        expect(typeof mocks.policyMutation.mock.calls[0][0].data.requestId).toBe('string');
        expect(mocks.policyMutation.mock.calls[1][0]).toEqual({
            trainingId: 'training-cpr',
            employeeId: 'emp-1',
            action: 'review',
            data: {
                certificateId: 'a'.repeat(64),
                decision: 'accept',
                expectedReviewRevision: 4,
            },
        });
        expect(onChanged).toHaveBeenCalled();
    });

    it('surfaces clear messaging when linking succeeds but self-uploaded approval is blocked with 403', async () => {
        const onChanged = vi.fn();
        mocks.fetchOptions.mockReturnValueOnce({
            unwrap: async () => ({
                items: [{id: 'cert-1', trainingId: 'training-other', fileName: 'self-upload.pdf', completedOnDate: '2026-10-01'}],
                nextCursor: null,
            }),
        });
        mocks.policyMutation
            .mockReturnValueOnce({unwrap: async () => ({certificateId: 'b'.repeat(64)})})
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {status: 403, data: {error: 'Another authorized reviewer must review this submission.'}};
                },
            });

        render(<PolicyEvidenceReview training={baseTraining} onChanged={onChanged} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(await screen.findByRole('radio', {name: /self-upload\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));

        expect(
            await screen.findByText(/because you uploaded this source file, another authorized reviewer must approve it/i),
        ).toBeInTheDocument();
        expect(onChanged).toHaveBeenCalled();
    });

    it('reloads training and shows conflict recovery on 409 during link-evidence', async () => {
        const onChanged = vi.fn();
        mocks.fetchOptions.mockReturnValueOnce({
            unwrap: async () => ({
                items: [{id: 'cert-1', trainingId: 'training-other', fileName: 'cert.pdf', completedOnDate: '2026-10-01'}],
                nextCursor: null,
            }),
        });
        mocks.policyMutation.mockReturnValueOnce({
            unwrap: async () => {
                throw {status: 409, data: {error: 'This certificate changed. Reload it before linking.'}};
            },
        });

        render(<PolicyEvidenceReview training={baseTraining} onChanged={onChanged} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(await screen.findByRole('radio', {name: /cert\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Link for review'}));

        expect(await screen.findByRole('alert')).toHaveTextContent('This certificate changed. Reload it before linking.');
        expect(screen.getByRole('button', {name: 'Reload training'})).toBeInTheDocument();
        expect(onChanged).toHaveBeenCalledTimes(1);
    });

    it('replaces completion and expiry dates when switching options', async () => {
        mocks.fetchOptions.mockReturnValueOnce({
            unwrap: async () => ({
                items: [
                    {
                        id: 'cert-a',
                        trainingId: 'training-a',
                        fileName: 'First_Cert.pdf',
                        completedOnDate: '2026-09-01',
                        printedExpiryDate: '2028-09-01',
                    },
                    {
                        id: 'cert-b',
                        trainingId: 'training-b',
                        fileName: 'Second_Cert.pdf',
                        completedOnDate: '2026-10-15',
                        printedExpiryDate: '2028-10-15',
                    },
                    {
                        id: 'cert-c',
                        trainingId: 'training-c',
                        fileName: 'Undated_Cert.pdf',
                        completedOnDate: null,
                        printedExpiryDate: null,
                    },
                ],
                nextCursor: null,
            }),
        });

        render(<PolicyEvidenceReview training={baseTraining} onChanged={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(await screen.findByRole('radio', {name: /First_Cert\.pdf/i}));
        expect(screen.getByLabelText('Completion date')).toHaveValue('2026-09-01');
        expect(screen.getByLabelText(/Printed expiry date/i)).toHaveValue('2028-09-01');

        fireEvent.click(screen.getByRole('radio', {name: /Second_Cert\.pdf/i}));
        expect(screen.getByLabelText('Completion date')).toHaveValue('2026-10-15');
        expect(screen.getByLabelText(/Printed expiry date/i)).toHaveValue('2028-10-15');

        fireEvent.click(screen.getByRole('radio', {name: /Undated_Cert\.pdf/i}));
        expect(screen.getByLabelText('Completion date')).toHaveValue('');
        expect(screen.getByLabelText(/Printed expiry date/i)).toHaveValue('');
    });

    it('retries Link & approve by calling review directly without re-calling link-evidence or hitting a 409 loop', async () => {
        const onChanged = vi.fn();
        mocks.fetchOptions.mockReturnValueOnce({
            unwrap: async () => ({
                items: [
                    {
                        id: 'cert-1',
                        trainingId: 'training-other',
                        fileName: 'retry-cert.pdf',
                        completedOnDate: '2026-10-01',
                    },
                ],
                nextCursor: null,
            }),
        });

        mocks.policyMutation
            .mockReturnValueOnce({unwrap: async () => ({certificateId: 'f'.repeat(64), reviewRevision: 5})})
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {status: 500, data: {error: 'Temporary approval error'}};
                },
            })
            .mockReturnValueOnce({unwrap: async () => ({reviewRevision: 6})});

        render(<PolicyEvidenceReview training={baseTraining} onChanged={onChanged} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(await screen.findByRole('radio', {name: /retry-cert\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));

        expect(await screen.findByRole('alert')).toHaveTextContent('Temporary approval error');
        expect(mocks.policyMutation).toHaveBeenCalledTimes(2);
        expect(mocks.policyMutation.mock.calls[0][0].action).toBe('link-evidence');
        expect(mocks.policyMutation.mock.calls[1][0]).toEqual({
            trainingId: 'training-cpr',
            employeeId: 'emp-1',
            action: 'review',
            data: {
                certificateId: 'f'.repeat(64),
                decision: 'accept',
                expectedReviewRevision: 5,
            },
        });

        // Retry Link & approve: must skip link-evidence and call review directly with stored revision 5
        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));
        await waitFor(() => expect(mocks.policyMutation).toHaveBeenCalledTimes(3));
        expect(mocks.policyMutation.mock.calls[2][0]).toEqual({
            trainingId: 'training-cpr',
            employeeId: 'emp-1',
            action: 'review',
            data: {
                certificateId: 'f'.repeat(64),
                decision: 'accept',
                expectedReviewRevision: 5,
            },
        });
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Existing evidence linked and approved.');
    });

    it('clears stale linkedResult on step-2 409 so reloading and retrying Link & approve sends the refreshed reviewRevision', async () => {
        const onChanged = vi.fn();
        mocks.fetchOptions.mockReturnValueOnce({
            unwrap: async () => ({
                items: [
                    {
                        id: 'cert-1',
                        trainingId: 'training-other',
                        fileName: 'conflict-cert.pdf',
                        completedOnDate: '2026-10-01',
                    },
                ],
                nextCursor: null,
            }),
        });

        mocks.policyMutation
            // First attempt: step-1 link-evidence succeeds at rev 4, step-2 review fails with 409
            .mockReturnValueOnce({unwrap: async () => ({certificateId: 'e'.repeat(64), reviewRevision: 4})})
            .mockReturnValueOnce({
                unwrap: async () => {
                    throw {status: 409, data: {error: 'Review revision conflict'}};
                },
            })
            // Second attempt after reload (training.reviewRevision === 5): idempotent link-evidence replay returns rev 5, then review succeeds at rev 5
            .mockReturnValueOnce({unwrap: async () => ({certificateId: 'e'.repeat(64), reviewRevision: 5})})
            .mockReturnValueOnce({unwrap: async () => ({reviewRevision: 6})});

        const {rerender} = render(<PolicyEvidenceReview training={baseTraining} onChanged={onChanged} />);

        fireEvent.click(screen.getByRole('button', {name: /Link existing evidence/i}));
        fireEvent.click(await screen.findByRole('radio', {name: /conflict-cert\.pdf/i}));
        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));

        expect(await screen.findByRole('alert')).toHaveTextContent(
            /training changed before approval completed/i,
        );
        expect(screen.getByRole('button', {name: 'Reload training'})).toBeInTheDocument();
        expect(onChanged).toHaveBeenCalledTimes(1);

        const firstRequestId = mocks.policyMutation.mock.calls[0][0].data.requestId;

        // Simulate reload delivering fresh reviewRevision: 5
        rerender(
            <PolicyEvidenceReview
                training={{...baseTraining, reviewRevision: 5}}
                onChanged={onChanged}
            />,
        );

        fireEvent.click(screen.getByRole('button', {name: 'Link & approve'}));
        await waitFor(() => expect(mocks.policyMutation).toHaveBeenCalledTimes(4));

        // Step 1 re-runs idempotently with same requestId and refreshed expectedReviewRevision 5
        expect(mocks.policyMutation.mock.calls[2][0]).toMatchObject({
            trainingId: 'training-cpr',
            action: 'link-evidence',
            data: {
                requestId: firstRequestId,
                expectedReviewRevision: 5,
            },
        });
        // Step 2 uses refreshed expectedReviewRevision 5 (never stale 4)
        expect(mocks.policyMutation.mock.calls[3][0]).toEqual({
            trainingId: 'training-cpr',
            employeeId: 'emp-1',
            action: 'review',
            data: {
                certificateId: 'e'.repeat(64),
                decision: 'accept',
                expectedReviewRevision: 5,
            },
        });
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Existing evidence linked and approved.');
    });
});
