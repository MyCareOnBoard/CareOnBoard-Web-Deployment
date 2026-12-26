import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReactReduxContext } from "react-redux";
import { MemoryRouter, useLocation } from "react-router";
import { UserType } from "@/utils/auth/types";
import { canAccessAgencyReferrals, AGENCY_REFERRAL_ACCESS_SCOPES } from "@/lib/agency/agency-billing-permissions";

// Unmock react-router so MemoryRouter + useSearchParams work in AgencySettingsPage hydration tests
vi.unmock("react-router");

// Prevent Firebase init from throwing in environments without a local .env
vi.mock("@/lib/firebase", () => ({
  auth: {},
  db: {},
  storage: {},
  default: {},
}));

// Mock auth for AgencySettingsPage hydration tests
let mockAuthUser: any = null;
vi.mock("@/utils/auth", () => ({
  useAuth: () => ({ user: mockAuthUser, refreshProfile: vi.fn() }),
}));

// Mock sibling tabs for AgencySettingsPage hydration tests
vi.mock("../components/AccountTab", () => ({ default: () => <div>Account tab</div> }));
vi.mock("../components/SettingsTabSkeleton", () => ({ default: () => <div>Loading skeleton</div> }));

// Mock the RTK Query hooks
const mockSummary = vi.fn();
const mockRotate = vi.fn();
vi.mock("@/lib/api/agency-referrals", () => ({
  useGetAgencyReferralSummaryQuery: () => mockSummary(),
  useRotateAgencyReferralCodeMutation: () => [mockRotate, { isLoading: false }],
  agencyReferralsApi: {
    reducerPath: "agencyReferralsApi",
    reducer: (state = {}) => state,
    middleware: () => (next: (action: unknown) => unknown) => (action: unknown) => next(action),
    util: { resetApiState: () => ({ type: "agencyReferralsApi/resetApiState" }) },
  },
}));

// Mock sonner toast
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

// Mock clipboard
Object.defineProperty(navigator, "clipboard", {
  value: { writeText: vi.fn().mockResolvedValue(undefined) },
  writable: true,
  configurable: true,
});

import ReferralsTab from "../components/ReferralsTab";
import AgencySettingsPage from "../index";

const fullSummary = {
  success: true,
  enabled: true,
  programMode: "pilot" as const,
  code: "COB-ABCD-EFGH",
  shareUrl: "https://careonboard.example.com/r/COB-ABCD-EFGH",
  config: { referrerMonths: 1, referredMonths: 1, holdDays: 30, annualCapMonths: 6 },
  wallet: {
    agencyId: "agency-1",
    pilotEnabled: true,
    activeCode: "COB-ABCD-EFGH",
    pendingMonths: 1,
    availableMonths: 2,
    appliedMonths: 3,
    lifetimeEarnedMonths: 5,
    ytdYear: 2026,
    ytdEarnedMonths: 2,
    ytdCreditValueCents: 6000,
    annualCapMonths: 6,
    annualCapRemainingMonths: 4,
    referralsCount: { total: 3, pending: 1, qualified: 1, voided: 0 },
  },
  referrals: [
    {
      referredAgencyId: "agency-2",
      referredAgencyName: "Sunshine Care LLC",
      status: "qualified" as const,
      rewardMonths: 1,
      createdAt: "2026-01-15T10:00:00Z",
      paidConfirmedAt: "2026-02-15T10:00:00Z",
      releaseAt: "2026-03-15T10:00:00Z",
      qualifiedAt: "2026-03-15T10:00:00Z",
    },
    {
      referredAgencyId: "agency-3",
      referredAgencyName: "Helping Hands Inc",
      status: "pending_hold" as const,
      rewardMonths: 1,
      createdAt: "2026-03-01T10:00:00Z",
    },
  ],
};

const emptySummary = {
  ...fullSummary,
  wallet: null,
  referrals: [],
};

const fakeReduxContextValue = {
  store: {
    dispatch: vi.fn(),
    getState: () => ({}),
    subscribe: () => () => {},
  },
  subscription: {
    addNestedSub: () => () => {},
    notifyNestedSubs: () => {},
    handleChangeWrapper: () => {},
    isSubscribed: () => false,
    trySubscribe: () => {},
    tryUnsubscribe: () => {},
    getListeners: () => ({ clear: () => {}, notify: () => {}, get: () => [], subscribe: () => () => {} }),
  },
} as any;

