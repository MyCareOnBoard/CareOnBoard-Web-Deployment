import {useEffect} from 'react';
import {FileText, Info, Link2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {AgencySegmented} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import {TrainingDateField} from './TrainingPolicyFields';
import {SOURCE_TABS} from './evidenceHelpers';
import {type TrainingData} from './trainingApi';
import {useLinkEvidence} from './hooks/useLinkEvidence';

export interface LinkEvidencePanelProps {
    training: TrainingData;
    onChanged: () => void;
    onClose?: () => void;
}

export default function LinkEvidencePanel({training, onChanged, onClose}: LinkEvidencePanelProps) {
    const {
        kind,
        setKind,
        items,
        nextCursor,
        loadingOptions,
        optionsError,
        loadOptions,
        selectedOption,
        selectOption,
        completedOnDate,
        setCompletedOnDate,
        printedExpiryDate,
        setPrintedExpiryDate,
        futureCompletion,
        canSubmit,
        submitting,
        error,
        conflict,
        selfUploadWarning,
        success,
        isCprEmployeeDocument,
        submit,
    } = useLinkEvidence({training, onChanged, onLinked: onClose});

    useEffect(() => {
        void loadOptions('training_certificate');
    }, [loadOptions, training.id]);

    const showExpiryHint =
        training.requirementId === 'cpr-certification' || (training.renewalMonths ?? 0) > 0;

    return (
        <div
            aria-label="Link existing evidence"
            className="space-y-3 rounded-xl border border-[#dce6e6] bg-[#f8fbfb] p-3.5 text-xs text-[#162a2c] dark:border-white/10 dark:bg-[#151c22] dark:text-[#f4f6f7]"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold text-[#162a2c] dark:text-[#f4f6f7]">
                    <Link2 aria-hidden="true" className="h-3.5 w-3.5 text-[#007679] dark:text-[#7fd3d3]" />
                    Link existing staff evidence
                </p>
                {onClose && (
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onClose}>
                        Close
                    </Button>
                )}
            </div>

            <AgencySegmented
                label="Evidence source"
                value={kind}
                onChange={setKind}
                options={SOURCE_TABS}
                className="w-full sm:w-fit"
            />

            {isCprEmployeeDocument && (
                <div
                    role="note"
                    className="flex items-start gap-2 rounded-lg border border-[#b9e0e0] bg-[#e6f5f5] px-3 py-2 text-[12px] text-[#004e50] dark:border-[#0f7e7d]/40 dark:bg-[#0f7e7d]/15 dark:text-[#8ce3e3]"
                >
                    <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p>
                        Once accepted, CPR expiry monitoring will track this linked document through Trainings (replacing duplicate document-expiry alerts).
                    </p>
                </div>
            )}

            <div className="space-y-1.5">
                {loadingOptions && items.length === 0 && (
                    <p role="status" className="py-2 text-[#627476] dark:text-[#9aa4a8]">Loading existing files…</p>
                )}
                {optionsError && (
                    <div role="alert" className="space-y-1 text-[#b42318] dark:text-[#fca5a5]">
                        <p>{optionsError}</p>
                        <Button type="button" size="sm" variant="link" className="h-auto p-0 text-xs" onClick={() => void loadOptions(kind)}>
                            Retry loading files
                        </Button>
                    </div>
                )}
                {!loadingOptions && !optionsError && items.length === 0 && (
                    <p className="py-2 text-[#627476] dark:text-[#9aa4a8]">
                        {kind === 'employee_document'
                            ? 'No verifiable staff documents are available for this employee.'
                            : 'No existing training certificates are available for this employee.'}
                    </p>
                )}
                {items.length > 0 && (
                    <div role="radiogroup" aria-label="Available evidence files" className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        {items.map(option => {
                            const optionKey = `${option.trainingId ?? ''}-${option.id}`;
                            const selected =
                                selectedOption?.id === option.id
                                && selectedOption?.trainingId === option.trainingId;
                            return (
                                <button
                                    key={optionKey}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => selectOption(option)}
                                    className={cn(
                                        'flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                                        selected
                                            ? 'border-[#007679] bg-[#e0f3f3]/70 dark:border-[#0f7e7d] dark:bg-[#0f7e7d]/20'
                                            : 'border-[#e2eaea] bg-white hover:bg-[#f4f7f7] dark:border-white/10 dark:bg-[#1b232b] dark:hover:bg-white/5',
                                    )}
                                >
                                    <span className="flex min-w-0 items-start gap-2">
                                        <FileText aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007679] dark:text-[#7fd3d3]" />
                                        <span className="min-w-0">
                                            <span className="block break-words font-medium text-[#162a2c] dark:text-[#f4f6f7]">
                                                {option.fileName || (kind === 'employee_document' ? 'Staff document' : 'Training certificate')}
                                            </span>
                                            {(option.completedOnDate || option.printedExpiryDate) && (
                                                <span className="mt-0.5 block text-[11px] text-[#627476] dark:text-[#9aa4a8]">
                                                    {option.completedOnDate ? `Completed ${option.completedOnDate}` : ''}
                                                    {option.completedOnDate && option.printedExpiryDate ? ' · ' : ''}
                                                    {option.printedExpiryDate ? `Expires ${option.printedExpiryDate}` : ''}
                                                </span>
                                            )}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-[11px] font-medium text-[#007679] dark:text-[#7fd3d3]">
                                        {selected ? 'Selected' : 'Select'}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
                {nextCursor && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={loadingOptions}
                        onClick={() => void loadOptions(kind, nextCursor)}
                    >
                        {loadingOptions ? 'Loading more…' : 'Load more files'}
                    </Button>
                )}
            </div>

            {selectedOption && (
                <div className="space-y-3 border-t border-[#e2eaea] pt-3 dark:border-white/10">
                    <div className="flex flex-wrap gap-3">
                        <TrainingDateField
                            label="Completion date"
                            value={completedOnDate}
                            onChange={setCompletedOnDate}
                            disabled={submitting}
                            noFutureDates
                        />
                        <TrainingDateField
                            label={showExpiryHint ? 'Printed expiry date (optional · recommended)' : 'Printed expiry date (optional)'}
                            value={printedExpiryDate}
                            onChange={setPrintedExpiryDate}
                            disabled={submitting}
                        />
                    </div>
                    {futureCompletion && (
                        <p role="alert" className="text-[#b42318] dark:text-[#fca5a5]">
                            The completion date can&apos;t be in the future.
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            size="sm"
                            className="rounded-full"
                            disabled={!canSubmit}
                            onClick={() => void submit(true)}
                        >
                            {submitting ? 'Saving…' : 'Link & approve'}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="rounded-full border-[#e2eaea] text-xs shadow-none"
                            disabled={!canSubmit}
                            onClick={() => void submit(false)}
                        >
                            Link for review
                        </Button>
                    </div>
                    <p className="text-[11px] text-[#627476] dark:text-[#9aa4a8]">
                        Employee-uploaded files can be linked and approved directly. If you uploaded the source file yourself, another authorized reviewer must approve it.
                    </p>
                </div>
            )}

            {selfUploadWarning && (
                <div role="status" className="rounded-lg border border-[#f0d58c] bg-[#fff8e6] px-3 py-2 text-[12px] text-[#6b4c00] dark:border-[#e0b400]/40 dark:bg-[#e0b400]/15 dark:text-[#f4d678]">
                    {selfUploadWarning}
                </div>
            )}
            {success && <p role="status" className="font-medium text-[#1a7f37] dark:text-[#7ee2a8]">{success}</p>}
            {error && (
                <div role="alert" className="space-y-1 text-[#b42318] dark:text-[#fca5a5]">
                    <p>{error}</p>
                    {conflict && (
                        <Button type="button" size="sm" variant="link" className="h-auto p-0 text-xs" onClick={onChanged}>
                            Reload training
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}
