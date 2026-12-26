import {sourceError} from '@/pages/agency/compliance-alerts/SourceControls';
import React, {useEffect, useMemo, useRef, useState} from "react";
import {ChevronDown, FileStack, X} from "lucide-react";
import {format, isValid, parseISO} from "date-fns";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog";
import {TrainingData, useApproveTrainingMutation, useDeleteTrainingMutation, useLazyGetEmployeeTrainingsQuery} from "./trainingApi";
import {ConfirmDialog, ConfirmDialogContent} from '@/components/ui/confirm-dialog';
import {useAuth} from "@/utils/auth";
import {toast} from "sonner";
import TrainingCertificate from './TrainingCertificate';
import PolicyEvidenceReview from './PolicyEvidenceReview';
import BatchCdsTranscriptModal from './BatchCdsTranscriptModal';
import {filterEligibleCdsTrainings, type InitialBatchSource} from './hooks/useBatchCdsTranscript';
import {trainingPolicyLabel} from './TrainingPolicyFields';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';


// Same rule as the staff Training tab: a submitted certificate the agency hasn't reviewed yet.
function isAwaitingReview(training: TrainingData): boolean {
    if (training.source === 'policy') return training.policyContextState === 'current' && training.reviewState === 'awaiting_review';
    return !training.approved && training.status !== 'Changes Requested' && !!training.requiresCertificate && !!training.certificateId;
}

type ReviewGroup = 'awaiting' | 'incomplete' | 'completed';
const REVIEW_GROUPS: {id: ReviewGroup; label: string}[] = [
    {id: 'awaiting', label: 'Awaiting your review'},
    {id: 'incomplete', label: 'Not completed'},
    {id: 'completed', label: 'Completed'},
];
function reviewGroup(training: TrainingData): ReviewGroup {
    if (isAwaitingReview(training)) return 'awaiting';
    if (training.source === 'policy' && ['overdue', 'expired'].includes(training.deadlineState || '')) return 'incomplete';
    if (training.approved) return 'completed';
    // Marked done by staff on a training with no certificate step: the agency still has to approve it.
    if (training.status === 'Completed') return training.requiresCertificate ? 'completed' : 'awaiting';
    return 'incomplete';
}

// Trainings the agency assigned that aren't done yet can be removed; automatic and completed ones stay.
function deletable(training: TrainingData): boolean {
    return training.source !== 'policy' && !!training.id && training.approved !== true && training.status !== 'Completed';
}

// Which assigned trainings can back a client-specific review, and why the others can't yet.
function certificateSelectable(training: TrainingData): boolean {
    return training.source !== 'policy' && training.approved === true && training.status === 'Completed' && !!training.id && /^[a-f0-9]{64}$/.test(training.certificateId || '');
}
function selectionHint(training: TrainingData): string {
    if (!training.requiresCertificate) return "This training has no certificate step, so it can't be used.";
    if (!training.certificateId) return 'Not selectable yet: the staff member needs to upload a completion certificate.';
    if (isAwaitingReview(training)) return 'Not selectable yet: approve this certificate in Review trainings first.';
    if (training.status === 'Changes Requested') return 'Not selectable: changes were requested on this certificate.';
    return 'Not selectable: this certificate is not approved.';
}

interface ReviewTrainingsModalProps {
    scopeKey?: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    employee: {
        id: string;
        fullName: string;
        role: string;
        profilePictureUrl?: string;
    } | null;
    mode?: string;
    agencyId?: string;
    readOnly?: boolean;
    onApprovalChange?: (trainingId: string, approved: boolean) => void;
    onSelectCertificate?: (certificate: {trainingId: string; certificateId: string; name?: string}) => void;
}

