import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MovementTracker } from "./MovementTracker";
import { setLiveTrip } from "./liveTrip";
import { APP_TIME_ZONE } from "@/lib/shift-time";
import type { EligibleClient, Movement, MovementOptions } from "@/lib/api/movements";

const api = vi.hoisted(() => ({
  options: vi.fn(),
  acknowledgeNotice: vi.fn(),
  eligible: vi.fn(),
  active: vi.fn(),
  start: vi.fn(),
  get: vi.fn(),
  addPoints: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  dropOff: vi.fn(),
  end: vi.fn(),
  cancel: vi.fn(),
}));

const toastSpy = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/movements", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/movements")>("@/lib/api/movements")),
  movementsApi: api,
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }) }));
vi.mock("@/pages/userPanel/mileage/components/MileageMap", () => ({
  default: () => <div data-testid="mileage-map" />,
}));

const REFS = [
  "MSCCPJ", "ONJWRE", "NYQLI6", "KT4RZB", "P2WQDA",
  "HXM7LE", "BV9TQN", "ZRA3KC", "LQ8MWD", "TEJ5UF",
  "C7NPXG", "WD2HKS", "YF6RQA", "G3UMZT", "RKV8EB",
  "AN4JXP", "UE7CLW", "JS5DHV", "QX9BMF", "DH2TYN",
];

function makeOptions(maxClients = 12): MovementOptions {
  return {
    purposes: [
      { code: "community", label: "Community activity" },
      { code: "other", label: "Other" },
    ],
    servicesDone: [
      { code: "community_integration", label: "Community integration" },
      { code: "transportation", label: "Transportation" },
    ],
    noticeAcknowledged: true,
    limits: { maxClients, maxPointsPerBatch: 20, cancelWindowMinutes: 15 },
  };
}

function makeEligible(count: number): EligibleClient[] {
  const programs = ["Day program", "Community supports", null];
  return REFS.slice(0, count).map((clientRef, i) => ({
    clientId: `c${i + 1}`,
    clientRef,
    shiftId: `s${i + 1}`,
    sessionId: null,
    program: programs[i % 3] ? "ci" : null,
    programLabel: programs[i % 3],
    signedInAt: "2026-12-16T09:00:00Z",
  }));
}

function makeTrip(clients: Movement["clients"], patch: Partial<Movement> = {}): Movement {
  return {
    id: "m1",
    employeeId: "e1",
    status: "active",
    clients,
    sessionId: null,
    program: "ci",
    purposeCode: "community",
    purposeLabel: "Community activity",
    purposeNote: "",
    destination: { name: "Riverside Park" },
    expectedReturnAt: null,
    startedAt: new Date(Date.now() - 10 * 60000).toISOString(),
    endedAt: null,
    endedReason: null,
    lastPoint: null,
    distanceMeters: 1609.344,
    pointCount: 3,
    report: null,
    ...patch,
  };
}

function localTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: APP_TIME_ZONE });
}

function renderTracker() {
  return render(
    <MemoryRouter initialEntries={["/?trip=open"]}>
      <MovementTracker />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toastSpy.mockReset();
  api.options.mockResolvedValue(makeOptions(12));
  api.active.mockResolvedValue([]);
  api.eligible.mockResolvedValue(makeEligible(3));
});

afterEach(() => {
  act(() => setLiveTrip({ trip: null, ended: null, position: null, path: [], gpsNote: null }));
});

