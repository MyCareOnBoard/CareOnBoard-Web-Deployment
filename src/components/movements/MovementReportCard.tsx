import {useEffect, useState} from 'react';
import {Route} from 'lucide-react';
import {formatDurationMinutes, movementsApi, type MovementReport} from '@/lib/api/movements';
import {APP_TIME_ZONE} from '@/lib/shift-time';

const clock = (iso: string, timeZone?: string | null) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: timeZone || APP_TIME_ZONE});
};

/**
 * Movement reports for one shift's ended trips, shown beside the shift's note.
 * Renders nothing when the shift had no trips or the reports can't be read.
 */
export default function MovementReportCard({shiftId, timezone, className, movementReports}: {
    shiftId?: string | null;
    timezone?: string | null;
    className?: string;
    /** Optional pre-fetched shift movement reports so callers that already loaded them avoid a duplicate request. */
    movementReports?: MovementReport[];
}) {
    const [fetchedReports, setFetchedReports] = useState<MovementReport[]>([]);
    const hasProvidedReports = movementReports !== undefined;

    useEffect(() => {
        if (hasProvidedReports) return;
        setFetchedReports([]);
        if (!shiftId) return;
        const controller = new AbortController();
        movementsApi.shiftReports(shiftId, controller.signal)
            .then(list => { if (!controller.signal.aborted) setFetchedReports(Array.isArray(list) ? list : []); })
            .catch(() => undefined);
        return () => controller.abort();
    }, [shiftId, hasProvidedReports]);

    const reports = movementReports ?? fetchedReports;

    if (!reports.length) return null;
    return <section aria-labelledby={`movement-report-${shiftId}`} className={className ?? 'rounded-[14px] border border-[#e8edef] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]'}>
        <h2 id={`movement-report-${shiftId}`} className="flex items-center gap-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
            <Route className="h-4 w-4 text-[#007679] dark:text-[#5fd0cd]" aria-hidden="true"/>Movement report
        </h2>
        <ul className="mt-2 flex flex-col gap-2.5">
            {reports.map(report => <li key={`${report.movementId}-${report.clientRef}`} className="rounded-[10px] bg-[#f4f6f6] px-3 py-2.5 text-[13px] dark:bg-white/5">
                <p className="font-medium text-[#10141a] dark:text-[#f4f6f7]">{report.purpose}{report.destination ? ` · ${report.destination}` : ''}</p>
                <p className="mt-0.5 text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]">
                    {clock(report.startedAt, timezone)}–{clock(report.endedAt, timezone)} · {formatDurationMinutes(report.minutes)} · {report.miles.toFixed(1)} mi
                    {report.droppedOffEarly ? ' · dropped off early' : ''}{report.autoEnded ? ' · ended automatically' : ''}
                </p>
                {report.servicesDone.length ? <p className="mt-1 text-[12px] text-[#34434c] dark:text-[#c9d3d6]">{report.servicesDone.join(', ')}</p> : null}
                {report.notes ? <p className="mt-1 whitespace-pre-wrap text-[12px] text-[#34434c] dark:text-[#c9d3d6]">{report.notes}</p> : null}
            </li>)}
        </ul>
    </section>;
}