export default function ReviewTrainingsModal(
    {
        scopeKey,
        open,
        onOpenChange,
        employee,
        onApprovalChange,
        onSelectCertificate,
        mode,
        agencyId: explicitAgencyId,
        readOnly = false
    }: ReviewTrainingsModalProps
) {
    const {user} = useAuth();
    const agencyId = explicitAgencyId ?? user?.agencyId;
    const [courses, setCourses] = useState<TrainingData[]>([]);
    const [pendingAssignments, setPendingAssignments] = useState(0);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [pendingApproval, setPendingApproval] = useState<string | null>(null);
    const [approveTraining] = useApproveTrainingMutation();
    const [deleteTraining, {isLoading: deleting}] = useDeleteTrainingMutation();
    const [pendingDelete, setPendingDelete] = useState<TrainingData | null>(null);
    const [batchCdsOpen, setBatchCdsOpen] = useState(false);
    const [loadTrainings, {isFetching}] = useLazyGetEmployeeTrainingsQuery();
    const requestGeneration = useRef(0);

    const eligibleCdsCourses = useMemo(() => filterEligibleCdsTrainings(courses), [courses]);
    const defaultBatchSource = useMemo<InitialBatchSource | null>(() => {
        const withCert = eligibleCdsCourses.find(c => c.latestCertificate?.id && c.id);
        if (!withCert?.latestCertificate) return null;
        return {
            kind: 'training_certificate',
            id: withCert.latestCertificate.id,
            trainingId: withCert.id!,
            certificateId: withCert.latestCertificate.id,
            fileName: withCert.latestCertificate.fileName,
            completedOnDate: withCert.latestCertificate.completedOnDate,
        };
    }, [eligibleCdsCourses]);

    const reloadCourses = () => {
        if (!employee) return;
        const generation = requestGeneration.current;
        void loadTrainings({...(scopeKey ? {scopeKey} : {}), employeeId: employee.id, agencyId, limit: 25, mode}).unwrap()
            .then(page => { if (generation === requestGeneration.current) { setCourses(page.items); setNextCursor(page.nextCursor); setPendingAssignments(page.summary?.policyPendingAssignmentCount ?? 0); } })
            .catch(() => toast.error('Unable to reload trainings'));
    };

    useEffect(() => {
        if (!open || !employee) return;
        setCourses([]);
        setNextCursor(null);
        setPendingAssignments(0);
        setLoadError(false);
        let active = true;
        const generation = ++requestGeneration.current;
        const request = loadTrainings({...(scopeKey ? {scopeKey} : {}), employeeId: employee.id, agencyId: agencyId, limit: 25, mode});
        request.unwrap()
            .then(page => { if (active && generation === requestGeneration.current) { setCourses(page.items); setNextCursor(page.nextCursor); setPendingAssignments(page.summary?.policyPendingAssignmentCount ?? 0); } })
            .catch(() => { if (active && generation === requestGeneration.current) { setLoadError(true); toast.error('Failed to load trainings'); } });
        // Release this subscription without canceling a request reused by StrictMode or another view.
        return () => { active = false; requestGeneration.current++; request.unsubscribe?.(); };
    }, [open, employee?.id, agencyId, mode, scopeKey, loadTrainings]);

    const confirmDelete = async () => {
        const training = pendingDelete;
        if (readOnly || !employee || !training?.id || deleting) return;
        const generation = requestGeneration.current;
        try {
            await deleteTraining({employeeId: employee.id, trainingId: training.id}).unwrap();
            if (generation !== requestGeneration.current) return;
            setCourses(current => current.filter(item => item.id !== training.id));
            toast.success(`${training.name} deleted`);
            // Page cursors point at a loaded row, so start the list again from the first page.
            void loadTrainings({...(scopeKey ? {scopeKey} : {}), employeeId: employee.id, agencyId, limit: 25, mode}).unwrap()
                .then(page => {if (generation === requestGeneration.current) {setCourses(page.items); setNextCursor(page.nextCursor); setPendingAssignments(page.summary?.policyPendingAssignmentCount ?? 0);}})
                .catch(() => {/* The deleted row is already gone from the list; a later reopen reloads it. */});
        } catch (error) {
            const message = (error as {data?: {error?: string}})?.data?.error;
            if (generation === requestGeneration.current) toast.error(message && message !== 'Request failed' ? message : 'Unable to delete the training. Try again.');
        } finally {
            setPendingDelete(null);
        }
    };

    const handleToggle = async (trainingId: string, approved?: boolean) => {
        if (readOnly || !employee || pendingApproval) return;
        const training = courses.find(t => t.id === trainingId);
        if (!training || (training.requiresCertificate && !training.certificateId)) return;
        const newState = approved ?? !training.approved;
        const generation = requestGeneration.current;
        setPendingApproval(trainingId);
        try {
            await approveTraining({
                agencyId: agencyId || "",
                employeeId: employee.id,
                trainingId,
                approved: newState,
                ...(training.requiresCertificate ? {certificateId: training.certificateId!} : {})
            }).unwrap();
            if (generation !== requestGeneration.current) return;
            setCourses(current => current.map(item => item.id === trainingId ? {...item, approved: newState,
                ...(item.requiresCertificate ? {status: newState ? 'Completed' : 'Changes Requested'} : {})} : item));
            onApprovalChange?.(trainingId, newState);
            toast.success(newState ? 'Training approved' : training.requiresCertificate ? 'Certificate changes requested' : 'Training approval removed');
        } catch (error) {
            if (generation === requestGeneration.current) {if (sourceError(error) === 'restricted' || sourceError(error) === 'missing') {setCourses([]); setNextCursor(null); setPendingAssignments(0); setLoadError(true);} toast.error('Unable to save review. Reopen the training to check the latest certificate, then try again.');}
        } finally {
            setPendingApproval(null);
        }
    };

    const handleClose = () => {
        onOpenChange(false);
    };

    if (!employee) return null;
    const awaitingReviewCount = courses.filter(training => reviewGroup(training) === 'awaiting').length;
    const groups = REVIEW_GROUPS.map(group => ({...group, items: courses.filter(training => reviewGroup(training) === group.id)}));
    const ordered = groups.flatMap(group => group.items);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent aria-describedby={undefined} showCloseButton={false}
                className="w-[min(660px,95vw)] max-h-[95vh] overflow-hidden rounded-[28px] border border-[#e2eaea] bg-white p-0 flex flex-col gap-0">
                <div className="shrink-0 border-b border-[#e2eaea] px-5 py-6 sm:px-7">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#008c90]">Staff development</p>
                            <DialogTitle className="text-2xl font-semibold tracking-tight text-[#162a2c]">Review trainings</DialogTitle>
                        </div>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Close training review" onClick={handleClose} className="rounded-full bg-[#f5f9f9] text-[#627476]"><X className="size-4"/></Button>
                    </div>
                    {onSelectCertificate && <p className="mt-2 text-sm text-[#627476]">Choose the training whose certificate shows {employee.fullName} is trained for this client, then click <span className="font-medium text-[#162a2c]">Select certificate</span> on it. Only trainings you assigned with an approved certificate can be selected; automatic trainings can't.</p>}
                    {onSelectCertificate && !isFetching && !loadError && !courses.some(certificateSelectable) && <div role="note" className="mt-3 rounded-[14px] bg-[#faf3e4] px-4 py-3 text-sm text-[#5f4413]">
                        <p className="font-semibold">No certificate can be selected{nextCursor ? ' in the trainings loaded so far' : ' yet'}.</p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                            <li>Assign {employee.fullName} a training such as "Medication administration" from their Training tab.</li>
                            <li>{employee.fullName} uploads the completion certificate.</li>
                            <li>Approve the certificate in Review trainings.</li>
                            <li>Come back here and click Select certificate on that training.</li>
                        </ol>
                    </div>}
                    <div className="mt-5 flex items-center gap-3">
                        <div className="h-11 w-10 shrink-0 overflow-hidden rounded-[10px] bg-[#00b4b8]">
                            {employee.profilePictureUrl ? <img src={employee.profilePictureUrl} alt={employee.fullName} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center text-xl font-semibold text-white">{employee.fullName?.charAt(0).toUpperCase()}</div>}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-semibold text-[#162a2c]">{employee.fullName}</p>
                            <p className="text-xs text-[#627476]">{employee.role}{mode ? ' · ' + mode.toUpperCase() : ''}</p>
                        </div>
                        {courses.length > 0 && <p className="shrink-0 text-right text-xs text-[#627476]"><span className="block text-sm font-medium text-[#162a2c]">{courses.length} trainings</span>{awaitingReviewCount > 0 && <span className="block font-medium text-[#88601d]">{awaitingReviewCount} awaiting review</span>}{nextCursor ? 'More available below' : 'Assigned to staff'}</p>}
                    </div>
                    {!readOnly && !onSelectCertificate && eligibleCdsCourses.length > 0 && (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce6e6] bg-[#f5fbfb] px-3.5 py-2.5 text-xs text-[#162a2c]">
                            <span>
                                <strong className="font-semibold">{eligibleCdsCourses.length} pending CDS {eligibleCdsCourses.length === 1 ? 'course' : 'courses'}</strong> can be credited together from one uploaded transcript.
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="rounded-full border-[#007679]/30 bg-white text-xs text-[#005c5e] shadow-none hover:bg-[#e0f3f3]/50"
                                onClick={() => setBatchCdsOpen(true)}
                            >
                                <FileStack aria-hidden="true" className="size-3.5" />
                                Batch credit CDS transcript
                            </Button>
                        </div>
                    )}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2 sm:px-7">
                    {ordered.map((training, index) => {
                        const group = groups.find(item => item.items[0] === training);
                        const currentPolicy = training.source === 'policy' && training.policyContextState === 'current';
                        const urgent = currentPolicy && ['overdue', 'expired'].includes(training.deadlineState || '');
                        const beforeWork = currentPolicy && training.deadlineState === 'before_work';
                        const awaitingReview = isAwaitingReview(training);
                        const accepted = training.source === 'policy' ? currentPolicy && training.deadlineState === 'satisfied' : training.approved;
                        const dueDate = currentPolicy && training.dueDateKey && !['satisfied', 'not_required', 'details_needed', 'expired', 'before_work'].includes(training.deadlineState || '') ? parseISO(training.dueDateKey) : null;
                        return <React.Fragment key={employee.id + '-' + training.id}>
                        {group && <h3 className="pt-5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#627476]">{group.label} ({group.items.length})</h3>}
                        <details open={index === 0}
                            className="group/training relative ml-[5px] border-l border-[#e2eaea] py-6 pl-6 last-of-type:border-transparent">
                            <summary className="flex cursor-pointer list-none items-start gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#008c90] [&::-webkit-details-marker]:hidden">
                            <span aria-hidden="true" className={`absolute -left-[5px] top-[31px] size-[9px] rounded-full border-2 bg-white ring-[5px] ring-white ${urgent ? 'border-[#b14d35]' : awaitingReview ? 'border-[#c99a3a]' : 'border-[#008c90]'}`}/>
                                <span className="min-w-0 flex-1">
                                    <span className="block break-words text-[15px] font-semibold leading-[1.45] tracking-[-0.2px] text-[#162a2c]">{training.name}</span>
                                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#627476]">
                                        <span className={`rounded-md px-2 py-1 text-[11px] font-semibold ${urgent ? 'bg-[#fff1eb] text-[#b14d35]' : beforeWork ? 'bg-[#faf3e4] text-[#88601d]' : accepted ? 'bg-[#e5f7f7] text-[#008c90]' : 'bg-[#f5f9f9] text-[#627476]'}`}>
                                            {training.source === 'policy' ? trainingPolicyLabel(training) : training.status || 'Not Completed'}
                                        </span>
                                        {awaitingReview && <span className="rounded-md bg-[#faf3e4] px-2 py-1 text-[11px] font-semibold text-[#88601d]">Awaiting review</span>}
                                        {dueDate && isValid(dueDate) && <span>Due {format(dueDate, 'MMM d, yyyy')}</span>}
                                    </span>
                                </span>
                                <ChevronDown aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#627476] transition-transform group-open/training:rotate-180 motion-reduce:transition-none"/>
                            </summary>
                            <div className="space-y-4 pt-5 text-sm text-[#162a2c]">
                                {training.completedAt && <p className="text-xs text-[#627476]">Completed in {typeof training.completedAt === 'string' ? training.completedAt : new Date((training.completedAt as any)?._seconds * 1000).toLocaleDateString()}</p>}
                                {training.requiresCertificate && <>
                                    <TrainingCertificate key={employee.id + '-' + training.id + '-' + open} training={training} showPolicySummary={false} canEditHireDate={user?.userType==='agency' || user?.userType==='agency_staff' && user.profile?.accessList?.includes('DSP Management')===true}/>
                                    {onSelectCertificate && certificateSelectable(training) &&
                                        <Button type="button" size="sm" variant="outline" className="rounded-full" aria-label={`Select certificate for ${training.name}`} onClick={() => onSelectCertificate({trainingId: training.id!, certificateId: training.certificateId!, name: training.name})}>Select certificate</Button>}
                                    {training.source === 'policy' && <PolicyEvidenceReview training={training} readOnly={readOnly || training.policyContextState !== 'current'} onChanged={() => {
                                        const generation = requestGeneration.current;
                                        void loadTrainings({employeeId: employee.id, agencyId, limit: 25, mode, scopeKey}).unwrap().then(page=>{if(generation===requestGeneration.current){setCourses(page.items);setNextCursor(page.nextCursor);setPendingAssignments(page.summary?.policyPendingAssignmentCount ?? 0);}}).catch(()=>toast.error('Unable to reload trainings'));
                                    }}/>}
                                    {training.source !== 'policy' && !readOnly && training.certificateId && <div className="flex flex-wrap gap-2">
                                        <Button type="button" size="sm" disabled={pendingApproval !== null || training.approved} onClick={() => handleToggle(training.id!, true)} aria-label={`Approve ${training.name}`}>Approve</Button>
                                        <Button type="button" size="sm" variant="outline" disabled={pendingApproval !== null || training.status === 'Changes Requested'} onClick={() => handleToggle(training.id!, false)} aria-label={`Request changes for ${training.name}`}>Request changes</Button>
                                    </div>}
                                    {training.source !== 'policy' && !training.certificateId && <p className="text-xs text-[#627476]">Waiting for a completion certificate.</p>}
                                </>}
                                {!readOnly && deletable(training) && <Button type="button" size="sm" variant="outline" className="rounded-full border-[#e8b4a6] text-[#b14d35] hover:bg-[#fff1eb]"
                                    disabled={deleting || pendingApproval !== null} aria-label={`Delete ${training.name}`} onClick={() => setPendingDelete(training)}>Delete training</Button>}
                                {onSelectCertificate && training.source !== 'policy' && !certificateSelectable(training) && <p className="text-xs font-medium text-[#88601d]">{selectionHint(training)}</p>}
                                {!readOnly && !training.requiresCertificate && training.source !== 'policy' && <div className="flex items-center gap-3">
                                    <p className="text-sm">Approve</p>
                                    <button onClick={() => handleToggle(training?.id || '')} aria-label={`${training.approved ? 'Disapprove' : 'Approve'} ${training.name}`} aria-pressed={training.approved} disabled={pendingApproval !== null}
                                        className={`relative h-[26px] w-[42px] rounded-full transition-colors ${training.approved ? 'bg-[#0EAF52]' : 'bg-[#E0E0E0]'}`}>
                                        <span className={`absolute left-0 top-[3px] size-5 rounded-full bg-white shadow-sm transition-transform ${training.approved ? 'translate-x-[19px]' : 'translate-x-[3px]'}`}/>
                                    </button>
                                </div>}
                            </div>
                        </details>
                        </React.Fragment>;
                    })}
                    {isFetching && <div role="status" aria-label="Loading trainings" className="space-y-6 py-6">
                        <span className="sr-only">Loading trainings...</span>
                        {Array.from({length: 3}, (_, index) => <div key={index} aria-hidden="true" className="relative ml-[5px] space-y-3 border-l border-[#e2eaea] pl-6">
                            <Skeleton className="absolute -left-[5px] top-1 size-2.5 rounded-full"/>
                            <Skeleton className="h-4 w-52 max-w-full"/>
                            <Skeleton className="h-6 w-28 rounded-md"/>
                        </div>)}
                    </div>}
                    {loadError && !isFetching && <p className="py-4 text-sm text-[#627476]">Unable to load trainings</p>}
                    {!loadError && !isFetching && pendingAssignments > 0 && <p className="py-4 text-sm text-[#627476]">{pendingAssignments} automatic training {pendingAssignments === 1 ? 'assignment is' : 'assignments are'} pending.</p>}
                    {!loadError && !isFetching && pendingAssignments === 0 && courses.length === 0 && <p className="py-4 text-sm text-[#627476]">No trainings available</p>}
                    {nextCursor && <Button type="button" variant="ghost" disabled={isFetching} className="mx-auto flex text-[#008c90]" onClick={() => {
                        const generation = requestGeneration.current;
                        const employeeId = employee.id;
                        loadTrainings({...(scopeKey ? {scopeKey} : {}), employeeId, agencyId: agencyId, limit: 25, cursor: nextCursor, mode}).unwrap()
                            .then(page => { if (generation === requestGeneration.current) { setCourses(current => [...current, ...page.items]); setNextCursor(page.nextCursor); } })
                            .catch(error => { if (generation === requestGeneration.current) {if (sourceError(error) !== 'retry') {setCourses([]); setNextCursor(null); setPendingAssignments(0);} setLoadError(true); toast.error('Failed to load trainings');} });
                    }}>Load more trainings</Button>}
                </div>
            </DialogContent>
            <ConfirmDialog open={!!pendingDelete} onOpenChange={next => {if (!next && !deleting) setPendingDelete(null);}}>
                <ConfirmDialogContent className="max-w-md" title="Delete training?"
                    description={`Remove "${pendingDelete?.name ?? 'this training'}" from ${employee.fullName}'s trainings? ${pendingDelete?.certificateId ? 'The certificate they uploaded for it is removed too. ' : ''}This can't be undone.`}
                    confirmText="Delete training" cancelText="Keep training" isLoading={deleting} loadingText="Deleting…"
                    onConfirm={() => void confirmDelete()} onCancel={() => setPendingDelete(null)} />
            </ConfirmDialog>
            {batchCdsOpen && (
                <BatchCdsTranscriptModal
                    open={batchCdsOpen}
                    onOpenChange={setBatchCdsOpen}
                    agencyId={agencyId}
                    mode={mode}
                    scopeKey={scopeKey}
                    employee={employee}
                    courses={nextCursor ? undefined : courses}
                    initialSource={defaultBatchSource}
                    onCompleted={reloadCourses}
                />
            )}
        </Dialog>
    );
}
