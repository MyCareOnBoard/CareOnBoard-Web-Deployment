import type {
    EvidenceOptionItem,
    EvidenceOptionKind,
    SourceEvidenceRef,
} from './trainingApi';

export const SOURCE_TABS: {value: EvidenceOptionKind; label: string}[] = [
    {value: 'training_certificate', label: 'Other training certificates'},
    {value: 'employee_document', label: 'Staff documents'},
];

export const pageButton =
    'inline-flex h-8 cursor-pointer items-center justify-center rounded-[8px] border border-[#dcdfe2] bg-white px-3 text-[13px] text-[#10141a] transition-colors hover:bg-[#f4f6f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5';

export function createRequestId(prefix = 'req'): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function buildSourceEvidenceRef(
    kind: EvidenceOptionKind,
    option: EvidenceOptionItem | null,
): SourceEvidenceRef | null {
    if (!option) return null;
    if (kind === 'employee_document') {
        return {kind: 'employee_document', documentId: option.id};
    }
    const certificateId = option.certificateId || option.id;
    if (!option.trainingId || !certificateId) return null;
    return {
        kind: 'training_certificate',
        trainingId: option.trainingId,
        certificateId,
    };
}
