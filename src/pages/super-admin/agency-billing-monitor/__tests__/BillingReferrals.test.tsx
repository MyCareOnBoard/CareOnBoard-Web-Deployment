import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getReferralQueue: vi.fn(),
  getAgencies: vi.fn(),
  getHistory: vi.fn(),
  fetchAgencyBillingInfo: vi.fn(),
  upsertBillingPlan: vi.fn(),
  cancelSubscription: vi.fn(),
  qualifyReferral: vi.fn(),
  releaseReferral: vi.fn(),
  voidReferral: vi.fn(),
  togglePilot: vi.fn(),
  updateConfig: vi.fn(),
  updateConfigLoading: false,
  applyCredit: vi.fn(),
  applyCreditLoading: false,
  getWallet: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock("@/pages/super-admin/agency-billing-monitor/api", () => ({
  useGetBillingMonitorAgenciesQuery: mocks.getAgencies,
  useGetBillingMonitorHistoryQuery: mocks.getHistory,
  useLazyGetAgencyBillingInfoQuery: () => [mocks.fetchAgencyBillingInfo, { isFetching: false }],
  useUpsertAgencyBillingPlanMutation: () => [mocks.upsertBillingPlan, { isLoading: false }],
  useCancelAgencySubscriptionMutation: () => [mocks.cancelSubscription, { isLoading: false }],
  useGetReferralQueueQuery: mocks.getReferralQueue,
  useQualifyReferralMutation: () => [mocks.qualifyReferral, { isLoading: false }],
  useReleaseReferralMutation: () => [mocks.releaseReferral, { isLoading: false }],
  useVoidReferralMutation: () => [mocks.voidReferral, { isLoading: false }],
  useTogglePilotAccessMutation: () => [mocks.togglePilot, { isLoading: false }],
  useUpdateReferralConfigMutation: () => [mocks.updateConfig, { isLoading: mocks.updateConfigLoading }],
  useApplyReferralCreditMutation: () => [mocks.applyCredit, { isLoading: mocks.applyCreditLoading }],
  useGetAgencyReferralWalletQuery: mocks.getWallet,
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
    info: (...args: unknown[]) => mocks.toastInfo(...args),
  },
}));

vi.mock("@/components/ui/loader", () => ({
  InlineLoader: ({ text }: { text: string }) => <div>{text}</div>,
  ButtonLoader: () => <span>...</span>,
}));

vi.mock("@/components/ui/datePicker", () => ({
  default: ({ date, placeholder }: any) => (
    <input
      readOnly
      aria-label={placeholder}
      value={date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : ""}
    />
  ),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: any) => (open ? <div role="dialog">{children}</div> : null),
  DialogContent: ({ children }: any) => <div>{children}</div>,
  DialogHeader: ({ children }: any) => <div>{children}</div>,
  DialogTitle: ({ children }: any) => <h2>{children}</h2>,
  DialogDescription: ({ children }: any) => <p>{children}</p>,
  DialogFooter: ({ children }: any) => <div>{children}</div>,
}));

vi.mock("@/components/agency/AgencyListKit", () => ({
  AgencyPagination: ({ summary, page, hasNext, onPage }: any) => (
    <div data-testid="pagination">
      <span>{summary}</span>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
      <span>Page {page}</span>
      <button disabled={!hasNext} onClick={() => onPage(page + 1)}>Next</button>
    </div>
  ),
  AgencySearchField: ({ label, placeholder, value, onChange }: any) => (
    <input
      aria-label={label}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
  AgencySegmented: () => <div />,
  agencyField: "agency-field",
  agencyOutlineButton: "outline-btn",
  agencyPrimaryButton: "primary-btn",
}));

vi.mock("@/pages/super-admin/components/adminStyles", () => ({
  adminDangerOutlineButton: "danger-btn",
}));

vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange, disabled }: any) => (
    <select
      data-value={value}
      disabled={disabled}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      {children}
    </select>
  ),
  SelectContent: ({ children }: any) => <>{children}</>,
  SelectItem: ({ value, children }: any) => <option value={value}>{children}</option>,
  SelectTrigger: ({ children }: any) => <>{children}</>,
  SelectValue: ({ placeholder }: any) => <option value="">{placeholder}</option>,
}));

