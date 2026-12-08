import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createShift, deleteShift, listAssignedTimesheetClients, listShifts, updateShift, ShiftType, SubmissionStatus, type AssignedTimesheetClient, type Shift} from '@/lib/api/shifts';
import ManualTimesheetForm, {useTimesheetState} from './ManualTimesheetForm';

vi.mock('@/utils/auth', () => ({useAuth: () => ({user: {id: 'emp', uid: 'emp-uid', agencyId: 'agency', applicantType: 'dsp', fullName: 'Ama Mensah'}})}));
vi.mock('@/hooks/use-toast', () => ({useToast: () => ({toast: vi.fn()})}));
vi.mock('@/hooks/useGooglePlacesAutocomplete', () => ({useGooglePlacesAutocomplete: () => ({
    suggestions: [], showSuggestions: false, setShowSuggestions: vi.fn(), handleInputChange: vi.fn(), selectSuggestion: vi.fn(),
})}));
vi.mock('@/hooks/useReverseGeocode', () => ({useReverseGeocode: () => ({reverseGeocode: vi.fn()})}));
vi.mock('@/pages/applicant/application/api', () => ({
    useCheckSignatureStatusQuery: () => ({data: undefined}),
    useSignDocumentMutation: () => [vi.fn()],
}));
vi.mock('@/pages/applicant/application/components/DigitalSignature', () => ({default: () => null}));
vi.mock('./components/WeekEntries', () => ({default: () => null}));
vi.mock('./components/SignatureDropzone', () => ({default: () => null}));
vi.mock('./components/ConfirmShiftModal', () => ({default: () => null}));
vi.mock('./components/SuccessModal', () => ({default: () => null}));
vi.mock('@/lib/api/shifts', async importOriginal => ({
    ...await importOriginal<object>(),
    listAssignedTimesheetClients: vi.fn(),
    listShifts: vi.fn(),
    createShift: vi.fn(),
    updateShift: vi.fn(),
    deleteShift: vi.fn(),
}));

const ci = {code: 'H2015', name: 'Community Inclusion', evvMode: 'exempt' as const};
const respite = {code: 'T1005', name: 'Respite', evvMode: 'required' as const};
const assigned = (id: string, services: AssignedTimesheetClient['services']): AssignedTimesheetClient =>
    ({id, type: 'ddd', services, locations: []});
const clients = [
    assigned('client-aaaa1111', [ci]),
    assigned('client-bbbb2222', [ci, respite]),
    assigned('client-cccc3333', [respite]),
];

function Harness() {
    const state = useTimesheetState({enabled: true});
    return <ManualTimesheetForm state={state}/>;
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listAssignedTimesheetClients).mockResolvedValue(clients);
    vi.mocked(listShifts).mockResolvedValue({shifts: []} as unknown as Awaited<ReturnType<typeof listShifts>>);
});

const outingSwitch = () => screen.findByRole('switch', {name: 'Group outing'});

it('lists only the clients with the outing service, without a per-client service label', async () => {
    render(<Harness/>);
    const toggle = await outingSwitch();
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    const service = screen.getByLabelText('Outing service');
    expect(within(service).getAllByRole('option').map(option => option.textContent)).toEqual([
        'Choose the service', 'Community Inclusion (H2015) · EVV exempt', 'Respite (T1005)',
    ]);
    fireEvent.change(service, {target: {value: 'H2015'}});

    const list = screen.getByRole('group', {name: 'Clients on the outing'});
    const boxes = within(list).getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(list).toHaveTextContent("1 client doesn't have it");
    expect(list).not.toHaveTextContent(/Has /);
    expect(list).not.toHaveTextContent('Community Inclusion');
});

it('drops picked clients that lack a newly chosen service', async () => {
    render(<Harness/>);
    fireEvent.click(await outingSwitch());
    const service = screen.getByLabelText('Outing service');
    fireEvent.change(service, {target: {value: 'H2015'}});
    for (const box of within(screen.getByRole('group', {name: 'Clients on the outing'})).getAllByRole('checkbox')) fireEvent.click(box);
    expect(screen.getByRole('group', {name: 'Clients on the outing'})).toHaveTextContent('2 selected');

    fireEvent.change(service, {target: {value: 'T1005'}});
    await waitFor(() => expect(screen.getByRole('group', {name: 'Clients on the outing'})).toHaveTextContent('1 selected'));
    const checked = within(screen.getByRole('group', {name: 'Clients on the outing'})).getAllByRole('checkbox').filter(box => (box as HTMLInputElement).checked);
    expect(checked).toHaveLength(1);
});