const LocationProbe = () => <output data-testid="location-search">{useLocation().search}</output>;

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthUser = null;
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("canAccessAgencyReferrals", () => {
  it("freezes the five access scopes", () => {
    expect(AGENCY_REFERRAL_ACCESS_SCOPES).toEqual([
      "Billing Overview",
      "Claims Management",
      "Payroll Management",
      "Expenses Management",
      "EVV Management",
    ]);
  });

  it("allows agency owners regardless of access list", () => {
    expect(canAccessAgencyReferrals(UserType.AGENCY, [])).toBe(true);
    expect(canAccessAgencyReferrals(UserType.AGENCY, ["Billing Overview"])).toBe(true);
  });

  it("allows agency staff with any qualifying scope", () => {
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Billing Overview"])).toBe(true);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Claims Management"])).toBe(true);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Payroll Management"])).toBe(true);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Expenses Management"])).toBe(true);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["EVV Management"])).toBe(true);
  });

  it("denies agency staff without a qualifying scope", () => {
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, [])).toBe(false);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Claims View"])).toBe(false);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["Payroll View"])).toBe(false);
    expect(canAccessAgencyReferrals(UserType.AGENCY_STAFF, ["EVV View"])).toBe(false);
  });

  it("denies non-agency user types", () => {
    expect(canAccessAgencyReferrals(UserType.EMPLOYEE, ["Billing Overview"])).toBe(false);
    expect(canAccessAgencyReferrals(UserType.SUPER_ADMIN, ["Billing Overview"])).toBe(false);
    expect(canAccessAgencyReferrals(UserType.FAMILY_MEMBER, [])).toBe(false);
  });

  it("handles undefined userType", () => {
    expect(canAccessAgencyReferrals(undefined, [])).toBe(false);
    expect(canAccessAgencyReferrals(undefined, ["Billing Overview"])).toBe(false);
  });
});