import { ReferralsPanel } from "@/pages/super-admin/agency-billing-monitor/components/ReferralsPanel";
import { BillingPlanDialog } from "@/pages/super-admin/agency-billing-monitor/components/BillingPlanDialog";
import { useAgencyBillingActions } from "@/pages/super-admin/agency-billing-monitor/hooks/useAgencyBillingActions";

const mockConfig = {
  programMode: "pilot" as const,
  defaultReferrerMonths: 1,
  defaultReferredMonths: 1,
  defaultHoldDays: 30,
  annualCapMonths: 12,
  ytdTaxThresholdCents: 200000,
  defaultMonthValueCents: 10000,
};

const mockSummary = {
  total: 10,
  attributed: 3,
  pendingHold: 2,
  qualified: 1,
  rewarded: 3,
  voided: 1,
  flagged: 1,
};

const mockItems = [
  {
    id: "ref-1",
    referringAgencyId: "agency-1",
    referringAgencyName: "Sunshine Care",
    referredAgencyId: "agency-2",
    referredAgencyName: "Helping Hands",
    code: "COB-ABCD-1234",
    status: "attributed",
    attributedAt: "2026-01-15T00:00:00Z",
  },
  {
    id: "ref-2",
    referringAgencyId: "agency-3",
    referringAgencyName: "Golden Years",
    referredAgencyId: "agency-4",
    referredAgencyName: "Blue Sky",
    code: "COB-EFGH-5678",
    status: "pending_hold",
    flagged: true,
    ytdTaxAlert: true,
    attributedAt: "2026-02-01T00:00:00Z",
    releaseAt: "2099-03-03T00:00:00Z",
  },
  {
    id: "ref-3",
    referringAgencyId: "agency-5",
    referringAgencyName: "Caring Hearts",
    referredAgencyId: "agency-6",
    referredAgencyName: "Warm Light",
    code: "COB-IJKL-9012",
    status: "qualified",
    attributedAt: "2026-01-20T00:00:00Z",
  },
];

const mockAgencies = [
  { agencyId: "agency-1", agencyName: "Sunshine Care" },
  { agencyId: "agency-2", agencyName: "Helping Hands" },
];

function renderPanel(overrides: Partial<any> = {}) {
  const defaultProps = {
    agencies: mockAgencies,
    items: mockItems,
    config: mockConfig,
    summary: mockSummary,
    isLoading: false,
    isFetching: false,
    error: undefined,
    referralStatusFilter: "all",
    onReferralStatusFilterChange: vi.fn(),
    search: "",
    onSearchChange: vi.fn(),
    page: 1,
    totalPages: 1,
    onPrevPage: vi.fn(),
    onNextPage: vi.fn(),
    onApplyCredit: vi.fn(),
  };

  mocks.getWallet.mockReturnValue({ data: undefined, isFetching: false, isError: false });

  return render(<ReferralsPanel {...defaultProps} {...overrides} />);
}

