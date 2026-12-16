import {useEffect, useMemo, useRef, useState} from 'react';
import {MapPin, Users} from 'lucide-react';
import type {Shift} from '@/lib/api/shifts';
import {ciApi, type CiSession} from '@/lib/api/ci-tracker';
import {useCarePanel} from '@/components/ci/carePanel';
import {Badge} from '@/components/ui/badge';
import {Skeleton} from '@/components/ui/skeleton';
import {cn} from '@/lib/utils';
import {viewerTimeZone} from '@/lib/shift-time';
import {cardState, clientLabel, formatClock, layoutDay, shiftAddress, shiftTitle, visibleHours, type CardStatus} from '../timeline';
import {useNow} from '../useNow';

const HOUR_HEIGHT = 96;
const LABEL_WIDTH = 84;
/** Narrowest a lane may get before the grid scrolls sideways. */
const MIN_LANE_WIDTH = 176;
/** Shifts at least this long get the full card; shorter ones get the time and status only. */
const FULL_MIN_MINUTES = 90;
const FULL_CARD = 136;
const COMPACT_CARD = 56;
/** Lanes are chosen as if every shift were at least this long, so a compact card never covers the next one. */
const CARD_MIN_SPAN = Math.ceil((COMPACT_CARD + 8) / HOUR_HEIGHT * 60);
/** Placeholder card height in the skeleton. */
const SKELETON_CARD = 92;

const statusStyle: Record<CardStatus, {label: string; bar: string; chip: string; fill: string}> = {
    upcoming: {label: 'Upcoming', bar: 'bg-[#2b82ff]', chip: 'bg-[#2b82ff]/[0.14] text-[#1f5fbf] dark:text-[#7db1ff]', fill: 'bg-[#2b82ff]'},
    live: {label: 'In progress', bar: 'bg-[#20a35c]', chip: 'bg-[#20a35c]/15 text-[#157a3f] dark:text-[#52d58a]', fill: 'bg-[#20a35c]'},
    done: {label: 'Completed', bar: 'bg-[#8a979d] dark:bg-[#5d6b73]', chip: 'bg-[#8a979d]/20 text-[#5d6b73] dark:text-[#9aa4a8]', fill: 'bg-[#8a979d]'},
    late: {label: 'Needs sign-in', bar: 'bg-[#e0a100]', chip: 'bg-[#e0a100]/[0.18] text-[#8a6100] dark:text-[#f0c14a]', fill: 'bg-[#e0a100]'},
    missed: {label: 'Missed', bar: 'bg-[#d53411]', chip: 'bg-[#d53411]/[0.12] text-[#b02a0d] dark:text-[#ff8a73]', fill: 'bg-[#d53411]'},
};
const ROW = 'flex w-full items-center gap-1.5 text-[12px] leading-4 text-[#5d6b73] dark:text-[#9aa4a8]';

/** "11:15 Am" as in the designs' current-time tag. */
const nowTag = (minutes: number) => formatClock(minutes).replace(/ (a|p)m$/, (_, period: string) => ` ${period.toUpperCase()}m`);

/** Keeps one shift per group outing (the earliest started, else the first) and counts its clients. */
export function groupOutings(shifts: Shift[]): {cards: Shift[]; groupSize: Map<string, number>} {
    const groupSize = new Map<string, number>();
    const lead = new Map<string, Shift>();
    for (const shift of shifts) {
        const id = shift.ciSessionId;
        if (!id) continue;
        // Per-staff outings: the shift carries every client; legacy: one shift per client.
        groupSize.set(id, shift.clientIds?.length ? Math.max(groupSize.get(id) ?? 0, shift.clientIds.length) : (groupSize.get(id) ?? 0) + 1);
        const current = lead.get(id);
        if (!current || (!current.clockedInAt && shift.clockedInAt)) lead.set(id, shift);
    }
    return {cards: shifts.filter(shift => !shift.ciSessionId || lead.get(shift.ciSessionId) === shift), groupSize};
}

const cardSubtitle = (shift: Shift, groupSize: Map<string, number>) => {
    const size = shift.ciSessionId ? groupSize.get(shift.ciSessionId) ?? 1 : 0;
    return size ? `Group · ${size} client${size === 1 ? '' : 's'}` : clientLabel(shift);
};

interface Props {
    shifts: Shift[];
    /** Draw the current-time line (only when the selected day is today). */
    showNow: boolean;
    onOpen: (shift: Shift) => void;
}

