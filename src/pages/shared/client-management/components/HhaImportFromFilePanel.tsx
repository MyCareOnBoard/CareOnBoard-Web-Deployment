import React, { useCallback, useMemo } from "react";
import { extractClientHhaPocClinicalViaApi } from "@/lib/api/gemini";
import { useListServicesQuery } from "@/lib/api/services";
import type { ClientExtractionResponse } from "../types/clientExtraction";
import type { AddClientFormData } from "../types/formData";
import { mergeExtractionDraft } from "../utils/mergeExtractionDraft";
import { attachImportFileToDoc } from "../utils/attachImportFileToDoc";
import DocumentImportDialog, {
  type ImportSlot,
} from "./extraction/DocumentImportDialog";

const SLOTS: ImportSlot[] = [
  { id: "poc", label: "Plan of Care" },
  { id: "clinicalAssessment", label: "Clinical Assessment" },
];

export default function HhaImportFromFilePanel({
  formData,
  setFormData,
  autoStart = false,
}: {
  formData: AddClientFormData;
  setFormData: React.Dispatch<React.SetStateAction<AddClientFormData>>;
  /** Folder import: read the attached POC / Clinical Assessment as soon as the wizard opens. */
  autoStart?: boolean;
}) {
  // Same query args as Stage 2 so this reuses the cached HHA catalog. Imported
  // authorizations are resolved against it (matched rows kept, unmatched dropped).
  const { data: hhaServicesData } = useListServicesQuery({ program: "hha", limit: 200 });
  const hhaServices = useMemo(() => hhaServicesData?.services ?? [], [hhaServicesData]);

  const onExtract = useCallback(
    (files: Record<string, File>) =>
      extractClientHhaPocClinicalViaApi({
        poc: files.poc,
        clinicalAssessment: files.clinicalAssessment,
      }),
    [],
  );

  const onApply = useCallback(
    (
      extraction: ClientExtractionResponse,
      { overwrite, files }: { overwrite: boolean; files: Record<string, File> },
    ) => {
      // Attach each uploaded file to its own Stage 3 slot before merging so derived
      // POC period dates populate onto the attached Plan of Care document slot.
      let base = formData;
      if (files.poc) base = attachImportFileToDoc(base, "poc", files.poc);
      if (files.clinicalAssessment) {
        base = attachImportFileToDoc(base, "clinicalAssessment", files.clinicalAssessment);
      }
      const merged = mergeExtractionDraft(base, extraction, { overwrite, hhaServices }).formData;
      setFormData(merged);
    },
    [formData, setFormData, hhaServices],
  );

  const computePreviewWarnings = useCallback(
    (extraction: ClientExtractionResponse, { overwrite }: { overwrite: boolean }) =>
      mergeExtractionDraft(formData, extraction, { overwrite, hhaServices }).localWarnings,
    [formData, hhaServices],
  );

  // Show files already attached to the POC / Clinical Assessment slots when the
  // modal reopens, instead of empty pickers.
  const initialFiles = useMemo(() => {
    const out: Record<string, File> = {};
    for (const slot of SLOTS) {
      const doc = formData.stage3.docs.find((d) => d.key === slot.id);
      if (doc?.file) out[slot.id] = doc.file;
    }
    return out;
  }, [formData.stage3.docs]);

  const pickDescription = (
    <p className="text-[12px] leading-relaxed text-muted-foreground">
      Upload the client's Plan of Care and/or Clinical Assessment (PDF, JPEG, PNG, or WebP,
      up to 10 MB each), then extract to auto-fill the form. Each file is attached to its
      matching slot in step 3 (Healthcare &amp; Documents). Review every value before saving.
    </p>
  );

  return (
    <DocumentImportDialog
      triggerLabel="Import from POC / Clinical Assessment"
      triggerLabelMobile="Import"
      triggerAriaLabel="Import from Plan of Care or Clinical Assessment"
      dialogTitlePick="Import from Plan of Care / Clinical Assessment"
      pickDescription={pickDescription}
      slots={SLOTS}
      onExtract={onExtract}
      onApply={onApply}
      computePreviewWarnings={computePreviewWarnings}
      initialFiles={initialFiles}
      autoStart={autoStart}
    />
  );
}
