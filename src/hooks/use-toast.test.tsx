import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import axiosClient from "@/lib/axios";
import { clearComplianceIssueInsightCache } from "@/lib/api/compliance-insights";
import { registerAppNavigate } from "@/lib/appRouterNavigate";

const { errorMock, successMock, warningMock, dismissMock, getStateMock } = vi.hoisted(() => ({
  errorMock: vi.fn(),
  successMock: vi.fn(),
  warningMock: vi.fn(),
  dismissMock: vi.fn(),
  getStateMock: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: errorMock,
    success: successMock,
    info: vi.fn(),
    warning: warningMock,
    dismiss: dismissMock,
  }),
}));

vi.mock("@/lib/axios", () => ({
  default: { post: vi.fn() },
}));

vi.mock("@/store/redux/store", () => ({
  store: {
    getState: getStateMock,
  },
}));

import { useToast } from "./use-toast";

describe("useToast action-error AI insight button", () => {
  beforeEach(() => {
    errorMock.mockReset();
    successMock.mockReset();
    warningMock.mockReset();
    dismissMock.mockReset();
    getStateMock.mockReset();
    vi.mocked(axiosClient.post).mockReset();
    clearComplianceIssueInsightCache();
    registerAppNavigate(null);
  });

  afterEach(() => {
    registerAppNavigate(null);
  });

  it("attaches an inline AI insight button to destructive action-error toasts for agency users", () => {
    getStateMock.mockReturnValue({ auth: { user: { userType: "agency" } } });
    const { result } = renderHook(() => useToast());

    result.current.toast({
      title: "Unable to create shift",
      description: "Staff member already has an overlapping shift from 9:00 AM to 1:00 PM.",
      variant: "destructive",
    });

    expect(errorMock).toHaveBeenCalledTimes(1);
    const [titleNode, options] = errorMock.mock.calls[0] as [ReactNode, { description?: ReactNode; duration?: number }];
    expect(options.duration).toBe(8000);
    render(
      <div>
        {titleNode}
        {options.description}
      </div>,
    );
    expect(screen.getByText(/overlapping shift/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "AI insight: how to resolve" })).toBeInTheDocument();
  });

  it("does not attach an AI insight button for employee users or non-destructive toasts", () => {
    getStateMock.mockReturnValue({ auth: { user: { userType: "employee" } } });
    const { result } = renderHook(() => useToast());

    result.current.toast({
      title: "Action failed",
      description: "Could not clock in.",
      variant: "destructive",
    });

    expect(errorMock).toHaveBeenCalledTimes(1);
    const [, empOptions] = errorMock.mock.calls[0] as [ReactNode, { description?: unknown }];
    expect(empOptions.description).toBe("Could not clock in.");

    getStateMock.mockReturnValue({ auth: { user: { userType: "agency" } } });
    result.current.toast({
      title: "Shift created",
      description: "Saved successfully.",
      variant: "success",
    });
    const [, okOptions] = successMock.mock.calls[0] as [ReactNode, { description?: unknown }];
    expect(okOptions.description).toBe("Saved successfully.");
  });

  it("dismisses the toast on insight link navigation and does not resurrect it on popover close", async () => {
    getStateMock.mockReturnValue({ auth: { user: { userType: "agency" } } });
    const appNav = vi.fn();
    registerAppNavigate(appNav);
    vi.mocked(axiosClient.post).mockResolvedValue({
      data: {
        success: true,
        data: {
          insight: "Permissions blocked this action.",
          recommendation: "Open Staff Management to grant access.",
          source: "ai",
          cached: false,
        },
      },
    });

    const { result } = renderHook(() => useToast());
    result.current.toast({
      title: "Access denied",
      description: "You do not have permission for this action.",
      variant: "destructive",
    });

    expect(errorMock).toHaveBeenCalledTimes(1);
    const [titleNode, options] = errorMock.mock.calls[0] as [
      ReactNode,
      { id: string; description?: ReactNode; duration?: number },
    ];
    render(
      <div>
        {titleNode}
        {options.description}
      </div>,
    );

    // Opening the popover pins the toast to Infinity duration (2nd errorMock call)
    fireEvent.click(screen.getByRole("button", { name: "AI insight: how to resolve" }));
    const link = await screen.findByRole("link", { name: "Staff Management" });
    expect(errorMock).toHaveBeenCalledTimes(2);
    expect(errorMock.mock.calls[1][1].duration).toBe(Infinity);

    // Clicking the link dismisses the toast, navigates via app router, and does NOT re-render with 4000ms
    fireEvent.click(link);
    expect(dismissMock).toHaveBeenCalledWith(options.id);
    expect(appNav).toHaveBeenCalledWith("/agency/staff-management");
    expect(errorMock).toHaveBeenCalledTimes(2);
  });
});
