import { useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Download, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./sc-plan-print.css";

export function ScPlanDraftWatermark({ label = "DRAFT" }: { label?: string }) {
  const patternId = `sc-plan-draft-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  return (
    <div
      className="sc-plan-screen-watermark pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
      aria-hidden="true"
      data-testid="sc-plan-draft-watermark"
    >
      <svg
        className="pointer-events-none absolute left-1/2 top-0 h-full w-[720px] -translate-x-1/2 select-none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <pattern id={patternId} width="720" height="400" patternUnits="userSpaceOnUse">
            <text
              x="360"
              y="200"
              dx="8"
              textAnchor="middle"
              dominantBaseline="central"
              transform="rotate(-32 360 200)"
              className="sc-plan-screen-watermark-text"
            >
              {label}
            </text>
          </pattern>
        </defs>
        <rect width="720" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}

export default function ScPlanPreview({ children, onSave, saveDisabled, downloadDisabled, busy, dirty, watermark = "DRAFT" }: {
  children: ReactNode; onSave: () => void; saveDisabled: boolean; downloadDisabled: boolean; busy: boolean; dirty: boolean; watermark?: string | null;
}) {
  const helpId = useId();
  const [printError, setPrintError] = useState("");
  function download() {
    setPrintError("");
    try { window.print(); }
    catch { setPrintError("Could not open printing. Please try again. Your entries are still here."); }
  }
  return <div className="flex min-h-0 min-w-0 flex-col bg-[#e4e6eb]">
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-[#f1f2f5] px-4 py-3 text-xs text-[#4b5563]">
      <div><strong className="block">Live Document Preview</strong><p id={helpId} className="mt-1">Print or save as PDF{dirty ? " · Includes unsaved changes" : ""}</p></div>
      <div className="flex gap-2" role="group" aria-label="Document actions">
        <Button type="button" className="rounded-[3px] bg-[#008b90] hover:bg-[#00767a]" disabled={saveDisabled} onClick={onSave}><Save className="size-4" aria-hidden="true" />{busy ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="outline" className="rounded-[3px]" disabled={downloadDisabled} aria-describedby={helpId} onClick={download}><Download className="size-4" aria-hidden="true" />Download</Button>
      </div>
    </div>
    {printError && <p role="alert" className="px-4 py-2 text-sm text-[#ad182d]">{printError}</p>}
    <div className="min-h-0 max-h-[690px] flex-1 overflow-auto p-4 lg:max-h-none lg:p-8">{children}</div>
    {!downloadDisabled && createPortal(
      <div className="sc-plan-print" style={{ display: "none" }}>
        {watermark && (
          <div className="sc-plan-print-watermark pointer-events-none select-none" aria-hidden="true" data-testid="sc-plan-print-watermark">
            <span className="sc-plan-print-watermark-text">{watermark}</span>
          </div>
        )}
        {children}
      </div>,
      document.body,
    )}
  </div>;
}