describe("ReferralsTab", () => {
  it("shows loading state", () => {
    mockSummary.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows error state with dark-mode text class on failure", () => {
    mockSummary.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    render(<ReferralsTab isAgencyOwner={true} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Referral summary could not be loaded.");
    expect(alert.className).toContain("dark:text-[#f8a1a1]");
  });

  it("renders a clear not-enabled state when summary.enabled is false", () => {
    mockSummary.mockReturnValue({
      data: { ...fullSummary, enabled: false },
      isLoading: false,
      isError: false,
    });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Referral program")).toBeInTheDocument();
    expect(screen.getByText(/not currently enabled/i)).toBeInTheDocument();
    expect(screen.queryByText("COB-ABCD-EFGH")).not.toBeInTheDocument();
  });

  it("renders code pill, hides Phase 2 share link row, and renders configurable holdDays and asymmetric reward copy", () => {
    mockSummary.mockReturnValue({
      data: {
        ...fullSummary,
        config: { referrerMonths: 2, referredMonths: 1, holdDays: 45, annualCapMonths: 8 },
      },
      isLoading: false,
      isError: false,
    });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("COB-ABCD-EFGH")).toBeInTheDocument();
    expect(screen.queryByText("https://careonboard.example.com/r/COB-ABCD-EFGH")).not.toBeInTheDocument();
    expect(screen.queryByText("Share link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Copy link/ })).not.toBeInTheDocument();
    expect(screen.getByText(/45-day paid hold/)).toBeInTheDocument();
    expect(screen.getByText(/you get 2 free months and they get 1 free month/i)).toBeInTheDocument();
    expect(screen.getByText("Pending 45-day hold")).toBeInTheDocument();
    expect(screen.getByText(/up to 8 free months per year/)).toBeInTheDocument();
  });

  it("renders symmetric reward copy when referrerMonths equals referredMonths", () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText(/you each get 1 free month/i)).toBeInTheDocument();
  });

  it("renders credit balance KPI tiles and annual cap indicator", () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Available credits")).toBeInTheDocument();
    expect(screen.getByText("2 mo")).toBeInTheDocument();
    expect(screen.getByText("Pending 30-day hold")).toBeInTheDocument();
    expect(screen.getByText("1 mo")).toBeInTheDocument();
    expect(screen.getByText("Applied to subscription")).toBeInTheDocument();
    expect(screen.getByText("3 mo")).toBeInTheDocument();
    expect(screen.getByText(/2 of 6 free months used in 2026/)).toBeInTheDocument();
  });

  it("renders referred agencies table with status pills", () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Sunshine Care LLC")).toBeInTheDocument();
    expect(screen.getByText("Helping Hands Inc")).toBeInTheDocument();
    expect(screen.getByText("Qualified")).toBeInTheDocument();
    expect(screen.getByText("Pending hold")).toBeInTheDocument();
    expect(screen.getAllByText("1 free month").length).toBe(2);
  });

  it("renders empty state when no referrals", () => {
    mockSummary.mockReturnValue({ data: emptySummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("No referrals yet. Share your code to start earning free months.")).toBeInTheDocument();
  });

  it("renders program terms disclosure", () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Program terms")).toBeInTheDocument();
    expect(screen.getByText(/no cash value/)).toBeInTheDocument();
    expect(screen.getByText(/independent of client care coordination or patient referrals/)).toBeInTheDocument();
  });

  it("copies code to clipboard with shrink-0 button and shows toast", async () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    const user = userEvent.setup();
    render(<ReferralsTab isAgencyOwner={true} />);
    const copyBtn = screen.getByRole("button", { name: /Copy code/ });
    expect(copyBtn.className).toContain("shrink-0");
    await user.click(copyBtn);
    await waitFor(() => {
      expect(toastSuccess).toHaveBeenCalledWith("Code copied");
    });
  });

  it("falls back to textarea + document.execCommand('copy') when navigator.clipboard fails and always removes textarea", async () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) },
      writable: true,
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      writable: true,
      configurable: true,
    });
    render(<ReferralsTab isAgencyOwner={true} />);
    fireEvent.click(screen.getByRole("button", { name: /Copy code/ }));
    await waitFor(() => {
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(toastSuccess).toHaveBeenCalledWith("Code copied");
    });
    expect(document.querySelectorAll("textarea").length).toBe(0);

    // Even when execCommand throws, textarea is cleaned up in finally
    execCommandMock.mockImplementationOnce(() => {
      throw new Error("execCommand boom");
    });
    fireEvent.click(screen.getByRole("button", { name: /Copied|Copy code/ }));
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Could not copy code");
    });
    expect(document.querySelectorAll("textarea").length).toBe(0);
  });

  it("handles invalid dates and unknown referral statuses gracefully", () => {
    mockSummary.mockReturnValue({
      data: {
        ...fullSummary,
        referrals: [
          {
            referredAgencyId: "agency-unknown",
            referredAgencyName: "Mystery Care",
            status: "manual_review" as any,
            rewardMonths: 1,
            createdAt: "not-a-valid-date",
          },
        ],
      },
      isLoading: false,
      isError: false,
    });
    render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByText("Mystery Care")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    const badge = screen.getByText("Manual Review");
    expect(badge).toBeInTheDocument();
    expect(badge.className).not.toContain("undefined");
  });

  it("prevents duplicate rotateCode calls from same-tick double-click on confirm", async () => {
    let resolveRotate!: (value: unknown) => void;
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    mockRotate.mockReturnValue({
      unwrap: () => new Promise((resolve) => { resolveRotate = resolve; }),
    });
    render(<ReferralsTab isAgencyOwner={true} />);

    const rotateBtn = screen.getByRole("button", { name: /Rotate code/ });
    fireEvent.click(rotateBtn);
    expect(screen.getByText("Click again to confirm")).toBeInTheDocument();

    // Two synchronous clicks before React re-renders / rotating flips
    fireEvent.click(rotateBtn);
    fireEvent.click(rotateBtn);
    expect(mockRotate).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRotate({ success: true, code: "COB-NEW2-XYZW", shareUrl: "" });
    });
    expect(toastSuccess).toHaveBeenCalledWith("Referral code rotated");
  });

  it("shows rotate code button for agency owner and hides for non-owner staff", () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    const { rerender } = render(<ReferralsTab isAgencyOwner={true} />);
    expect(screen.getByRole("button", { name: /Rotate code/ })).toBeInTheDocument();

    rerender(<ReferralsTab isAgencyOwner={false} />);
    expect(screen.queryByRole("button", { name: /Rotate code/ })).not.toBeInTheDocument();
  });

  it("supports Cancel button and Escape key to abort rotate confirmation", async () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    const user = userEvent.setup();
    render(<ReferralsTab isAgencyOwner={true} />);

    // Cancel via explicit Cancel button
    await user.click(screen.getByRole("button", { name: /Rotate code/ }));
    expect(screen.getByText("Click again to confirm")).toBeInTheDocument();
    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    await user.click(cancelBtn);
    expect(screen.getByRole("button", { name: /Rotate code/ })).toBeInTheDocument();
    expect(mockRotate).not.toHaveBeenCalled();

    // Cancel via Escape key
    await user.click(screen.getByRole("button", { name: /Rotate code/ }));
    expect(screen.getByText("Click again to confirm")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Rotate code/ })).toBeInTheDocument();
    expect(mockRotate).not.toHaveBeenCalled();
  });

  it("auto-resets rotate confirmation after timeout", () => {
    vi.useFakeTimers();
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    render(<ReferralsTab isAgencyOwner={true} />);

    fireEvent.click(screen.getByRole("button", { name: /Rotate code/ }));
    expect(screen.getByText("Click again to confirm")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByRole("button", { name: /Rotate code/ })).toBeInTheDocument();
  });

  it("requires confirmation before rotating code", async () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    mockRotate.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          success: true,
          code: "COB-NEW1-XYZ",
          shareUrl: "https://careonboard.example.com/r/COB-NEW1-XYZ",
        }),
    });
    const user = userEvent.setup();
    render(<ReferralsTab isAgencyOwner={true} />);
    const rotateBtn = screen.getByRole("button", { name: /Rotate code/ });
    await user.click(rotateBtn);
    expect(screen.getByText("Click again to confirm")).toBeInTheDocument();
    expect(mockRotate).not.toHaveBeenCalled();
    await user.click(rotateBtn);
    await waitFor(() => {
      expect(mockRotate).toHaveBeenCalled();
      expect(toastSuccess).toHaveBeenCalledWith("Referral code rotated");
    });
  });

  it("shows error toast when rotation fails", async () => {
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isError: false });
    mockRotate.mockReturnValue({ unwrap: () => Promise.reject(new Error("fail")) });
    const user = userEvent.setup();
    render(<ReferralsTab isAgencyOwner={true} />);
    const rotateBtn = screen.getByRole("button", { name: /Rotate code/ });
    await user.click(rotateBtn);
    await user.click(rotateBtn);
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Could not rotate referral code");
    });
  });
});