describe("MovementTracker Option C client lists", () => {
  describe("Start a trip", () => {
    it("renders 3 eligible clients default-expanded without expand toggle or search, supports whole-row toggle and All switch", async () => {
      renderTracker();

      expect(await screen.findByText("Nobody selected yet")).toBeInTheDocument();
      expect(screen.getByText("of 3 signed in")).toBeInTheDocument();
      expect(screen.getByText("Client MSCCPJ")).toBeInTheDocument();
      expect(screen.getByText("Client ONJWRE")).toBeInTheDocument();
      expect(screen.getByText("Client NYQLI6")).toBeInTheDocument();
      expect(screen.getByText("Day program")).toBeInTheDocument();
      expect(screen.getByText("Shift")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Choose clients|Hide list/ })).not.toBeInTheDocument();
      expect(screen.queryByPlaceholderText("Find a client ref, e.g. NYQ")).not.toBeInTheDocument();

      // Whole row click toggles switch without double-firing
      const rowSwitch = screen.getByRole("switch", { name: "Client MSCCPJ" });
      expect(rowSwitch).toHaveAttribute("aria-checked", "false");
      fireEvent.click(screen.getByText("Client MSCCPJ"));
      expect(rowSwitch).toHaveAttribute("aria-checked", "true");
      expect(screen.getByText("1 client going")).toBeInTheDocument();

      // All switch selects everyone, then clears everyone
      const allSwitch = screen.getByRole("switch", { name: "All" });
      expect(allSwitch).toHaveAttribute("aria-checked", "false");
      fireEvent.click(allSwitch);
      expect(allSwitch).toHaveAttribute("aria-checked", "true");
      expect(screen.getByText("3 clients going")).toBeInTheDocument();

      fireEvent.click(allSwitch);
      expect(allSwitch).toHaveAttribute("aria-checked", "false");
      expect(screen.getByText("Nobody selected yet")).toBeInTheDocument();
    });

    it("renders 20 clients default-collapsed with search, All up to maxClients preserving prior picks, and inline cap warning", async () => {
      api.eligible.mockResolvedValue(makeEligible(20));
      renderTracker();

      expect(await screen.findByText("of 20 signed in · limit 12")).toBeInTheDocument();
      const toggleBtn = screen.getByRole("button", { name: "Choose clients (20)" });
      expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText("Client MSCCPJ")).not.toBeInTheDocument();

      // Expand list and search with optional "client " prefix
      fireEvent.click(toggleBtn);
      expect(screen.getByRole("button", { name: "Hide list" })).toHaveAttribute("aria-expanded", "true");
      const search = screen.getByPlaceholderText("Find a client ref, e.g. NYQ");
      fireEvent.change(search, { target: { value: "client RKV8" } });
      expect(screen.getByText("Client RKV8EB")).toBeInTheDocument();
      expect(screen.queryByText("Client MSCCPJ")).not.toBeInTheDocument();

      // Pick the 15th client first so we can verify "All" keeps already-picked clients and IDs stay keyed to clientId
      const filteredSwitch = screen.getByRole("switch", { name: "Client RKV8EB" });
      const filteredSwitchId = filteredSwitch.id;
      expect(filteredSwitchId).toContain("-start-c15");
      fireEvent.click(filteredSwitch);
      expect(screen.getByText("1 client going")).toBeInTheDocument();

      // Empty search message
      fireEvent.change(search, { target: { value: "ZZZ999" } });
      expect(screen.getByText("No client matches “ZZZ999”.")).toBeInTheDocument();

      // Clear search and click "All" -> fills to 12 in list order, keeping RKV8EB (so c1..c11 + c15, skipping c12 WD2HKS)
      fireEvent.change(search, { target: { value: "" } });
      const allSwitch = screen.getByRole("switch", { name: "All" });
      fireEvent.click(allSwitch);

      expect(screen.getByText("12 clients going")).toBeInTheDocument();
      expect(screen.getByText("+8")).toBeInTheDocument();
      expect(
        screen.getByText("Selected 12, the trip limit. 8 clients stay behind — turn one off to swap."),
      ).toBeInTheDocument();
      expect(allSwitch).toHaveAttribute("aria-checked", "true");
      const rkvSwitch = screen.getByRole("switch", { name: "Client RKV8EB" });
      expect(rkvSwitch.id).toBe(filteredSwitchId);
      expect(rkvSwitch).toHaveAttribute("aria-checked", "true");

      // Unselected client at cap is NOT natively disabled, marks aria-disabled, and tapping flashes inline + role="status" warnings
      const status = screen.getByRole("status");
      expect(status).toHaveAttribute("aria-live", "polite");
      const unselected = screen.getByRole("switch", { name: "Client WD2HKS" });
      expect(unselected).not.toBeDisabled();
      expect(unselected).toHaveAttribute("aria-disabled", "true");
      expect(unselected).toHaveAttribute("aria-checked", "false");
      fireEvent.click(unselected);

      expect(unselected).toHaveAttribute("aria-checked", "false");
      expect(screen.getByText("Limit reached — turn someone off")).toBeInTheDocument();
      expect(unselected).toHaveAccessibleDescription("Limit reached — turn someone off");
      expect(status).toHaveTextContent("Trip limit is 12. Turn someone off to add Client WD2HKS.");

      // Turning someone off clears the flash, warning, and aria-disabled
      fireEvent.click(screen.getByRole("switch", { name: "Client MSCCPJ" }));
      expect(screen.getByText("11 clients going")).toBeInTheDocument();
      expect(status).toHaveTextContent("of 20 signed in · limit 12");
      expect(unselected).not.toHaveAttribute("aria-disabled");
      expect(screen.queryByText("Limit reached — turn someone off")).not.toBeInTheDocument();
      expect(allSwitch).toHaveAttribute("aria-checked", "false");

      // Selecting the 12th manually shows the cap reached subtitle; clicking All clears all
      fireEvent.click(unselected);
      expect(screen.getByText("12 clients going")).toBeInTheDocument();
      expect(screen.getByText("Trip limit reached: 12 of 20 going. Turn someone off to swap.")).toBeInTheDocument();

      fireEvent.click(allSwitch);
      expect(screen.getByText("Nobody selected yet")).toBeInTheDocument();
      expect(screen.getByText("of 20 signed in · limit 12")).toBeInTheDocument();
    });

    it("respects custom options.limits.maxClients instead of hardcoding 12", async () => {
      api.options.mockResolvedValue(makeOptions(4));
      api.eligible.mockResolvedValue(makeEligible(6));
      renderTracker();

      expect(await screen.findByText("of 6 signed in · limit 4")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Hide list" })).toHaveAttribute("aria-expanded", "true");

      fireEvent.click(screen.getByRole("switch", { name: "All" }));
      expect(screen.getByText("4 clients going")).toBeInTheDocument();
      expect(
        screen.getByText("Selected 4, the trip limit. 2 clients stay behind — turn one off to swap."),
      ).toBeInTheDocument();
    });
  });

  describe("Trip in progress", () => {
    it("places the summary card above the map, switches On trip / Dropped off tabs, and drops off down to last client", async () => {
      const earlierDrop = "2026-12-16T10:15:00Z";
      const laterDrop = "2026-12-16T10:42:00Z";
      const initialTrip = makeTrip([
        { clientId: "c1", clientRef: "MSCCPJ", shiftId: "s1", droppedOffAt: null },
        { clientId: "c2", clientRef: "ONJWRE", shiftId: "s2", droppedOffAt: laterDrop },
        { clientId: "c3", clientRef: "NYQLI6", shiftId: "s3", droppedOffAt: null },
        { clientId: "c4", clientRef: "KT4RZB", shiftId: "s4", droppedOffAt: earlierDrop },
        { clientId: "c5", clientRef: "P2WQDA", shiftId: "s5", droppedOffAt: "invalid-date" },
      ]);
      const afterDropTrip = makeTrip([
        { clientId: "c1", clientRef: "MSCCPJ", shiftId: "s1", droppedOffAt: "2026-12-16T11:05:00Z" },
        { clientId: "c2", clientRef: "ONJWRE", shiftId: "s2", droppedOffAt: laterDrop },
        { clientId: "c3", clientRef: "NYQLI6", shiftId: "s3", droppedOffAt: null },
        { clientId: "c4", clientRef: "KT4RZB", shiftId: "s4", droppedOffAt: earlierDrop },
        { clientId: "c5", clientRef: "P2WQDA", shiftId: "s5", droppedOffAt: "invalid-date" },
      ]);
      api.active.mockResolvedValue([initialTrip]);
      api.dropOff.mockResolvedValue(afterDropTrip);

      renderTracker();

      const summaryRegion = await screen.findByRole("region", { name: "Clients on this trip" });
      const map = screen.getByTestId("mileage-map");
      // Summary card comes before MileageMap in DOM order
      expect(summaryRegion.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

      expect(screen.getByText("2 on trip")).toBeInTheDocument();
      expect(screen.getByText(`3 dropped off · last at ${localTime(laterDrop)}`)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Hide drop-offs" })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("tabpanel")).toHaveAttribute("tabindex", "0");

      // On trip tab shows active clients with Drop off buttons
      const tablist = screen.getByRole("tablist", { name: "Trip clients" });
      expect(within(tablist).getByRole("tab", { name: "On trip (2)" })).toHaveAttribute("aria-selected", "true");
      expect(within(tablist).getByRole("tab", { name: "Dropped off (3)" })).toHaveAttribute("aria-selected", "false");
      expect(screen.getByRole("button", { name: "Drop off Client MSCCPJ" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Drop off Client NYQLI6" })).toBeInTheDocument();

      // Switch to Dropped off tab
      fireEvent.click(within(tablist).getByRole("tab", { name: "Dropped off (3)" }));
      expect(screen.getByText("Client ONJWRE")).toBeInTheDocument();
      expect(screen.getByText(localTime(laterDrop))).toBeInTheDocument();
      expect(screen.getByText(localTime(earlierDrop))).toBeInTheDocument();
      expect(screen.getByText("Client P2WQDA")).toBeInTheDocument();
      expect(screen.getByText("Dropped off")).toBeInTheDocument();

      // Switch back to On trip and drop off c1 -> leaves c3 as last on trip
      fireEvent.click(within(tablist).getByRole("tab", { name: "On trip (2)" }));
      fireEvent.click(screen.getByRole("button", { name: "Drop off Client MSCCPJ" }));

      await waitFor(() => expect(api.dropOff).toHaveBeenCalledWith("m1", "c1"));
      expect(await screen.findByText("1 on trip")).toBeInTheDocument();
      expect(screen.getByText("Last on trip — end the trip to finish")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Drop off Client/ })).not.toBeInTheDocument();
    });

    it("defaults collapsed for more than 6 clients and shows Nobody dropped off yet when none dropped", async () => {
      const clients = makeEligible(8).map((c) => ({
        clientId: c.clientId,
        clientRef: c.clientRef,
        shiftId: c.shiftId,
        droppedOffAt: null,
      }));
      api.active.mockResolvedValue([makeTrip(clients)]);
      renderTracker();

      expect(await screen.findByText("8 on trip")).toBeInTheDocument();
      expect(screen.getByText("Nobody dropped off yet")).toBeInTheDocument();
      const manageBtn = screen.getByRole("button", { name: "Manage drop-offs" });
      expect(manageBtn).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(manageBtn);
      expect(screen.getByPlaceholderText("Find a client ref, e.g. NYQ")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("tab", { name: "Dropped off (0)" }));
      expect(screen.getByText("Nobody dropped off yet.", { selector: "p" })).toBeInTheDocument();
    });

    it("supports keyboard arrow/Home/End tab switching with roving tabIndex", async () => {
      const clients = [
        { clientId: "c1", clientRef: "MSCCPJ", shiftId: "s1", droppedOffAt: null },
        { clientId: "c2", clientRef: "ONJWRE", shiftId: "s2", droppedOffAt: "2026-12-16T10:15:00Z" },
      ];
      api.active.mockResolvedValue([makeTrip(clients)]);
      renderTracker();

      const tablist = await screen.findByRole("tablist", { name: "Trip clients" });
      const onTab = within(tablist).getByRole("tab", { name: "On trip (1)" });
      const droppedTab = within(tablist).getByRole("tab", { name: "Dropped off (1)" });

      expect(onTab).toHaveAttribute("tabindex", "0");
      expect(droppedTab).toHaveAttribute("tabindex", "-1");

      onTab.focus();
      fireEvent.keyDown(onTab, { key: "ArrowRight" });
      expect(droppedTab).toHaveAttribute("aria-selected", "true");
      expect(droppedTab).toHaveAttribute("tabindex", "0");
      expect(onTab).toHaveAttribute("tabindex", "-1");
      expect(droppedTab).toHaveFocus();
      expect(screen.getByText("Client ONJWRE")).toBeInTheDocument();

      fireEvent.keyDown(droppedTab, { key: "ArrowLeft" });
      expect(onTab).toHaveAttribute("aria-selected", "true");
      expect(onTab).toHaveAttribute("tabindex", "0");
      expect(droppedTab).toHaveAttribute("tabindex", "-1");
      expect(onTab).toHaveFocus();

      fireEvent.keyDown(onTab, { key: "End" });
      expect(droppedTab).toHaveAttribute("aria-selected", "true");
      expect(droppedTab).toHaveFocus();

      fireEvent.keyDown(droppedTab, { key: "Home" });
      expect(onTab).toHaveAttribute("aria-selected", "true");
      expect(onTab).toHaveFocus();
      expect(screen.getByRole("tabpanel")).toHaveAttribute("tabindex", "0");
    });

    it("hides collapse toggle and stays expanded for 3 or fewer clients, and shows toggle for more than 3", async () => {
      const threeClients = makeEligible(3).map((c) => ({
        clientId: c.clientId,
        clientRef: c.clientRef,
        shiftId: c.shiftId,
        droppedOffAt: null,
      }));
      api.active.mockResolvedValueOnce([makeTrip(threeClients)]);
      const first = renderTracker();

      expect(await screen.findByText("3 on trip")).toBeInTheDocument();
      expect(screen.getByRole("tablist", { name: "Trip clients" })).toBeInTheDocument();
      expect(screen.getByRole("tabpanel")).toHaveAttribute("tabindex", "0");
      expect(screen.queryByRole("button", { name: /Manage drop-offs|Hide drop-offs/ })).not.toBeInTheDocument();
      first.unmount();

      const fourClients = makeEligible(4).map((c) => ({
        clientId: c.clientId,
        clientRef: c.clientRef,
        shiftId: c.shiftId,
        droppedOffAt: null,
      }));
      api.active.mockResolvedValueOnce([makeTrip(fourClients)]);
      renderTracker();

      expect(await screen.findByText("4 on trip")).toBeInTheDocument();
      const hideBtn = screen.getByRole("button", { name: "Hide drop-offs" });
      expect(hideBtn).toHaveAttribute("aria-expanded", "true");
      fireEvent.click(hideBtn);
      expect(screen.getByRole("button", { name: "Manage drop-offs" })).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("tabpanel")).not.toBeInTheDocument();
    });
  });

  describe("End trip", () => {
    it("starts pre-confirmed, marks unconfirmed rows Left off the report, toggles All, and blocks 0 confirmed", async () => {
      const dropIso = "2026-12-16T10:34:00Z";
      const liveTrip = makeTrip([
        { clientId: "c1", clientRef: "MSCCPJ", shiftId: "s1", droppedOffAt: null },
        { clientId: "c2", clientRef: "ONJWRE", shiftId: "s2", droppedOffAt: dropIso },
        { clientId: "c3", clientRef: "NYQLI6", shiftId: "s3", droppedOffAt: null },
      ]);
      api.active.mockResolvedValue([liveTrip]);
      api.end.mockResolvedValue({ ...liveTrip, status: "ended" });

      renderTracker();
      fireEvent.click(await screen.findByRole("button", { name: "End trip" }));

      expect(await screen.findByText("3 of 3 confirmed")).toBeInTheDocument();
      expect(screen.getByText("Everyone on the trip is confirmed")).toBeInTheDocument();
      expect(screen.getByText(`Dropped off ${localTime(dropIso)}`)).toBeInTheDocument();
      expect(screen.getAllByText("With you to the end")).toHaveLength(2);
      expect(screen.queryByRole("button", { name: /Review list|Hide list/ })).not.toBeInTheDocument();

      const allSwitch = screen.getByRole("switch", { name: "All" });
      expect(allSwitch).toHaveAttribute("aria-checked", "true");

      // Unconfirm one client
      fireEvent.click(screen.getByRole("switch", { name: "Client ONJWRE" }));
      expect(screen.getByText("2 of 3 confirmed")).toBeInTheDocument();
      expect(screen.getByText("1 left off the report")).toBeInTheDocument();
      expect(screen.getByText("Left off the report")).toBeInTheDocument();
      expect(allSwitch).toHaveAttribute("aria-checked", "false");

      // All switch ON re-confirms all, OFF clears all and shows validation error
      fireEvent.click(allSwitch);
      expect(screen.getByText("3 of 3 confirmed")).toBeInTheDocument();
      expect(allSwitch).toHaveAttribute("aria-checked", "true");

      fireEvent.click(allSwitch);
      expect(screen.getByText("0 of 3 confirmed")).toBeInTheDocument();
      expect(screen.getByText("3 left off the report")).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Confirm at least one client to end the trip.");
      expect(screen.getByRole("button", { name: "Submit and end trip" })).toBeDisabled();

      // Re-confirm one client and submit
      fireEvent.click(screen.getByRole("switch", { name: "Client MSCCPJ" }));
      expect(screen.queryByText("Confirm at least one client to end the trip.")).not.toBeInTheDocument();
      const submitBtn = screen.getByRole("button", { name: "Submit and end trip" });
      expect(submitBtn).toBeEnabled();
      fireEvent.click(submitBtn);

      await waitFor(() =>
        expect(api.end).toHaveBeenCalledWith("m1", {
          clientsConfirmed: ["c1"],
          servicesDone: [],
          notes: "",
        }),
      );
    });

    it("defaults collapsed for more than 6 clients with Review list toggle and search", async () => {
      const clients = makeEligible(8).map((c) => ({
        clientId: c.clientId,
        clientRef: c.clientRef,
        shiftId: c.shiftId,
        droppedOffAt: null,
      }));
      api.active.mockResolvedValue([makeTrip(clients)]);
      renderTracker();

      fireEvent.click(await screen.findByRole("button", { name: "End trip" }));
      expect(await screen.findByText("8 of 8 confirmed")).toBeInTheDocument();
      const reviewBtn = screen.getByRole("button", { name: "Review list (8)" });
      expect(reviewBtn).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(reviewBtn);
      expect(screen.getByRole("button", { name: "Hide list" })).toHaveAttribute("aria-expanded", "true");
      const search = screen.getByPlaceholderText("Find a client ref, e.g. NYQ");
      fireEvent.change(search, { target: { value: "ZRA" } });
      expect(screen.getByText("Client ZRA3KC")).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Client ZRA3KC" }).id).toContain("-end-c8");
      expect(screen.queryByText("Client MSCCPJ")).not.toBeInTheDocument();
    });

    it("renders Services provided as accessible toggle buttons without sr-only checkboxes and submits selected codes", async () => {
      const liveTrip = makeTrip([
        { clientId: "c1", clientRef: "MSCCPJ", shiftId: "s1", droppedOffAt: null },
      ]);
      api.active.mockResolvedValue([liveTrip]);
      api.end.mockResolvedValue({ ...liveTrip, status: "ended" });

      renderTracker();
      fireEvent.click(await screen.findByRole("button", { name: "End trip" }));

      const servicesGroup = await screen.findByRole("group", { name: "Services provided" });
      expect(servicesGroup.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);

      const communityBtn = within(servicesGroup).getByRole("button", { name: "Community integration" });
      const transportBtn = within(servicesGroup).getByRole("button", { name: "Transportation" });
      expect(communityBtn).toHaveAttribute("aria-pressed", "false");
      expect(transportBtn).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(communityBtn);
      expect(communityBtn).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(transportBtn);
      expect(transportBtn).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(communityBtn);
      expect(communityBtn).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(screen.getByRole("button", { name: "Submit and end trip" }));
      await waitFor(() =>
        expect(api.end).toHaveBeenCalledWith("m1", {
          clientsConfirmed: ["c1"],
          servicesDone: ["transportation"],
          notes: "",
        }),
      );
    });
  });
});
