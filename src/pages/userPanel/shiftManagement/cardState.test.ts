import {describe, expect, it} from 'vitest';
import type {Shift} from '@/lib/api/shifts';
import type {CiSession} from '@/lib/api/ci-tracker';
import {shiftStartAt} from '@/lib/shift-time';
import {cardState, outingProgress} from './timeline';

const shift = (extra: Partial<Shift> = {}) => ({id: 's', date: '2026-11-24', startTime: '10:00', endTime: '14:00', timeZone: 'UTC', ...extra}) as Shift;
const session = (extra: Partial<CiSession> = {}) => ({
    id: 'o1', status: 'in_progress', leadEmployeeId: 'e1', employeeIds: ['e2'], staffAttendance: {}, guests: [],
    roster: [{clientId: 'c1', attendance: 'scheduled', signIn: null, signOut: null}, {clientId: 'c2', attendance: 'scheduled', signIn: null, signOut: null}],
    ...extra,
}) as unknown as CiSession;
/** A moment relative to the 10:00 shift's start, whatever zone the shift times are read in. */
const at = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return new Date(shiftStartAt(shift())!.getTime() + ((hours - 10) * 60 + minutes) * 60_000);
};

describe('outingProgress', () => {
    it('counts present clients, guests and staff, and skips absent clients', () => {
        const progress = outingProgress(session({
            roster: [{clientId: 'c1', attendance: 'absent'}, {clientId: 'c2', attendance: 'attended', signIn: '10:00', signOut: null}] as CiSession['roster'],
            guests: [{present: true, signIn: '10:00', signOut: '12:00'}, {present: false}] as CiSession['guests'],
            staffAttendance: {e1: {signIn: '10:00', signOut: null}},
        }));
        expect(progress).toEqual({present: 4, signedIn: 3, done: false});
    });

    it('is done only when everyone present has signed out', () => {
        const everyone = {e1: {signIn: '10:00', signOut: '14:00'}, e2: {signIn: '10:00', signOut: '14:00'}};
        const roster = [{clientId: 'c1', attendance: 'attended', signIn: '10:00', signOut: '14:00'}] as CiSession['roster'];
        expect(outingProgress(session({roster, staffAttendance: everyone})).done).toBe(true);
        expect(outingProgress(session({roster, staffAttendance: {...everyone, e2: {signIn: '10:00', signOut: null}}})).done).toBe(false);
    });

    it('counts a client whose shift is clocked out as signed out', () => {
        const roster = [{clientId: 'c1', attendance: 'scheduled', signIn: null, signOut: null, shift: {clockedInAt: 'x', clockedOutAt: 'y'}}] as unknown as CiSession['roster'];
        expect(outingProgress(session({roster, employeeIds: [], leadEmployeeId: '', staffAttendance: {}})).done).toBe(true);
    });
});

describe('cardState', () => {
    it('is upcoming before the start with a countdown', () => {
        expect(cardState(shift(), at('07:50'))).toMatchObject({status: 'upcoming', text: 'Starts in 2h 10m'});
    });

    it('needs sign-in once the start has passed with nobody signed in', () => {
        expect(cardState(shift({ciSessionId: 'o1'}), at('10:12'), session())).toMatchObject({status: 'late', text: 'Started 12m ago'});
    });

    it('shows sign-in progress for an outing', () => {
        const state = cardState(shift({ciSessionId: 'o1'}), at('11:00'), session({staffAttendance: {e1: {signIn: '10:00', signOut: null}}}));
        expect(state).toMatchObject({status: 'live', text: '1 of 4 signed in', progress: 25});
    });

    it('is done only once the lead completes it, not when everyone has signed out', () => {
        const everyone = {e1: {signIn: '10:00', signOut: '14:00'}, e2: {signIn: '10:00', signOut: '14:00'}};
        const roster = [{clientId: 'c1', attendance: 'attended', signIn: '10:00', signOut: '14:00'}] as CiSession['roster'];
        expect(cardState(shift({ciSessionId: 'o1'}), at('15:00'), session({roster, staffAttendance: everyone})).status).toBe('live');
        expect(cardState(shift({ciSessionId: 'o1'}), at('15:00'), session({roster, staffAttendance: everyone, status: 'completed'})).status).toBe('done');
        expect(cardState(shift({ciSessionId: 'o1'}), at('15:00'), session({roster, staffAttendance: {e1: everyone.e1}})).status).toBe('live');
    });

    it('goes by the shift clock when there is no outing data', () => {
        const clockedIn = at('10:00').toISOString();
        expect(cardState(shift({clockedInAt: clockedIn}), at('11:00')).status).toBe('live');
        expect(cardState(shift({clockedInAt: clockedIn, clockedOutAt: at('14:00').toISOString()}), at('15:00')).status).toBe('done');
    });
});
