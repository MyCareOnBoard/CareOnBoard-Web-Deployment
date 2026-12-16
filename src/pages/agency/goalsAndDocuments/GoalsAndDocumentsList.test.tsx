import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentType, SubmissionStatus, type GoalDocument } from "@/lib/api/goals-and-documents";
import GoalsAndDocumentsList from "./GoalsAndDocumentsList";

const getAllGoalDocumentsQuery = vi.fn();

vi.mock("@/utils/auth", () => ({
  useAuth: () => ({ user: { agencyId: "agency-1" } }),
}));

vi.mock("./api", () => ({
  useGetAllGoalDocumentsQuery: (...args: unknown[]) => getAllGoalDocumentsQuery(...args),
}));

const goalDoc = (over: Partial<GoalDocument>): GoalDocument => ({
  id: "doc-1",
  agencyId: "agency-1",
  clientId: "c1",
  documentType: DocumentType.PREVOCATIONAL_TRAINING_INDIVIDUALIZED_GOALS,
  status: SubmissionStatus.SUBMITTED,
  metadata: { name: "Ada Lovelace" } as never,
  createdBy: "u1",
  createdAt: "2026-11-02T00:00:00Z",
  updatedAt: "2026-11-02T00:00:00Z",
  submittedAt: "2026-11-10T00:00:00Z",
  ...over,
});

describe("GoalsAndDocumentsList", () => {
  beforeEach(() => {
    getAllGoalDocumentsQuery.mockReset();
  });

  it("shows 'Needs approval' for submitted unapproved prevocational individualized goals", () => {
    getAllGoalDocumentsQuery.mockReturnValue({
      data: { documents: [goalDoc({ id: "p-unapproved" })] },
      isLoading: false,
      error: undefined,
    });

    render(<GoalsAndDocumentsList />);

    expect(screen.getByText("Prevocational Training - Individualized Goals")).toBeInTheDocument();
    expect(screen.getByText("Needs approval")).toBeInTheDocument();
    expect(screen.queryByText(/Goals approved/)).not.toBeInTheDocument();
  });

  it("shows 'Goals approved (vN)' for approved prevocational individualized goals", () => {
    getAllGoalDocumentsQuery.mockReturnValue({
      data: {
        documents: [
          goalDoc({
            id: "p-approved",
            approval: { status: "approved", version: 3 },
          }),
        ],
      },
      isLoading: false,
      error: undefined,
    });

    render(<GoalsAndDocumentsList />);

    expect(screen.getByText("Goals approved (v3)")).toBeInTheDocument();
    expect(screen.queryByText("Needs approval")).not.toBeInTheDocument();
  });

  it("shows no approval badge for draft prevocational individualized goals", () => {
    getAllGoalDocumentsQuery.mockReturnValue({
      data: {
        documents: [
          goalDoc({
            id: "p-draft",
            status: SubmissionStatus.DRAFT,
            submittedAt: undefined,
          }),
        ],
      },
      isLoading: false,
      error: undefined,
    });

    render(<GoalsAndDocumentsList />);

    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.queryByText("Needs approval")).not.toBeInTheDocument();
    expect(screen.queryByText(/Goals approved/)).not.toBeInTheDocument();
  });

  it("shows no approval badge for submitted prevocational training services", () => {
    getAllGoalDocumentsQuery.mockReturnValue({
      data: {
        documents: [
          goalDoc({
            id: "p-services",
            documentType: DocumentType.PREVOCATIONAL_TRAINING_SERVICES,
          }),
        ],
      },
      isLoading: false,
      error: undefined,
    });

    render(<GoalsAndDocumentsList />);

    expect(screen.getByText("Prevocational Training Services")).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
    expect(screen.queryByText("Needs approval")).not.toBeInTheDocument();
    expect(screen.queryByText(/Goals approved/)).not.toBeInTheDocument();
  });
});