/** One day's shifts against the clock: a coloured bar for each shift's length and a card beside it. */
export default function DayTimeline({shifts, showNow, onOpen}: Props) {
    // A group outing has one shift per client; show it as one card ("Group · 6 clients").
    const {cards, groupSize} = useMemo(() => groupOutings(shifts), [shifts]);
    const items = useMemo(() => layoutDay(cards, CARD_MIN_SPAN, viewerTimeZone()), [cards]);
    const {first, last} = visibleHours(items);
    const hours = Array.from({length: last - first + 1}, (_, index) => first + index);
    const lanes = Math.max(1, ...items.map(item => item.lanes));
    const top = (minutes: number) => ((minutes - first * 60) / 60) * HOUR_HEIGHT;

    const now = useNow(60_000, showNow);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const nowVisible = showNow && nowMinutes >= first * 60 && nowMinutes <= last * 60;

    // One request for the day's outings (the API returns only the viewer's); reloaded when the shifts change or the sheet closes.
    const outingDates = useMemo(() => cards.filter(card => card.ciSessionId).map(card => String(card.date).slice(0, 10)).sort(), [cards]);
    const from = outingDates[0];
    const to = outingDates[outingDates.length - 1];
    const sheetOpen = !!useCarePanel().program;
    const [sessions, setSessions] = useState<Map<string, CiSession>>(() => new Map());
    const fetchedForRef = useRef<{from: string; to: string; shifts: Shift[]} | null>(null);
    useEffect(() => {
        if (!from || !to) {
            fetchedForRef.current = null;
            return;
        }
        const alreadyFetched = fetchedForRef.current?.from === from
            && fetchedForRef.current?.to === to
            && fetchedForRef.current?.shifts === shifts;
        if (sheetOpen && alreadyFetched) return;
        const controller = new AbortController();
        ciApi.listSessions({from, to}, controller.signal)
            .then(list => {
                fetchedForRef.current = {from, to, shifts};
                setSessions(new Map(list.map(session => [session.id, session])));
            })
            .catch(() => undefined);
        return () => controller.abort();
    }, [from, to, sheetOpen, shifts]);

    // Open near the current time, or the first shift, rather than at the top of the day.
    // Runs when the day's layout changes, not on every clock tick.
    const scrollRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const current = new Date();
        const minutes = current.getHours() * 60 + current.getMinutes();
        const anchor = showNow && minutes >= first * 60 && minutes <= last * 60 ? minutes : items[0]?.start;
        if (scrollRef.current && anchor !== undefined) {
            scrollRef.current.scrollTop = Math.max(0, ((anchor - first * 60) / 60) * HOUR_HEIGHT - 120);
        }
    }, [items, showNow, first, last]);

    const cardHeight = (item: (typeof items)[number]) => item.fullEnd - item.start >= FULL_MIN_MINUTES ? FULL_CARD : COMPACT_CARD;
    const height = Math.max(top(last * 60), ...items.map(item => top(item.start) + cardHeight(item) + 8)) + 16;

    return <div ref={scrollRef} className="max-h-[max(360px,calc(100dvh-340px))] overflow-auto pb-2 pt-3">
        <div className="relative" style={{height, minWidth: LABEL_WIDTH + lanes * MIN_LANE_WIDTH}}>
            {hours.map(hour => <span key={hour} aria-hidden="true"
                className="absolute left-0 -translate-y-1/2 text-[14px] font-medium text-[#34434c] dark:text-[#c9d3d6]" style={{top: top(hour * 60)}}>
                {hour < 24 ? formatClock(hour * 60) : ''}
            </span>)}

            <ul aria-label="Shifts on this day">
                {items.map(item => {
                    const session = item.shift.ciSessionId ? sessions.get(item.shift.ciSessionId) : undefined;
                    const state = cardState(item.shift, now, session);
                    const style = statusStyle[state.status];
                    const full = cardHeight(item) === FULL_CARD;
                    const range = `${formatClock(item.start)} - ${formatClock(item.fullEnd % (24 * 60))}`;
                    const subtitle = cardSubtitle(item.shift, groupSize);
                    const place = item.shift.ciSessionId ? session?.location?.name : shiftAddress(item.shift);
                    const lanePart = `(100% - ${LABEL_WIDTH}px) / ${item.lanes}`;
                    const chip = <Badge className={cn('h-5 shrink-0 gap-1 border-transparent px-2 py-0 text-[11px] leading-none', style.chip)}>
                        <span className="size-1.5 rounded-full bg-current" aria-hidden="true"/>{style.label}
                    </Badge>;
                    return <li key={item.shift.id} className="absolute z-[1]"
                        style={{top: top(item.start), left: `calc(${LABEL_WIDTH}px + ${lanePart} * ${item.lane})`, width: `calc(${lanePart} - 8px)`}}>
                        <span className={cn('absolute left-0 top-0 w-1 rounded-full', style.bar)} style={{height: Math.max(top(item.end) - top(item.start), 8)}} aria-hidden="true"/>
                        <button type="button" onClick={() => onOpen(item.shift)}
                            aria-label={[shiftTitle(item.shift), range, subtitle, style.label, state.text].filter(Boolean).join(', ')}
                            className="absolute left-2 top-1.5 flex w-[calc(100%-8px)] max-w-[240px] cursor-pointer flex-col items-start justify-start gap-1 overflow-hidden rounded-[6px] border border-[#e3e8ea] bg-white px-2.5 py-2 text-left transition-colors hover:border-[#c9d3d6] hover:bg-[#f7f9f9] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] dark:border-white/10 dark:bg-[#1b232b] dark:hover:bg-white/[0.04]"
                            style={{height: cardHeight(item)}}>
                            <span className="w-full truncate text-[15px] font-bold leading-5 text-[#10141a] dark:text-[#f4f6f7]">{range}</span>
                            {full ? <>
                                <span className="w-full truncate text-[13px] leading-[18px] text-[#5d6b73] dark:text-[#9aa4a8]">{shiftTitle(item.shift)}</span>
                                <span className={ROW}><Users className="size-3.5 shrink-0" aria-hidden="true"/><span className="truncate">{subtitle}</span></span>
                                <span className={ROW}>{place ? <><MapPin className="size-3.5 shrink-0" aria-hidden="true"/><span className="truncate">{place}</span></> : null}</span>
                                <span className="mt-auto flex w-full flex-col gap-1">
                                    <span className="h-1 w-full overflow-hidden rounded-full bg-[#e3e8ea] dark:bg-white/10" aria-hidden="true">
                                        <span className={cn('block h-full rounded-full', style.fill)} style={{width: `${state.progress}%`}}/>
                                    </span>
                                    <span className="flex w-full items-center justify-between gap-2">
                                        {chip}
                                        <span className="truncate text-[11px] text-[#5d6b73] dark:text-[#9aa4a8]">{state.text}</span>
                                    </span>
                                </span>
                            </> : <span className="flex w-full items-center gap-2">
                                {chip}
                                <span className="truncate text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]">{subtitle}</span>
                            </span>}
                        </button>
                    </li>;
                })}
            </ul>

            {nowVisible && <div className="pointer-events-none absolute left-0 right-0" style={{top: top(nowMinutes)}} aria-hidden="true">
                <span className="absolute right-0 top-0 h-px bg-[#2b82ff]" style={{left: LABEL_WIDTH - 24}}/>
                <span className="absolute left-0 top-0 z-[2] -translate-y-1/2 rounded-[4px] bg-[#2b82ff] px-1.5 py-0.5 text-[12px] font-medium text-white">{nowTag(nowMinutes)}</span>
            </div>}
        </div>
    </div>;
}