describe("ReferralsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateConfigLoading = false;
    mocks.applyCreditLoading = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders summary counter labels with configurable holdDays", () => {
    renderPanel({ config: { ...mockConfig, defaultHoldDays: 45 } });
    expect(screen.getAllByText("Total").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Attributed").length).toBeGreaterThan(0);
    expect(screen.getAllByText("In 45-Day Hold").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ready to Apply").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Rewarded").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Flagged").length).toBeGreaterThan(0);
  });

  it("renders program mode pill, referral table, status pills, badges, and actions", () => {
    renderPanel();
    expect(screen.getByText("Pilot Mode")).toBeInTheDocument();
    expect(screen.getByText("COB-ABCD-1234")).toBeInTheDocument();
    expect(screen.getByText("COB-EFGH-5678")).toBeInTheDocument();
    expect(screen.getByText("COB-IJKL-9012")).toBeInTheDocument();
    expect(screen.getAllByText("Pending Hold").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Qualified").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("$2k YTD")).toBeInTheDocument();
    expect(screen.getByText("Confirm Paid")).toBeInTheDocument();
    expect(screen.getByText("Release Credit")).toBeInTheDocument();
    expect(screen.getByText("Apply Credit")).toBeInTheDocument();
    expect(screen.getAllByText("Void").length).toBe(3);
  });

  it("renders AgencySearchField with accessible label for referrals search", () => {
    const onSearchChange = vi.fn();
    renderPanel({ onSearchChange });
    const searchInput = screen.getByLabelText("Search referrals");
    fireEvent.change(searchInput, { target: { value: "Sun" } });
    expect(onSearchChange).toHaveBeenCalledWith("Sun");
  });

  it("shows loading state and error state", () => {
    const { rerender } = renderPanel({ isLoading: true, items: [], config: undefined, summary: undefined });
    expect(screen.getByText("Loading referrals...")).toBeInTheDocument();

    rerender(
      <ReferralsPanel
        agencies={mockAgencies}
        items={[]}
        isLoading={false}
        isFetching={false}
        error={new Error("fail")}
        referralStatusFilter="all"
        onReferralStatusFilterChange={vi.fn()}
        search=""
        onSearchChange={vi.fn()}
        page={1}
        totalPages={1}
        onPrevPage={vi.fn()}
        onNextPage={vi.fn()}
        onApplyCredit={vi.fn()}
      />,
    );
    expect(screen.getByText("Failed to load referrals.")).toBeInTheDocument();
  });

  it("clamps empty results pagination to 'Page 1 of 1' even when totalPages is 0", () => {
    renderPanel({ items: [], totalPages: 0 });
    expect(screen.getByText("No referrals found.")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  });

  it("calls onApplyCredit with referringAgencyId and name", () => {
    const onApplyCredit = vi.fn();
    renderPanel({ onApplyCredit });
    fireEvent.click(screen.getByText("Apply Credit"));
    expect(onApplyCredit).toHaveBeenCalledWith("agency-5", "Caring Hearts");
  });

  it("requires confirmation dialog before toggling global programMode", async () => {
    mocks.updateConfig.mockReturnValue({ unwrap: () => Promise.resolve({ success: true }) });
    renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Switch to Open to All" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Switch referral program to Open to All/i)).toBeInTheDocument();

    // Cancel closes cleanly with no API call or error toast
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.updateConfig).not.toHaveBeenCalled();
    expect(mocks.toastError).not.toHaveBeenCalled();

    // Confirm updates programMode
    fireEvent.click(screen.getByRole("button", { name: "Switch to Open to All" }));
    const confirmDialog = screen.getByRole("dialog");
    fireEvent.click(within(confirmDialog).getByRole("button", { name: "Confirm Switch" }));
    await waitFor(() => {
      expect(mocks.updateConfig).toHaveBeenCalledWith({ programMode: "open" });
      expect(mocks.toastSuccess).toHaveBeenCalledWith("Referral program set to Open to All");
    });
  });

  it("uses controlled Dialog for flagged Confirm Paid override and closes cleanly on Cancel", async () => {
    mocks.qualifyReferral.mockReturnValue({ unwrap: () => Promise.resolve({ success: true }) });
    renderPanel({
      items: [{ ...mockItems[0], flagged: true }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Confirm Paid" }));
    const dialog = screen.getByRole("dialog");
    const reasonField = within(dialog).getByLabelText("Fraud override reason");
    expect(reasonField).toHaveAttribute("maxLength", "500");
    const noteField = within(dialog).getByLabelText("Internal note (optional)");
    expect(noteField).toHaveAttribute("maxLength", "1000");

    // Cancel closes without error toast
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.toastError).not.toHaveBeenCalled();
    expect(mocks.qualifyReferral).not.toHaveBeenCalled();

    // Reopen and submit
    fireEvent.click(screen.getByRole("button", { name: "Confirm Paid" }));
    const dialog2 = screen.getByRole("dialog");
    fireEvent.change(within(dialog2).getByLabelText("Fraud override reason"), {
      target: { value: "Verified legitimate owner" },
    });
    fireEvent.change(within(dialog2).getByLabelText("Internal note (optional)"), {
      target: { value: "Checked docs" },
    });
    fireEvent.click(within(dialog2).getByRole("button", { name: "Confirm Paid" }));

    await waitFor(() => {
      expect(mocks.qualifyReferral).toHaveBeenCalledWith({
        referredAgencyId: "agency-2",
        data: { fraudOverrideReason: "Verified legitimate owner", note: "Checked docs" },
      });
      expect(mocks.toastSuccess).toHaveBeenCalledWith("Referral confirmed as paid.");
    });
  });

  it("uses controlled Dialog for force release and only toasts released when result.released > 0", async () => {
    mocks.releaseReferral.mockReturnValue({
      unwrap: () => Promise.resolve({ success: true, released: 0 }),
    });
    renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Release Credit" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/still in the 30-day hold period/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Force Release" }));

    await waitFor(() => {
      expect(mocks.releaseReferral).toHaveBeenCalledWith({
        referredAgencyId: "agency-4",
        data: { force: true },
      });
      expect(mocks.toastSuccess).not.toHaveBeenCalledWith("Referral credit released.");
      expect(mocks.toastInfo).toHaveBeenCalledWith(
        expect.stringContaining("hold period"),
      );
    });
  });

  it("uses controlled Dialog for Void and surfaces err.data.error on API failure", async () => {
    mocks.voidReferral.mockReturnValue({
      unwrap: () => Promise.reject({ data: { error: "Referral already voided" } }),
    });
    renderPanel({ items: [mockItems[0]] });

    fireEvent.click(screen.getByRole("button", { name: "Void" }));
    const dialog = screen.getByRole("dialog");
    const reasonField = within(dialog).getByLabelText("Void reason");
    expect(reasonField).toHaveAttribute("maxLength", "500");

    // Cancel closes with no error toast
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(mocks.toastError).not.toHaveBeenCalled();

    // Reopen and submit
    fireEvent.click(screen.getByRole("button", { name: "Void" }));
    const dialog2 = screen.getByRole("dialog");
    fireEvent.change(within(dialog2).getByLabelText("Void reason"), {
      target: { value: "Duplicate signup" },
    });
    fireEvent.click(within(dialog2).getByRole("button", { name: "Void Referral" }));

    await waitFor(() => {
      expect(mocks.voidReferral).toHaveBeenCalledWith({
        referredAgencyId: "agency-2",
        data: { reason: "Duplicate signup" },
      });
      expect(mocks.toastError).toHaveBeenCalledWith("Referral already voided");
    });
  });

  it("locks all action buttons on a row while a row mutation is in flight", async () => {
    let resolveQualify!: (v: unknown) => void;
    mocks.qualifyReferral.mockReturnValue({
      unwrap: () => new Promise((resolve) => { resolveQualify = resolve; }),
    });
    renderPanel({ items: [mockItems[0]] });

    const confirmBtn = screen.getByRole("button", { name: "Confirm Paid" });
    const voidBtn = screen.getByRole("button", { name: "Void" });
    fireEvent.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    expect(voidBtn).toBeDisabled();

    await act(async () => {
      resolveQualify({ success: true });
    });

    expect(confirmBtn).not.toBeDisabled();
    expect(voidBtn).not.toBeDisabled();
  });

  it("enables pilot access and disables Pilot button with alert when wallet query errors", async () => {
    mocks.togglePilot.mockReturnValue({ unwrap: () => Promise.resolve({ success: true }) });
    mocks.getWallet.mockReturnValue({ data: { pilotEnabled: false }, isFetching: false, isError: false });

    const { rerender } = renderPanel();
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "agency-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Enable Pilot" }));
    await waitFor(() => {
      expect(mocks.togglePilot).toHaveBeenCalledWith({
        agencyId: "agency-1",
        data: { enabled: true },
      });
    });

    // Wallet error disables button and shows alert
    mocks.getWallet.mockReturnValue({ data: undefined, isFetching: false, isError: true });
    rerender(
      <ReferralsPanel
        agencies={mockAgencies}
        items={mockItems}
        config={mockConfig}
        summary={mockSummary}
        isLoading={false}
        isFetching={false}
        referralStatusFilter="all"
        onReferralStatusFilterChange={vi.fn()}
        search=""
        onSearchChange={vi.fn()}
        page={1}
        totalPages={1}
        onPrevPage={vi.fn()}
        onNextPage={vi.fn()}
        onApplyCredit={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Enable Pilot" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Failed to load pilot status/i);
  });
});

