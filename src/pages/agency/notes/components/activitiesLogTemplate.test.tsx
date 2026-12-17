import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SubmittedNoteDetails } from "../apiTypes";
import AgencyActivitiesLogTemplate from "./activitiesLogTemplate";

vi.mock("@/contexts/VoiceRecordingContext", () => ({
  VoiceRecordingProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/VoiceInputButton", () => ({ default: () => null }));
vi.mock("@/components/ContentEditableCell", () => ({ default: () => null }));
vi.mock("@/components/ci/CiLogReview", () => ({ CiLogReview: () => null }));
vi.mock("@/pages/agency/notes/api", () => ({ useUpdateSubmittedNoteMutation: () => [vi.fn()] }));

const note = (metadata: Record<string, unknown>) =>
  ({
    id: "log-1",
    activityType: "community-inclusion",
    description: "",
    metadata: { serviceCode: "H2015", ...metadata },
    notes: [],
    status: "approved",
    submissionId: "sub-1",
    submittedAt: "2026-12-16T18:00:00Z",
    employee: { id: "e1", fullName: "Test DspOne" },
  }) as unknown as SubmittedNoteDetails;

const header = () => screen.getByText(/^Name of Individual :/).textContent;

describe("AgencyActivitiesLogTemplate individual header", () => {
  it("shows the staff-facing client code beside the client's name on weekly-log notes", () => {
    render(<AgencyActivitiesLogTemplate title="Log (:serviceCode)" submissionId="sub-1" isLoading={false} submittedNote={note({ individual: "Test ClientTwo", clientRef: "ONJWRE" })} readOnly ciProgram="ci" />);
    expect(header()).toBe("Name of Individual : Test ClientTwo (ONJWRE)");
  });

  it("does not repeat the code when the name already is the code (staff view) or add it outside weekly-log notes", () => {
    const { unmount } = render(<AgencyActivitiesLogTemplate title="Log (:serviceCode)" submissionId="sub-1" isLoading={false} submittedNote={note({ individual: "ONJWRE", clientRef: "ONJWRE" })} readOnly ciProgram="ci" />);
    expect(header()).toBe("Name of Individual : ONJWRE");
    unmount();
    render(<AgencyActivitiesLogTemplate title="Log (:serviceCode)" submissionId="sub-1" isLoading={false} submittedNote={note({ individual: "Test ClientTwo", clientRef: "ONJWRE" })} readOnly />);
    expect(header()).toBe("Name of Individual : Test ClientTwo");
  });
});
