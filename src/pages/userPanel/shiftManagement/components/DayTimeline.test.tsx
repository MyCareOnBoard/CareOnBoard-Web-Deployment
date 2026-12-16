import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {ShiftStatus, type Shift} from '@/lib/api/shifts';
import type {CiSession} from '@/lib/api/ci-tracker';
import {useCarePanel} from '@/components/ci/carePanel';
import DayTimeline from './DayTimeline';

const listSessions = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/ci-tracker', async () => ({
    ...(await vi.importActual<typeof import('@/lib/api/ci-tracker')>('@/lib/api/ci-tracker')),
    ciApi: {listSessions},
}));
vi.mock('@/lib/shift-time', async (orig) => ({
    ...(await orig<typeof import('@/lib/shift-time')>()),
    viewerTimeZone: () => 'America/New_York',
}));

const outingShift = {
    id: 'shift-lead-1',
    date: '2026-12-16',
    startTime: '09:30 AM',
    endTime: '11:30 AM',
    status: ShiftStatus.ONGOING,
    ciSessionId: 'o1',
    ciRole: 'lead',
    clientIds: ['c1', 'c2', 'c3'],
    serviceCode: 'H2015-CI',
    clockedInAt: '2026-12-16T14:30:00Z',
    clockedOutAt: '2026-12-16T16:30:00Z',
} as unknown as Shift;

const inProgressSession = {
    id: 'o1',
    status: 'in_progress',
    leadEmployeeId: 'e1',
    employeeIds: ['e1'],
    location: {name: 'NJPAC'},
    staffAttendance: {e1: {signIn: '09:30', signOut: '11:30'}},
    guests: [],
    roster: [
        {clientId: 'c1', attendance: 'attended', signIn: '09:30', signOut: '11:30'},
        {clientId: 'c2', attendance: 'attended', signIn: '09:30', signOut: '11:30'},
        {clientId: 'c3', attendance: 'attended', signIn: '09:30', signOut: '11:30'},
    ],
} as unknown as CiSession;

function CloseSheetButton() {
    const {close} = useCarePanel();
    return <button type="button" onClick={close}>Close care sheet</button>;
}

describe('DayTimeline outing session loading', () => {
    beforeEach(() => {
        listSessions.mockReset();
    });

    it('fetches outing sessions on mount even when the care sheet starts open and refetches when it closes', async () => {
        listSessions
            .mockResolvedValueOnce([inProgressSession])
            .mockResolvedValueOnce([{...inProgressSession, status: 'completed'}]);

        render(
            <MemoryRouter initialEntries={['/?care=community-inclusion&careDate=2026-12-16']}>
                <CloseSheetButton/>
                <DayTimeline shifts={[outingShift]} showNow={false} onOpen={vi.fn()}/>
            </MemoryRouter>,
        );

        await waitFor(() => expect(listSessions).toHaveBeenCalledTimes(1));
        expect(listSessions).toHaveBeenCalledWith({from: '2026-12-16', to: '2026-12-16'}, expect.anything());
        expect(await screen.findByText('NJPAC')).toBeInTheDocument();
        expect(screen.getByText('In progress')).toBeInTheDocument();
        expect(screen.getByText('4 of 4 signed in')).toBeInTheDocument();
        expect(screen.queryByText('Completed')).not.toBeInTheDocument();

        // Closing the sheet triggers a refresh so completion updates the card.
        fireEvent.click(screen.getByRole('button', {name: 'Close care sheet'}));
        await waitFor(() => expect(listSessions).toHaveBeenCalledTimes(2));
        expect(await screen.findByText('Completed')).toBeInTheDocument();
    });
});
