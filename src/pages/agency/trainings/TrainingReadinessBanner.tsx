import {useState} from 'react';
import {Link} from 'react-router';
import {AlertTriangle, ChevronDown, ChevronUp, Info} from 'lucide-react';
import {agencyOutlineButton} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {useGetTrainingReadinessQuery} from './trainingApi';

export interface TrainingReadinessBannerProps {
    scopeKey: string;
    agencyId?: string;
    mode?: string;
    onFilterMissingHireDate?: () => void;
}

export default function TrainingReadinessBanner({
    scopeKey,
    agencyId,
    mode,
    onFilterMissingHireDate,
}: TrainingReadinessBannerProps) {
    const [expanded, setExpanded] = useState(false);
    const {currentData: readiness} = useGetTrainingReadinessQuery(
        {scopeKey, agencyId, mode},
        {skip: !agencyId, refetchOnMountOrArgChange: true},
    );

    if (!readiness) return null;

    const {timezone, monitoring, automation, blockers} = readiness;
    const missingHireDates = blockers.missingHireDateCount;
    const unansweredCpr = blockers.unansweredCprServiceRowCount;
    const invalidTimezone = !timezone.valid;
    const monitoringOff = !monitoring.enabled;
    const hasErroredWork = automation.erroredWorkCount > 0;
    const hasCatalogSync =
        automation.appliedCatalogVersion < automation.activeCatalogVersion
        || automation.pendingWorkCount > 0;

    const hasBlockers =
        missingHireDates > 0
        || unansweredCpr > 0
        || invalidTimezone
        || monitoringOff
        || hasErroredWork;

    if (!hasBlockers && !hasCatalogSync) return null;

    const summaryParts: string[] = [];
    if (invalidTimezone) {
        summaryParts.push('Agency time zone is missing or invalid');
    }
    if (missingHireDates > 0) {
        summaryParts.push(
            `${missingHireDates} staff ${missingHireDates === 1 ? 'member' : 'members'} missing hire ${missingHireDates === 1 ? 'date' : 'dates'}`,
        );
    }
    if (unansweredCpr > 0) {
        summaryParts.push(
            `${unansweredCpr} DDD client ${unansweredCpr === 1 ? 'service' : 'services'} missing CPR answer`,
        );
    }
    if (monitoringOff) {
        summaryParts.push(`Compliance monitoring is ${monitoring.state}`);
    }
    if (hasErroredWork) {
        summaryParts.push(
            `${automation.erroredWorkCount} training sync ${automation.erroredWorkCount === 1 ? 'item' : 'items'} failed`,
        );
    }

    const isCritical = invalidTimezone || hasErroredWork;

    if (!hasBlockers && hasCatalogSync) {
        return (
            <div
                role="status"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#b9e0e0] bg-[#eef8f8] px-4 py-3 text-[13px] text-[#004e50] dark:border-[#0f7e7d]/40 dark:bg-[#0f7e7d]/15 dark:text-[#8ce3e3]"
            >
                <div className="flex items-center gap-2.5">
                    <Info aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                        Automatic training requirements are syncing
                        {automation.appliedCatalogVersion < automation.activeCatalogVersion
                            ? ` (updating policy v${automation.appliedCatalogVersion} to v${automation.activeCatalogVersion})`
                            : ''}
                        {automation.pendingWorkCount > 0
                            ? ` · ${automation.pendingWorkCount} pending ${automation.pendingWorkCount === 1 ? 'update' : 'updates'}`
                            : ''}
                        .
                    </span>
                </div>
            </div>
        );
    }

    return (
        <section
            aria-label="Training setup readiness"
            className={cn(
                'mt-4 rounded-[12px] border px-4 py-3 text-[13px]',
                isCritical
                    ? 'border-[#f5c2bd] bg-[#fdf2f1] text-[#b42318] dark:border-[#ef4444]/40 dark:bg-[#ef4444]/15 dark:text-[#fca5a5]'
                    : 'border-[#f0d58c] bg-[#fff8e6] text-[#6b4c00] dark:border-[#e0b400]/40 dark:bg-[#e0b400]/15 dark:text-[#f4d678]',
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <p className="min-w-0">
                        <strong className="font-semibold">Setup blockers pausing deadlines:</strong>{' '}
                        {summaryParts.join(' · ')}.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {missingHireDates > 0 && onFilterMissingHireDate && (
                        <button
                            type="button"
                            onClick={onFilterMissingHireDate}
                            className={cn(agencyOutlineButton, 'h-8 px-3 text-[12px]')}
                        >
                            Fix hire dates
                        </button>
                    )}
                    {(invalidTimezone || monitoringOff) && (
                        <Link
                            to="/agency/agency-settings"
                            className={cn(agencyOutlineButton, 'h-8 px-3 text-[12px]')}
                        >
                            Agency settings
                        </Link>
                    )}
                    <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpanded(prev => !prev)}
                        className={cn(agencyOutlineButton, 'h-8 px-2.5 text-[12px]')}
                    >
                        {expanded ? 'Hide details' : 'Show details'}
                        {expanded
                            ? <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
                            : <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />}
                    </button>
                </div>
            </div>

            {expanded && (
                <div className="mt-3 grid gap-3 border-t border-current/15 pt-3 sm:grid-cols-2">
                    {missingHireDates > 0 && (
                        <div className="space-y-1.5">
                            <p className="font-semibold">
                                Staff missing hire dates ({missingHireDates}{blockers.scanTruncated ? '+' : ''})
                            </p>
                            <p className="text-[12px] opacity-90">
                                Hire-day training deadlines stay paused until a hire date is saved on each staff profile.
                            </p>
                            {blockers.missingHireDateSample.length > 0 && (
                                <ul className="space-y-1 text-[12px]">
                                    {blockers.missingHireDateSample.map(emp => (
                                        <li key={emp.id}>
                                            <Link
                                                to={`/agency/dsp-management/${encodeURIComponent(emp.id)}`}
                                                className="underline underline-offset-2 hover:opacity-80"
                                            >
                                                {emp.fullName || emp.id}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}

                    {unansweredCpr > 0 && (
                        <div className="space-y-1.5">
                            <p className="font-semibold">
                                Unanswered DDD CPR service flags ({unansweredCpr}{blockers.scanTruncated ? '+' : ''})
                            </p>
                            <p className="text-[12px] opacity-90">
                                Set whether CPR is required on each DDD client service so conditional CPR assignments stay accurate.
                            </p>
                            {blockers.unansweredCprClientSample.length > 0 && (
                                <ul className="space-y-1 text-[12px]">
                                    {blockers.unansweredCprClientSample.map(client => (
                                        <li key={client.clientId}>
                                            <Link
                                                to={`/agency/clients/${encodeURIComponent(client.clientId)}`}
                                                className="underline underline-offset-2 hover:opacity-80"
                                            >
                                                {client.clientName}
                                            </Link>{' '}
                                            <span className="opacity-80">
                                                ({client.unansweredRows} {client.unansweredRows === 1 ? 'service' : 'services'})
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}

                    {(invalidTimezone || monitoringOff || hasErroredWork) && (
                        <div className="space-y-1.5 sm:col-span-2">
                            <p className="font-semibold">Automation &amp; agency configuration</p>
                            <ul className="list-disc space-y-1 pl-4 text-[12px]">
                                {invalidTimezone && (
                                    <li>
                                        Agency time zone is {timezone.value ? `"${timezone.value}" (invalid)` : 'not configured'}. Set a valid IANA time zone in Agency settings so due dates evaluate accurately.
                                    </li>
                                )}
                                {monitoringOff && (
                                    <li>
                                        Compliance monitoring is currently <strong>{monitoring.state}</strong>.
                                        {monitoring.canEnable
                                            ? ' Enable monitoring in Agency settings to activate automated deadline alerts.'
                                            : ' Fix the agency time zone before enabling monitoring.'}
                                    </li>
                                )}
                                {hasErroredWork && (
                                    <li>
                                        {automation.erroredWorkCount} background training sync {automation.erroredWorkCount === 1 ? 'item has' : 'items have'} an error (policy v{automation.appliedCatalogVersion} / v{automation.activeCatalogVersion}).
                                    </li>
                                )}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
