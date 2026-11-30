import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AgenciesPage from "./index";

const mocks = vi.hoisted(() => ({ useListAllAgenciesQuery: vi.fn() }));

vi.mock("./api", () => ({ useListAllAgenciesQuery: mocks.useListAllAgenciesQuery }));

const agencies = [
  { id: "agency-a", name: "Atlas Care", email: "hello@atlas.test", status: "active", phone: "(201) 555-0100", createdAt: "2026-02-03T12:00:00.000Z", owner: { fullName: "Jordan Lee" } },
  { id: "agency-b", name: "Beacon Supports", email: "team@beacon.test", status: "pending", createdAt: { _seconds: 1767225600 } },
];

function renderPage() {
  return render(<MemoryRouter><AgenciesPage /></MemoryRouter>);
}

describe("super-admin agency directory", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.useListAllAgenciesQuery.mockReturnValue({ data: { agencies }, isLoading: false });
  });

  it("shows cards first and switches to a table of the same agencies", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Agency Directory" })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Table" }));

    const table = screen.getByRole("table");
    const row = within(table).getByRole("row", { name: /Atlas Care/ });
    expect(within(row).getByText("Active")).toBeVisible();
    expect(within(row).getByText("Jordan Lee")).toBeVisible();
    expect(within(row).getByText("(201) 555-0100")).toBeVisible();
    expect(within(row).getByText("Feb 3, 2026")).toBeVisible();
    expect(within(table).getByRole("row", { name: /Beacon Supports/ })).toHaveTextContent("Not available");
    expect(screen.getByText("Showing 2 agencies")).toBeVisible();
  });

  it("reopens in the view chosen last time and keeps the filters working", () => {
    localStorage.setItem("superAdmin.agencyDirectory.view", "table");
    renderPage();

    expect(screen.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Pending/ }));

    const table = screen.getByRole("table");
    expect(within(table).queryByText("Atlas Care")).not.toBeInTheDocument();
    expect(within(table).getByText("Beacon Supports")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Cards" }));
    expect(localStorage.getItem("superAdmin.agencyDirectory.view")).toBe("cards");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