describe("BillingPlanDialog referral credit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.applyCreditLoading = false;
  });

  it("sends idempotencyKey, invokes onCreditApplied, and updates formEnds", async () => {
    const setFormEnds = vi.fn();
    const onCreditApplied = vi.fn();
    mocks.getWallet.mockReturnValue({
      data: { availableMonths: 2, ytdTaxAlert: false },
    });
    mocks.applyCredit.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          success: true,
          message: "Applied 1 referral month",
          data: {
            agencyId: "agency-5",
            monthsApplied: 1,
            subscriptionEnd: "2027-02-01T00:00:00.000Z",
            availableMonthsRemaining: 1,
          },
        }),
    });

    render(
      <BillingPlanDialog
        open={true}
        onOpenChange={vi.fn()}
        agencies={[{ agencyId: "agency-5", agencyName: "Caring Hearts" }]}
        editingBillingId="agency-5"
        formAgencyId="agency-5"
        setFormAgencyId={vi.fn()}
        formPlan="Pro Plan"
        setFormPlan={vi.fn()}
        formStart={new Date("2026-01-01T00:00:00.000Z")}
        setFormStart={vi.fn()}
        formEnds={new Date("2027-01-01T00:00:00.000Z")}
        setFormEnds={setFormEnds}
        formNotify={true}
        setFormNotify={vi.fn()}
        isSaving={false}
        onSave={vi.fn()}
        onCancelPlan={vi.fn()}
        isCancelling={false}
        onCreditApplied={onCreditApplied}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply 1 referral month" }));

    await waitFor(() => {
      expect(mocks.applyCredit).toHaveBeenCalledTimes(1);
    });
    const callArg = mocks.applyCredit.mock.calls[0][0];
    expect(callArg.agencyId).toBe("agency-5");
    expect(callArg.data.months).toBe(1);
    expect(callArg.data.sendNotification).toBe(true);
    expect(typeof callArg.data.idempotencyKey).toBe("string");
    expect(callArg.data.idempotencyKey.length).toBeGreaterThan(0);
    expect(setFormEnds).toHaveBeenCalledWith(new Date("2027-02-01T00:00:00.000Z"));
    expect(onCreditApplied).toHaveBeenCalledWith("agency-5", "2027-02-01T00:00:00.000Z");
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Applied 1 referral month");
  });

  it("disables Add Plan, Cancel Plan, and Agency select while credit is applying", () => {
    mocks.applyCreditLoading = true;
    mocks.getWallet.mockReturnValue({
      data: { availableMonths: 1, ytdTaxAlert: false },
    });

    render(
      <BillingPlanDialog
        open={true}
        onOpenChange={vi.fn()}
        agencies={[{ agencyId: "agency-5", agencyName: "Caring Hearts" }]}
        editingBillingId="agency-5"
        formAgencyId="agency-5"
        setFormAgencyId={vi.fn()}
        formPlan="Pro Plan"
        setFormPlan={vi.fn()}
        formStart={null}
        setFormStart={vi.fn()}
        formEnds={null}
        setFormEnds={vi.fn()}
        formNotify={true}
        setFormNotify={vi.fn()}
        isSaving={false}
        onSave={vi.fn()}
        onCancelPlan={vi.fn()}
        isCancelling={false}
      />,
    );

    expect(screen.getByRole("button", { name: "Add Plan" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel Plan" })).toBeDisabled();
    const selects = screen.getAllByRole("combobox");
    expect(selects[0]).toBeDisabled();
  });

  it("surfaces backend err.data.error when applyReferralCredit fails", async () => {
    mocks.getWallet.mockReturnValue({
      data: { availableMonths: 1, ytdTaxAlert: false },
    });
    mocks.applyCredit.mockReturnValue({
      unwrap: () => Promise.reject({ data: { error: "Insufficient available months" } }),
    });

    render(
      <BillingPlanDialog
        open={true}
        onOpenChange={vi.fn()}
        agencies={[{ agencyId: "agency-5", agencyName: "Caring Hearts" }]}
        editingBillingId="agency-5"
        formAgencyId="agency-5"
        setFormAgencyId={vi.fn()}
        formPlan="Pro Plan"
        setFormPlan={vi.fn()}
        formStart={null}
        setFormStart={vi.fn()}
        formEnds={null}
        setFormEnds={vi.fn()}
        formNotify={false}
        setFormNotify={vi.fn()}
        isSaving={false}
        onSave={vi.fn()}
        onCancelPlan={vi.fn()}
        isCancelling={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply 1 referral month" }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith("Insufficient available months");
    });
  });
});

describe("useAgencyBillingActions Apply Credit off-page fallback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches agency billing info via lazy query when agency is not in current Monitor page", async () => {
    mocks.fetchAgencyBillingInfo.mockReturnValue({
      unwrap: () =>
        Promise.resolve({
          agencyId: "agency-page-2",
          agencyName: "Page Two Care",
          plan: "pro",
          subscriptionStart: "2026-01-01T00:00:00.000Z",
          subscriptionEnd: "2026-12-31T00:00:00.000Z",
          status: "active",
          sendNotification: true,
        }),
    });

    const { result } = renderHook(() =>
      useAgencyBillingActions({
        agencies: [{ agencyId: "agency-1", agencyName: "Sunshine Care" }],
        statusTab: "active",
        refetchAgencies: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.openEdit("agency-page-2", "Page Two Care");
    });

    expect(mocks.fetchAgencyBillingInfo).toHaveBeenCalledWith({ agencyId: "agency-page-2" });
    expect(result.current.isBillingDialogOpen).toBe(true);
    expect(result.current.editingBillingId).toBe("agency-page-2");
    expect(result.current.formAgencyId).toBe("agency-page-2");
    expect(result.current.fallbackAgency?.agencyName).toBe("Page Two Care");
  });

  it("toasts error and does not open dialog when off-page billing fetch fails", async () => {
    mocks.fetchAgencyBillingInfo.mockReturnValue({
      unwrap: () => Promise.reject({ data: { error: "Agency not found" } }),
    });

    const { result } = renderHook(() =>
      useAgencyBillingActions({
        agencies: [],
        statusTab: "active",
        refetchAgencies: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.openEdit("missing-agency");
    });

    expect(result.current.isBillingDialogOpen).toBe(false);
    expect(mocks.toastError).toHaveBeenCalledWith("Agency not found");
  });

  it("updates billingOverrides and formEnds via handleCreditApplied", () => {
    const { result } = renderHook(() =>
      useAgencyBillingActions({
        agencies: [{ agencyId: "agency-1", agencyName: "Sunshine Care" }],
        statusTab: "active",
        refetchAgencies: vi.fn(),
      }),
    );

    act(() => {
      result.current.handleCreditApplied("agency-1", "2027-03-01T00:00:00.000Z");
    });

    expect(result.current.billingOverrides["agency-1"]?.subscriptionEnd).toBe("2027-03-01T00:00:00.000Z");
    expect(result.current.formEnds?.toISOString()).toBe("2027-03-01T00:00:00.000Z");
  });
});
