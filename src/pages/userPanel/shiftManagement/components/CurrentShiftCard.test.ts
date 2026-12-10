import {describe, expect, it} from 'vitest';
import type {Shift} from '@/lib/api/shifts';
import {isNonEvvShift} from './CurrentShiftCard';

const shift = (extra: Record<string, unknown> = {}) => ({id: 's1', ...extra}) as unknown as Shift;

describe('isNonEvvShift', () => {
    it('is false for a plain EVV shift and for nothing', () => {
        expect(isNonEvvShift(null)).toBe(false);
        expect(isNonEvvShift(shift())).toBe(false);
    });

    it('is true for outing, manual-timesheet and attendance shifts', () => {
        expect(isNonEvvShift(shift({ciSessionId: 'c1'}))).toBe(true);
        expect(isNonEvvShift(shift({manualTimesheetOnly: true}))).toBe(true);
        expect(isNonEvvShift(shift({clockMethod: 'attendance'}))).toBe(true);
    });
});

