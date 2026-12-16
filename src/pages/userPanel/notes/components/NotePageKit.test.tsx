import {useState} from 'react';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {SegmentedChoice} from './NotePageKit';

const OPTIONS = ['Independent', 'Verbal prompt', 'Hand-over-hand', 'Full assist'];

function ControlledChoice({initial = '', disabled = false, onSpy}: {initial?: string; disabled?: boolean; onSpy?: (value: string) => void}) {
    const [value, setValue] = useState(initial);
    return <SegmentedChoice name="support-0" legend="Level of support" options={OPTIONS} value={value} disabled={disabled} onChange={next => {
        onSpy?.(next);
        setValue(next);
    }}/>;
}

describe('SegmentedChoice', () => {
    it('renders a WAI-ARIA radiogroup of radio buttons with roving tabIndex and no sr-only radio inputs', () => {
        const onSpy = vi.fn();
        render(<ControlledChoice onSpy={onSpy}/>);

        const group = screen.getByRole('radiogroup', {name: 'Level of support'});
        expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(0);

        const radios = within(group).getAllByRole('radio');
        expect(radios).toHaveLength(4);
        // Nothing selected yet -> first radio is tabbable, none checked.
        expect(radios.map(el => el.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false']);
        expect(radios.map(el => el.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1']);

        // Click selects radio and moves roving tabIndex.
        fireEvent.click(radios[2]);
        expect(onSpy).toHaveBeenCalledTimes(1);
        expect(onSpy).toHaveBeenLastCalledWith('Hand-over-hand');
        expect(radios.map(el => el.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
        expect(radios.map(el => el.getAttribute('tabindex'))).toEqual(['-1', '-1', '0', '-1']);

        // Clicking already-selected radio does not re-fire onChange.
        fireEvent.click(radios[2]);
        expect(onSpy).toHaveBeenCalledTimes(1);
    });

    it('supports ArrowRight, ArrowDown, ArrowLeft and ArrowUp keyboard navigation with wrap-around', () => {
        const onSpy = vi.fn();
        render(<ControlledChoice initial="Independent" onSpy={onSpy}/>);
        const radios = screen.getAllByRole('radio');

        radios[0].focus();
        fireEvent.keyDown(radios[0], {key: 'ArrowRight'});
        expect(radios[1]).toHaveFocus();
        expect(radios[1]).toHaveAttribute('aria-checked', 'true');
        expect(onSpy).toHaveBeenLastCalledWith('Verbal prompt');

        fireEvent.keyDown(radios[1], {key: 'ArrowDown'});
        expect(radios[2]).toHaveFocus();
        expect(radios[2]).toHaveAttribute('aria-checked', 'true');
        expect(onSpy).toHaveBeenLastCalledWith('Hand-over-hand');

        fireEvent.keyDown(radios[2], {key: 'ArrowLeft'});
        expect(radios[1]).toHaveFocus();
        expect(radios[1]).toHaveAttribute('aria-checked', 'true');

        fireEvent.keyDown(radios[1], {key: 'ArrowUp'});
        expect(radios[0]).toHaveFocus();
        expect(radios[0]).toHaveAttribute('aria-checked', 'true');

        // Wrap around backward from first to last, then forward from last to first.
        fireEvent.keyDown(radios[0], {key: 'ArrowLeft'});
        expect(radios[3]).toHaveFocus();
        expect(radios[3]).toHaveAttribute('aria-checked', 'true');
        expect(onSpy).toHaveBeenLastCalledWith('Full assist');

        fireEvent.keyDown(radios[3], {key: 'ArrowRight'});
        expect(radios[0]).toHaveFocus();
        expect(radios[0]).toHaveAttribute('aria-checked', 'true');
        expect(onSpy).toHaveBeenLastCalledWith('Independent');
    });

    it('supports Home and End keyboard navigation to jump to first and last options', () => {
        const onSpy = vi.fn();
        render(<ControlledChoice initial="Verbal prompt" onSpy={onSpy}/>);
        const radios = screen.getAllByRole('radio');

        radios[1].focus();
        fireEvent.keyDown(radios[1], {key: 'End'});
        expect(radios[3]).toHaveFocus();
        expect(radios[3]).toHaveAttribute('aria-checked', 'true');
        expect(radios[3]).toHaveAttribute('tabindex', '0');
        expect(onSpy).toHaveBeenLastCalledWith('Full assist');

        fireEvent.keyDown(radios[3], {key: 'Home'});
        expect(radios[0]).toHaveFocus();
        expect(radios[0]).toHaveAttribute('aria-checked', 'true');
        expect(radios[0]).toHaveAttribute('tabindex', '0');
        expect(onSpy).toHaveBeenLastCalledWith('Independent');

        // Pressing Home when already on the first option keeps focus without re-firing onChange.
        const callsBefore = onSpy.mock.calls.length;
        fireEvent.keyDown(radios[0], {key: 'Home'});
        expect(radios[0]).toHaveFocus();
        expect(onSpy).toHaveBeenCalledTimes(callsBefore);
    });

    it('disables buttons and ignores clicks and arrow keys when disabled', () => {
        const onSpy = vi.fn();
        render(<ControlledChoice initial="Verbal prompt" disabled onSpy={onSpy}/>);
        const radios = screen.getAllByRole('radio');

        for (const radio of radios) {
            expect(radio).toBeDisabled();
            expect(radio).toHaveAttribute('tabindex', '-1');
        }
        fireEvent.click(radios[0]);
        fireEvent.keyDown(radios[1], {key: 'ArrowRight'});
        fireEvent.keyDown(radios[1], {key: 'Home'});
        fireEvent.keyDown(radios[1], {key: 'End'});
        expect(onSpy).not.toHaveBeenCalled();
    });
});
