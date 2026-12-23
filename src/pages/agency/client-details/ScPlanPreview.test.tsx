import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ScPlanPreview, { ScPlanDraftWatermark } from "./ScPlanPreview";

it("renders non-interactive screen and print DRAFT watermarks", () => {
  render(
    <ScPlanPreview onSave={vi.fn()} saveDisabled={false} downloadDisabled={false} busy={false} dirty={false}>
      <article className="relative" aria-label="Sample draft preview">
        <ScPlanDraftWatermark />
        <p>Plan body content</p>
      </article>
    </ScPlanPreview>,
  );

  const liveArticle = screen.getByRole("article", { name: "Sample draft preview" });
  const screenWatermark = within(liveArticle).getByTestId("sc-plan-draft-watermark");
  expect(screenWatermark).toHaveAttribute("aria-hidden", "true");
  expect(screenWatermark).toHaveClass("sc-plan-screen-watermark", "pointer-events-none", "select-none");
  const pattern = screenWatermark.querySelector("pattern");
  const rect = screenWatermark.querySelector("rect");
  expect(pattern?.id).toMatch(/^sc-plan-draft-[A-Za-z0-9_-]+$/);
  expect(rect?.getAttribute("fill")).toBe(`url(#${pattern?.id})`);
  expect(screenWatermark).toHaveTextContent("DRAFT");
  const svgText = screenWatermark.querySelector("text");
  expect(svgText).toHaveClass("sc-plan-screen-watermark-text");
  expect(svgText).not.toHaveAttribute("style");

  const printPortal = document.querySelector(".sc-plan-print");
  expect(printPortal).not.toBeNull();
  const printWatermark = printPortal?.querySelector('[data-testid="sc-plan-print-watermark"]');
  expect(printWatermark).toHaveAttribute("aria-hidden", "true");
  expect(printWatermark).toHaveClass("sc-plan-print-watermark", "pointer-events-none", "select-none");
  expect(printWatermark).toHaveTextContent("DRAFT");
});

it("keeps fixed multi-page print watermark and exact color rules in sc-plan-print.css", () => {
  const css = readFileSync(resolve(process.cwd(), "src/pages/agency/client-details/sc-plan-print.css"), "utf8");
  expect(css).toContain(".sc-plan-screen-watermark-text");
  expect(css).toContain("fill: rgba(185, 28, 28, 0.14);");
  expect(css).toContain(".sc-plan-print .sc-plan-screen-watermark { display: none !important; }");
  expect(css).toContain(".sc-plan-print-watermark");
  expect(css).toContain("position: fixed;");
  expect(css).toContain("print-color-adjust: exact;");
  expect(css).toContain("-webkit-print-color-adjust: exact;");
});

it("omits the print watermark when watermark is null", () => {
  render(
    <ScPlanPreview onSave={vi.fn()} saveDisabled={false} downloadDisabled={false} busy={false} dirty={false} watermark={null}>
      <article aria-label="Final plan preview">
        <p>Approved plan content</p>
      </article>
    </ScPlanPreview>,
  );

  const printPortal = document.querySelector(".sc-plan-print");
  expect(printPortal).not.toBeNull();
  expect(printPortal).toHaveTextContent("Approved plan content");
  expect(printPortal?.querySelector('[data-testid="sc-plan-print-watermark"]')).toBeNull();
});

it("renders custom watermark and label text in screen and print views", () => {
  render(
    <ScPlanPreview onSave={vi.fn()} saveDisabled={false} downloadDisabled={false} busy={false} dirty={false} watermark="CONFIDENTIAL">
      <article className="relative" aria-label="Custom watermark preview">
        <ScPlanDraftWatermark label="CONFIDENTIAL" />
        <p>Confidential plan body</p>
      </article>
    </ScPlanPreview>,
  );

  const liveArticle = screen.getByRole("article", { name: "Custom watermark preview" });
  expect(within(liveArticle).getByTestId("sc-plan-draft-watermark")).toHaveTextContent("CONFIDENTIAL");

  const printPortal = document.querySelector(".sc-plan-print");
  expect(printPortal?.querySelector('[data-testid="sc-plan-print-watermark"]')).toHaveTextContent("CONFIDENTIAL");
});
