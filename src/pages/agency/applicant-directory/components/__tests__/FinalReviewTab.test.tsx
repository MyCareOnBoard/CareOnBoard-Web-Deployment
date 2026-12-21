import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  FinalReviewTab,
  getSystemProfileStepTitle,
  type ReviewStepsState,
} from "../FinalReviewTab";

const baseReviewSteps: ReviewStepsState = {
  documentsValid: { confirmed: false },
  backgroundCheck: { confirmed: false },
  drugTest: { confirmed: false },
  fingerprint: { confirmed: false },
  trainings: { confirmed: false },
  systemProfile: { confirmed: false },
  orientation: { confirmed: false },
};

describe("FinalReviewTab", () => {
  it.each([
    {
      label: "omitted applicantType (defaults to DDD)",
      props: {},
      expectedTitle: "Create applicant profile in DDD's provider system (PCS/SAMS)",
    },
    {
      label: 'applicantType="dsp"',
      props: { applicantType: "dsp" },
      expectedTitle: "Create applicant profile in DDD's provider system (PCS/SAMS)",
    },
    {
      label: 'applicantType="hha"',
      props: { applicantType: "hha" },
      expectedTitle: "Create applicant profile in HHA provider system (HHAeXchange)",
    },
    {
      label: 'applicantType="support_coordinator"',
      props: { applicantType: "support_coordinator" },
      expectedTitle: "Create applicant profile in DDD Support Coordination system (iRecord)",
    },
    {
      label: 'role="hha" fallback',
      props: { role: "hha" },
      expectedTitle: "Create applicant profile in HHA provider system (HHAeXchange)",
    },
  ])("renders the expected systemProfile step title for $label", ({ props, expectedTitle }) => {
    expect(getSystemProfileStepTitle(props)).toBe(expectedTitle);

    render(
      <FinalReviewTab
        reviewSteps={baseReviewSteps}
        onConfirm={vi.fn()}
        onReject={vi.fn()}
        actionLoading={null}
        {...props}
      />,
    );

    expect(screen.getByText(expectedTitle)).toBeInTheDocument();
    expect(screen.queryByText(/DDDS/)).not.toBeInTheDocument();
  });

  it("preserves the other six review step titles unchanged", () => {
    render(
      <FinalReviewTab
        reviewSteps={baseReviewSteps}
        onConfirm={vi.fn()}
        onReject={vi.fn()}
        actionLoading={null}
        applicantType="hha"
      />,
    );

    expect(screen.getByText("All documents complete & valid")).toBeInTheDocument();
    expect(screen.getByText("Background Check Cleared")).toBeInTheDocument();
    expect(screen.getByText("Drug test received and Cleared")).toBeInTheDocument();
    expect(screen.getByText("Fingerprint results received & compliant")).toBeInTheDocument();
    expect(screen.getByText("Mandatory trainings completed")).toBeInTheDocument();
    expect(screen.getByText("Schedule Orientation Date")).toBeInTheDocument();
  });
});
