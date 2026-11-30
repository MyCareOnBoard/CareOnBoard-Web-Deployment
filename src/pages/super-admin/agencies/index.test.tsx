import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AgenciesPage from "./index";

const mocks = vi.hoisted(() => ({ useListAllAgenciesQuery: vi.fn() }));

vi.mock("./api", () => ({ useListAllAgenciesQuery: mocks.useListAllAgenciesQuery }));

const named = [
  { id: "agency-a", name: "Atlas Care", email: "hello@atlas.test", status: "active", phone: "(201) 555-0100", createdAt: "2026-02-03T12:00:00.000Z", owner: { fullName: "Jordan Lee" } },
  { id: "agency-b", name: "Beacon Supports", email: "team@beacon.test", status: "pending", createdAt: { _seconds: 1767225600 } },
];
// 14 agencies: two pages at the default 12 per page.
const agencies = [
  ...named,
  ...Array.from({ length: 12 }, (_, index) => ({ id: `agency-${index + 1}`, name: `Agency ${index + 1}`, email: `a${index + 1}@care.test`, status: "active", createdAt: "2026-03-01T12:00:00.000Z" })),
];

function renderPage() {
  return render(<MemoryRouter><AgenciesPage /></MemoryRouter>);
}

describe("super-admin agency directory", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.useListAllAgenciesQuery.mockReturnValue({ data: { agencies }, isLoading: false });
  });

  it("opens as a table and switches to cards with the icon buttons", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Agency Directory" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Table view" })).toHaveAttribute("aria-pressed", "true");
    const table = screen.getByRole("table");
    const row = within(table).getByRole("row", { name: /Atlas Care/ });
    expect(within(row).getByText("Active")).toBeVisible();
    expect(within(row).getByText("Jordan Lee")).toBeVisible();
    expect(within(row).getByText("(201) 555-0100")).toBeVisible();
    expect(within(row).getByText("Feb 3, 2026")).toBeVisible();
    expect(within(table).getByRole("row", { name: /Beacon Supports/ })).toHaveTextContent("Not available");

    fireEvent.click(screen.getByRole("button", { name: "Card view" }));

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(localStorage.getItem("superAdmin.agencyDirectory.view")).toBe("cards");
  });

  it("reopens in the view chosen last time", () => {
    localStorage.setItem("superAdmin.agencyDirectory.view", "cards");
    renderPage();

    expect(screen.getByRole("button", { name: "Card view" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("pages through the agencies and returns to page one when the filter or page size changes", () => {
    renderPage();

    expect(screen.getByText("Showing 1 to 12 of 14 agencies")).toBeVisible();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(13);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Showing 13 to 14 of 14 agencies")).toBeVisible();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: /Pending/ }));
    expect(screen.getByText("Showing 1 to 1 of 1 agency")).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^All/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.change(screen.getByLabelText("Per page"), { target: { value: "24" } });
    expect(screen.getByText("Showing 1 to 14 of 14 agencies")).toBeVisible();
  });
});
