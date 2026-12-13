import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router";
import { describe, expect, it, vi } from "vitest";
import AgencyNotesPage from "./index";
import { configureStore } from "@reduxjs/toolkit";
import { agencyNotesApi } from "./api";

const baseQuery = vi.hoisted(() => vi.fn(async (_args: { url: string }) => ({ data: { data: [], pagination: {} } })));
vi.mock("@/lib/baseQuery", () => ({ customBaseQuery: baseQuery }));

const workspace = vi.fn();
vi.mock("@/pages/shared/notes/NotesReviewWorkspace", () => ({
  default: (props: { ciSessionId?: string; onClearCiSession?: () => void }) => { workspace(props); return <button type="button" onClick={props.onClearCiSession}>clear</button>; },
}));
vi.mock("react-redux", () => ({ useSelector: () => undefined }));
vi.mock("@/utils/auth", () => ({ useAuth: () => ({ user: { agencyId: "agency-1" } }) }));

function Search() { return <p data-testid="search">?{useSearchParams()[0].toString()}</p>; }

describe("AgencyNotesPage", () => {
  it("passes ?ciSessionId to the workspace and clears it", () => {
    render(<MemoryRouter initialEntries={["/agency/notes?ciSessionId=o1&x=1"]}><AgencyNotesPage /><Search /></MemoryRouter>);
    expect(workspace).toHaveBeenLastCalledWith(expect.objectContaining({ ciSessionId: "o1" }));
    expect(screen.getByTestId("search")).toHaveTextContent("?ciSessionId=o1&x=1");
    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(workspace).toHaveBeenLastCalledWith(expect.objectContaining({ ciSessionId: undefined }));
    expect(screen.getByTestId("search")).toHaveTextContent("?x=1");
  });

  it("sends ciSessionId to /employees/submitted-notes", async () => {
    const store = configureStore({ reducer: { [agencyNotesApi.reducerPath]: agencyNotesApi.reducer }, middleware: (m) => m().concat(agencyNotesApi.middleware) });
    await store.dispatch(agencyNotesApi.endpoints.getAllSubmittedNotes.initiate({ agencyId: "agency-1", ciSessionId: "o1" }));
    expect(baseQuery.mock.calls[0]?.[0].url).toBe("/employees/submitted-notes?agencyId=agency-1&ciSessionId=o1");
  });
});
