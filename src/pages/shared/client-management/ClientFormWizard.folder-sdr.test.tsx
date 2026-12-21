import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { ClientFormWizard } from "./ClientFormWizard";
import { createInitialAddClientFormData } from "./types/formData";

vi.mock("./hooks/useClientSave", () => ({
  useClientSave: () => ({
    saveClient: vi.fn().mockResolvedValue({ success: true, clientId: "c1" }),
    isSaving: false,
    setErrorMessage: vi.fn(),
  }),
}));
vi.mock("@/utils/auth", () => ({
  useAuth: () => ({ user: { uid: "owner", userType: "agency", agencyId: "agency-a" } }),
}));
vi.mock("@/hooks/useEffectiveAgencyMode", () => ({
  useEffectiveAgencyMode: () => "ddd",
}));
vi.mock("@/components/AssignmentReviewRoster", () => ({
  AssignmentReviewRosterProvider: ({ children }: { children: ReactNode }) => children,
  rosterAssignmentsChanged: () => false,
  rosterAcknowledgments: () => [],
  rosterSubmissionBlocked: () => false,
}));
vi.mock("./stages/Stage1ClientIdentityAndContact", () => ({
  Stage1ClientIdentityAndContact: ({ footer }: { footer: ReactNode }) => <div>{footer}</div>,
}));
vi.mock("./stages/Stage2GuardianAndFunding", () => ({
  Stage2GuardianAndFunding: ({
    footer,
    sdrAutoStartFile,
    onSdrAutoStart,
  }: {
    footer: ReactNode;
    sdrAutoStartFile?: File;
    onSdrAutoStart?: () => void;
  }) => (
    <div>
      <output data-testid="sdr-autostart">{sdrAutoStartFile?.name ?? "none"}</output>
      <button type="button" onClick={() => onSdrAutoStart?.()}>
        Consume SDR autostart
      </button>
      {footer}
    </div>
  ),
}));
vi.mock("./stages/Stage3HealthcareAndDocuments", () => ({
  Stage3HealthcareAndDocuments: ({ footer }: { footer: ReactNode }) => <div>{footer}</div>,
}));
vi.mock("./stages/Stage4EvvAndVisitConfig", () => ({ Stage4EvvAndVisitConfig: () => null }));
vi.mock("./stages/Stage5StaffAssignmentAndRestrictions", () => ({ Stage5StaffAssignmentAndRestrictions: () => null }));
vi.mock("./stages/Stage6GoalsAndEmergency", () => ({ Stage6GoalsAndEmergency: () => null }));
vi.mock("./stages/Stage7SystemAiAndAudit", () => ({ Stage7SystemAiAndAudit: () => null }));

describe("ClientFormWizard folder SDR fallback", () => {
  it("adjusts the Stage 1 banner for SDR-only folders and passes sdrAutoStartFile once on Stage 2", () => {
    const sdrFile = new File(["%PDF"], "SDR.pdf", { type: "application/pdf" });
    const initial = createInitialAddClientFormData();
    initial.type = "ddd";

    render(
      <MemoryRouter>
        <ClientFormWizard
          initialFormData={initial}
          config={{ showAgencySelection: false, onSuccessNavigate: () => "/clients" }}
          folderImport={{ name: "Alyssa Delgado", autofillFiles: { sdr: sdrFile }, unattached: [] }}
        />
      </MemoryRouter>,
    );

    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent(/your SDR will be read automatically in step 2/i);
    expect(banner).not.toHaveTextContent(/Review the values read from them/i);

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByTestId("sdr-autostart")).toHaveTextContent("SDR.pdf");
    fireEvent.click(screen.getByRole("button", { name: "Consume SDR autostart" }));
    expect(screen.getByTestId("sdr-autostart")).toHaveTextContent("none");

    // Navigating away and back to Step 2 does not re-trigger SDR auto-start.
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("sdr-autostart")).toHaveTextContent("none");
  });
});
