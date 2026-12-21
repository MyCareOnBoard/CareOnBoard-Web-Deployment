import React, { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialAddClientFormData } from "../types/formData";
import { Stage2SdrImportPanel } from "./Stage2SdrImportPanel";

const extractSdrDocumentViaApi = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/gemini", () => ({
  extractSdrDocumentViaApi,
}));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const sdrResponse = {
  detectedDocumentType: "sdr" as const,
  draft: {
    stage2: {
      outcomes: [
        {
          statement: "Community participation",
          services: [{ code: "H2021 HI", name: "Community Based Supports" }],
        },
      ],
    },
  },
  fieldConfidences: [],
  warnings: [],
};

function Harness({
  autoStartFile,
  onAutoStart,
}: {
  autoStartFile?: File;
  onAutoStart?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState(() => createInitialAddClientFormData());
  return (
    <Stage2SdrImportPanel
      open={open}
      onOpenChange={setOpen}
      formData={formData}
      setFormData={setFormData}
      autoStartFile={autoStartFile}
      onAutoStart={onAutoStart}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Stage2SdrImportPanel autoStartFile", () => {
  it("opens and extracts autoStartFile once under StrictMode and transitions to review", async () => {
    extractSdrDocumentViaApi.mockResolvedValue(sdrResponse);
    const sdrFile = new File(["%PDF-1.7"], "SDR.pdf", { type: "application/pdf" });
    const onAutoStart = vi.fn();

    const { rerender } = render(
      <React.StrictMode>
        <Harness autoStartFile={sdrFile} onAutoStart={onAutoStart} />
      </React.StrictMode>,
    );

    await screen.findByRole("dialog", { name: "Review SDR matches" });
    rerender(
      <React.StrictMode>
        <Harness autoStartFile={sdrFile} onAutoStart={onAutoStart} />
      </React.StrictMode>,
    );

    await waitFor(() => expect(onAutoStart).toHaveBeenCalledTimes(1));
    expect(extractSdrDocumentViaApi).toHaveBeenCalledTimes(1);
    expect(extractSdrDocumentViaApi.mock.calls[0][0]).toBe(sdrFile);
  });
});
