import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axiosClient from "@/lib/axios";
import { clearComplianceIssueInsightCache } from "@/lib/api/compliance-insights";
import { registerAppNavigate } from "@/lib/appRouterNavigate";
import { SaveClientErrorModal } from "@/pages/shared/client-management/components/SaveClientErrorModal";
import { IssueAiInsightButton } from "./IssueAiInsightButton";

vi.mock("@/lib/axios", () => ({
  default: { post: vi.fn() },
}));

describe("IssueAiInsightButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearComplianceIssueInsightCache();
    registerAppNavigate(null);
  });

  afterEach(() => {
    registerAppNavigate(null);
  });

  it("loads AI insight lazily on click, displays AI insight + How to resolve, and caches repeat opens", async () => {
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "CPR coverage expires before this shift ends.",
          recommendation: "Open Staff Management -> Documents and upload a renewed CPR certificate.",
          source: "ai",
          cached: false,
        },
      },
    });

    const issue = {
      message: "CPR: the CPR certificate on file expires before this assignment ends.",
      ruleId: "staff_cpr",
      code: "cpr_document_expired",
      severity: "mandatory" as const,
      context: "shift_assignment" as const,
      program: "ddd" as const,
    };

    render(<IssueAiInsightButton issue={issue} />);
    expect(axiosClient.post).not.toHaveBeenCalled();

    const trigger = screen.getByRole("button", { name: "AI insight: how to resolve" });
    fireEvent.click(trigger);

    expect(await screen.findByText("AI insight")).toBeInTheDocument();
    expect(screen.getByText("CPR coverage expires before this shift ends.")).toBeInTheDocument();
    expect(screen.getByText("How to resolve")).toBeInTheDocument();
    const staffLink = screen.getByRole("link", { name: "Staff Management" });
    expect(staffLink).toHaveAttribute("href", "/agency/staff-management");
    expect(staffLink.closest("p")).toHaveTextContent(
      "Open Staff Management -> Documents and upload a renewed CPR certificate.",
    );
    expect(axiosClient.post).toHaveBeenCalledTimes(1);
    expect(axiosClient.post).toHaveBeenCalledWith(
      "/notifications/compliance/findings/insight",
      expect.objectContaining({
        message: issue.message,
        ruleId: "staff_cpr",
        code: "cpr_document_expired",
        severity: "mandatory",
        context: "shift_assignment",
        program: "ddd",
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    // Close and reopen -> served immediately from client cache without another HTTP call.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText("How to resolve")).not.toBeInTheDocument());

    fireEvent.click(trigger);
    expect(await screen.findByText("How to resolve")).toBeInTheDocument();
    expect(axiosClient.post).toHaveBeenCalledTimes(1);
  });

  it("shows retry state on failure and recovers on retry", async () => {
    vi.mocked(axiosClient.post)
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            insight: "Form 485 is unsigned.",
            recommendation: "Upload the signed Form 485 on the client Documents tab.",
            source: "fallback",
          },
        },
      });

    render(
      <IssueAiInsightButton
        issue={{
          message: "Active on an unsigned Form 485.",
          ruleId: "hha_form485_record",
          code: "form485_unsigned_grace",
          context: "client_document",
          program: "hha",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    expect(await screen.findByText("Insight unavailable. Try again.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Upload the signed Form 485 on the client Documents tab.")).toBeInTheDocument();
    expect(axiosClient.post).toHaveBeenCalledTimes(2);
  });

  it("stops click propagation so opening inside clickable containers does not trigger parent handlers", () => {
    const parentClick = vi.fn();
    vi.mocked(axiosClient.post).mockImplementation(() => new Promise(() => {}));

    render(
      <div onClick={parentClick}>
        <IssueAiInsightButton
          issue={{
            message: "Staff training incomplete.",
            ruleId: "staff_training",
            context: "client_staff_assignment",
          }}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    expect(parentClick).not.toHaveBeenCalled();
  });

  it("navigates in-app via React Router when clicking a linked CareOnBoard page inside the insight", async () => {
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "Mandatory documents are missing for this staff member.",
          recommendation:
            "Go to Staff / DSP Management, select the staff member, and upload their photo ID.",
          source: "ai",
          cached: false,
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/agency/shifts"]}>
        <Routes>
          <Route
            path="/agency/shifts"
            element={
              <IssueAiInsightButton
                linkContext={{ employeeId: "dsp-123" }}
                issue={{
                  message: "Staff documents need attention: photo-id.",
                  ruleId: "staff_documents",
                  context: "shift_assignment",
                  program: "ddd",
                }}
              />
            }
          />
          <Route path="/agency/dsp-management/:dspId" element={<div>DSP Profile Page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    const link = await screen.findByRole("link", { name: "this staff member's profile" });
    expect(link).toHaveAttribute("href", "/agency/dsp-management/dsp-123");

    fireEvent.click(link);
    expect(await screen.findByText("DSP Profile Page")).toBeInTheDocument();
  });

  it("uses registered app router navigate for plain left-clicks outside a Router and preserves Cmd/Ctrl-click", async () => {
    const appNav = vi.fn();
    const onNavigate = vi.fn();
    registerAppNavigate(appNav);

    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "Permissions blocked this action.",
          recommendation: "Open Staff Management to update roles.",
          source: "ai",
          cached: false,
        },
      },
    });

    render(
      <IssueAiInsightButton
        onNavigate={onNavigate}
        issue={{
          message: "Access denied.",
          context: "action_error",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    const link = await screen.findByRole("link", { name: "Staff Management" });
    const popover = link.closest("[data-radix-popper-content-wrapper]")?.firstElementChild;
    expect(popover?.className).toContain("z-[1000000000]");

    // Ctrl-click should NOT hijack via appNav
    fireEvent.click(link, { ctrlKey: true });
    expect(appNav).not.toHaveBeenCalled();

    // Reopen and perform normal left-click -> navigates via appNav and fires onNavigate
    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    const reopenedLink = await screen.findByRole("link", { name: "Staff Management" });
    fireEvent.click(reopenedLink, { button: 0 });
    expect(appNav).toHaveBeenCalledWith("/agency/staff-management");
    expect(onNavigate).toHaveBeenCalled();
  });

  it("closes the popover when the issue changes while open so it does not flash an unavailable state", async () => {
    const onOpenChange = vi.fn();
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "First insight.",
          recommendation: "First recommendation.",
          source: "ai",
          cached: false,
        },
      },
    });

    const { rerender } = render(
      <IssueAiInsightButton
        onOpenChange={onOpenChange}
        issue={{
          message: "First error",
          context: "shift_assignment",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    expect(await screen.findByText("First insight.")).toBeInTheDocument();

    rerender(
      <IssueAiInsightButton
        onOpenChange={onOpenChange}
        issue={{
          message: "Second error",
          context: "shift_assignment",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.queryByText("Insight unavailable. Try again.")).not.toBeInTheDocument();
      expect(screen.queryByText("First insight.")).not.toBeInTheDocument();
    });
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("portals the SaveClientErrorModal insight popover inside AlertDialogContent", async () => {
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "Service address is required.",
          recommendation: "Update the service address and save again.",
          source: "ai",
          cached: false,
        },
      },
    });

    render(
      <SaveClientErrorModal
        open
        onOpenChange={vi.fn()}
        errorMessage="Missing service address."
      />,
    );

    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    const insightText = await screen.findByText("Service address is required.");
    expect(dialog.contains(insightText)).toBe(true);
  });
});
