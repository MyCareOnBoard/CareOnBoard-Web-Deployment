import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { DocumentType, SubmissionStatus, type GoalDocument } from "@/lib/api/goals-and-documents";

const approveGoals = vi.fn().mockResolvedValue({ version: 1 });
vi.mock("@/lib/api/ci-tracker", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/ci-tracker")>();
  return { ...actual, ciApi: { ...actual.ciApi, approveGoals: (...args: unknown[]) => approveGoals(...args) } };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { CiGoalApproval } from "./CiGoalApproval";

const doc = (documentType: DocumentType, over: Partial<GoalDocument> = {}): GoalDocument => ({
  id: "g1", agencyId: "a", clientId: "c1", documentType, status: SubmissionStatus.SUBMITTED,
  metadata: {} as never, createdBy: "u", createdAt: "2026-11-02T00:00:00Z", updatedAt: "2026-11-02T00:00:00Z", ...over,
});

describe("CiGoalApproval", () => {
  it.each([
    DocumentType.COMMUNITY_INCLUSION_INDIVIDUALIZED_GOALS,
    DocumentType.DAY_HABILITATION_INDIVIDUALIZED_GOALS,
    DocumentType.PREVOCATIONAL_TRAINING_INDIVIDUALIZED_GOALS,
  ])("lets the office approve %s", async (type) => {
    approveGoals.mockClear();
    const onApproved = vi.fn();
    render(<CiGoalApproval document={doc(type)} onApproved={onApproved} />);
    fireEvent.click(screen.getByRole("button", { name: "Review done, approve goals" }));
    await waitFor(() => expect(onApproved).toHaveBeenCalled());
    expect(approveGoals).toHaveBeenCalledWith("g1");
    expect(toast.success).toHaveBeenCalledWith("Goals approved (version 1). Staff can now link log rows to them.");
  });

  it("shows an error toast and re-enables the button when approval fails", async () => {
    let rejectApprove!: (reason: unknown) => void;
    approveGoals.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectApprove = reject; }));
    const onApproved = vi.fn();
    render(<CiGoalApproval document={doc(DocumentType.PREVOCATIONAL_TRAINING_INDIVIDUALIZED_GOALS)} onApproved={onApproved} />);
    const button = screen.getByRole("button", { name: "Review done, approve goals" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    rejectApprove({ response: { status: 422, data: { message: "Add at least one goal before approving." } } });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Add at least one goal before approving."));
    expect(onApproved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Review done, approve goals" })).toBeEnabled();
  });

  it("shows approved prevocational goals with their version", () => {
    render(<CiGoalApproval document={doc(DocumentType.PREVOCATIONAL_TRAINING_INDIVIDUALIZED_GOALS, { approval: { status: "approved", version: 2 } })} onApproved={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Approved goals, version 2.");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each([
    DocumentType.DAY_HABILITATION_SERVICES,
    DocumentType.PREVOCATIONAL_TRAINING_SERVICES,
  ])("renders nothing for %s without goal approval", (type) => {
    const { container } = render(<CiGoalApproval document={doc(type)} onApproved={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