describe("AgencySettingsPage ?tab=referrals auth hydration", () => {
  it("preserves ?tab=referrals across auth hydration and activates the Referrals tab when enabled", async () => {
    // 1. Initial unhydrated render (user is null)
    mockAuthUser = null;
    mockSummary.mockReturnValue({ data: undefined, isLoading: true, isFetching: true, isError: false });

    const { rerender } = render(
      <ReactReduxContext.Provider value={fakeReduxContextValue}>
        <MemoryRouter initialEntries={["/agency/agency-settings?tab=referrals"]}>
          <AgencySettingsPage />
          <LocationProbe />
        </MemoryRouter>
      </ReactReduxContext.Provider>,
    );

    expect(screen.getByTestId("location-search")).toHaveTextContent("?tab=referrals");

    // 2. Auth hydrates while referral summary is still loading -> must NOT redirect to ?tab=account
    mockAuthUser = {
      uid: "owner-1",
      agencyId: "agency-1",
      userType: UserType.AGENCY,
      profile: { accessList: [] },
    };

    rerender(
      <ReactReduxContext.Provider value={fakeReduxContextValue}>
        <MemoryRouter initialEntries={["/agency/agency-settings?tab=referrals"]}>
          <AgencySettingsPage />
          <LocationProbe />
        </MemoryRouter>
      </ReactReduxContext.Provider>,
    );

    expect(screen.getByTestId("location-search")).toHaveTextContent("?tab=referrals");

    // 3. Summary resolves enabled: true -> Referrals tab appears and stays on ?tab=referrals
    mockSummary.mockReturnValue({ data: fullSummary, isLoading: false, isFetching: false, isError: false });

    rerender(
      <ReactReduxContext.Provider value={fakeReduxContextValue}>
        <MemoryRouter initialEntries={["/agency/agency-settings?tab=referrals"]}>
          <AgencySettingsPage />
          <LocationProbe />
        </MemoryRouter>
      </ReactReduxContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Referrals" })).toHaveAttribute("aria-selected", "true");
    });
    expect(screen.getByTestId("location-search")).toHaveTextContent("?tab=referrals");
  });

  it("redirects ?tab=referrals to ?tab=account once summary resolves enabled: false", async () => {
    mockAuthUser = {
      uid: "owner-2",
      agencyId: "agency-2",
      userType: UserType.AGENCY,
      profile: { accessList: [] },
    };
    mockSummary.mockReturnValue({
      data: { ...fullSummary, enabled: false },
      isLoading: false,
      isFetching: false,
      isError: false,
    });

    render(
      <ReactReduxContext.Provider value={fakeReduxContextValue}>
        <MemoryRouter initialEntries={["/agency/agency-settings?tab=referrals"]}>
          <AgencySettingsPage />
          <LocationProbe />
        </MemoryRouter>
      </ReactReduxContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("location-search")).toHaveTextContent("?tab=account");
    });
    expect(screen.queryByRole("tab", { name: "Referrals" })).not.toBeInTheDocument();
  });
});