it('reopens a multi-client draft with the switch on', async () => {
    const draft = (clientId: string) => ({
        id: `shift-${clientId}`, clientId, serviceCode: 'H2015', type: ShiftType.MANUAL, submissionStatus: SubmissionStatus.DRAFT,
        groupTimesheetId: 'group-1', location: '1 Main St', date: '2026-12-08', startTime: '09:00 AM', endTime: '01:00 PM',
    }) as unknown as Shift;
    vi.mocked(listShifts).mockResolvedValue({shifts: [draft('client-aaaa1111'), draft('client-bbbb2222')]} as unknown as Awaited<ReturnType<typeof listShifts>>);
    render(<Harness/>);
    await waitFor(async () => expect(await outingSwitch()).toHaveAttribute('aria-checked', 'true'));
    expect(await screen.findByRole('group', {name: 'Clients on the outing'})).toHaveTextContent('2 selected');
    expect(screen.getByLabelText('Outing service')).toHaveValue('H2015');
});

describe('saving a group outing next to another draft', () => {
    const draft = (clientId: string, date: string, groupTimesheetId: string | null) => ({
        id: `shift-${clientId}-${date}`, clientId, serviceCode: 'H2015', type: ShiftType.MANUAL, submissionStatus: SubmissionStatus.DRAFT,
        groupTimesheetId, location: '1 Main St', date, startTime: '09:00 AM', endTime: '01:00 PM',
    }) as unknown as Shift;
    const shifts = (list: Shift[]) => ({shifts: list}) as unknown as Awaited<ReturnType<typeof listShifts>>;
    const outingA = draft('client-aaaa1111', '2026-12-08', 'group-1');
    const outingB = draft('client-bbbb2222', '2026-12-08', 'group-1');
    // The outing's old date, moved to the 8th on the form.
    const movedA = draft('client-aaaa1111', '2026-12-07', 'group-1');
    // C's own timesheet, on the same date as the outing.
    const separateC = draft('client-cccc3333', '2026-12-08', null);

    const save = async () => {
        render(<Harness/>);
        expect(await screen.findByRole('group', {name: 'Clients on the outing'})).toHaveTextContent('2 selected');
        // The save re-reads the drafts and also sees the outing's old date.
        vi.mocked(listShifts).mockResolvedValue(shifts([outingA, outingB, movedA, separateC]));
        fireEvent.click(screen.getByRole('button', {name: 'Save progress'}));
    };

    beforeEach(() => {
        vi.mocked(listShifts).mockResolvedValue(shifts([outingA, outingB, separateC]));
        vi.mocked(updateShift).mockResolvedValue({} as Awaited<ReturnType<typeof updateShift>>);
        vi.mocked(deleteShift).mockResolvedValue({} as Awaited<ReturnType<typeof deleteShift>>);
    });

    it("leaves C's draft out of the outing and untouched", async () => {
        await save();
        await waitFor(() => expect(deleteShift).toHaveBeenCalledWith(movedA.id));
        expect(vi.mocked(updateShift).mock.calls.map(([id]) => id).sort()).toEqual([outingA.id, outingB.id]);
        expect(deleteShift).toHaveBeenCalledTimes(1);
        expect(createShift).not.toHaveBeenCalled();
        expect(screen.getByText(/You have more saved timesheets/)).toBeInTheDocument();
    });

    it('turning the outing off updates the reopened rows instead of creating new ones', async () => {
        render(<Harness/>);
        expect(await screen.findByRole('group', {name: 'Clients on the outing'})).toHaveTextContent('2 selected');
        fireEvent.click(await outingSwitch());
        fireEvent.click(screen.getByRole('button', {name: 'Save progress'}));
        await waitFor(() => expect(deleteShift).toHaveBeenCalledWith(outingB.id));
        expect(vi.mocked(updateShift).mock.calls.map(([id, body]) => [id, body.groupTimesheetId])).toEqual([[outingA.id, null]]);
        expect(createShift).not.toHaveBeenCalled();
        expect(deleteShift).toHaveBeenCalledTimes(1);
    });

    it('reopens an outing left with one client as a single timesheet', async () => {
        vi.mocked(listShifts).mockResolvedValue(shifts([outingA, separateC]));
        render(<Harness/>);
        await waitFor(() => expect(listShifts).toHaveBeenCalled());
        await waitFor(async () => expect(await outingSwitch()).toHaveAttribute('aria-checked', 'false'));
    });

    it('keeps the old date when a write fails', async () => {
        vi.mocked(updateShift).mockRejectedValueOnce(new Error('offline'));
        await save();
        await waitFor(() => expect(updateShift).toHaveBeenCalledTimes(2));
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(deleteShift).not.toHaveBeenCalled();
    });
});