/** Placeholder rows for the timeline while the day's shifts load: hour labels, bars and cards. */
export function DayTimelineSkeleton() {
    // Where the placeholder shifts sit: [hour offset, length in hours, lane].
    const blocks: [number, number, number][] = [[0, 1.2, 0], [2, 2, 0], [3.5, 1, 1], [5.5, 1.5, 0]];
    const hours = 8;
    return <div role="status" aria-label="Loading shifts" className="pb-2 pt-3">
        <div className="relative" style={{height: hours * HOUR_HEIGHT}}>
            {Array.from({length: hours}, (_, hour) => <Skeleton key={hour} className="absolute left-0 h-4 w-14 -translate-y-1/2 motion-reduce:animate-none dark:bg-white/10" style={{top: hour * HOUR_HEIGHT}}/>)}
            {blocks.map(([start, length, lane]) => <div key={start} className="absolute" style={{top: start * HOUR_HEIGHT, left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) / 2 * ${lane})`, width: `calc((100% - ${LABEL_WIDTH}px) / 2 - 8px)`}}>
                <Skeleton className="absolute left-0 top-0 w-1 rounded-full motion-reduce:animate-none dark:bg-white/10" style={{height: length * HOUR_HEIGHT}}/>
                <div className="absolute left-2 top-1.5 flex w-[calc(100%-8px)] max-w-[240px] flex-col gap-2 rounded-[6px] border border-[#e3e8ea] px-2.5 py-2.5 dark:border-white/10" style={{height: SKELETON_CARD - 8}}>
                    <Skeleton className="h-4 w-3/4 motion-reduce:animate-none dark:bg-white/10"/>
                    <Skeleton className="h-3 w-1/2 motion-reduce:animate-none dark:bg-white/10"/>
                    <Skeleton className="h-3 w-1/3 motion-reduce:animate-none dark:bg-white/10"/>
                </div>
            </div>)}
        </div>
        <span className="sr-only">Loading shifts…</span>
    </div>;
}
