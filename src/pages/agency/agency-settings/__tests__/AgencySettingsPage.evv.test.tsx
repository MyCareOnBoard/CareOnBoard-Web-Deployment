import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { UserType } from "@/utils/auth/types";
import AgencySettingsPage from "../index";

let user: any;

vi.mock("@/utils/auth", () => ({ useAuth: () => ({ user }) }));
vi.mock("../components/AccountTab", () => ({ default: () => <div>Account tab</div> }));
vi.mock("../components/AgencySettingsNav", () => ({
  default: ({ tabs }: { tabs: { id: string; label: string }[] }) => (
    <nav>{tabs.map((tab) => <button key={tab.id} type="button">{tab.label}</button>)}</nav>
  ),
}));
vi.mock("../components/SettingsTabSkeleton", () => ({ default: () => <div>Loading</div> }));
vi.mock("../components/EvvSettingsTab", () => ({ default: () => <div>EVV settings</div> }));
vi.mock("@/components/agency/AgencyShell", () => ({
  AgencyPageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock("@/pages/shared/settings", () => ({
  TabPanel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

function renderSettings(supportedClientTypes: string[] | undefined) {
  user = {
    uid: "owner-1",
    userType: UserType.AGENCY,
    profile: { accessList: [] },
    agency: supportedClientTypes === undefined ? {} : { supportedClientTypes },
  };
  return render(
    <MemoryRouter initialEntries={["/agency/agency-settings"]}>
      <AgencySettingsPage />
    </MemoryRouter>,
  );
}

describe("AgencySettingsPage Integrations tab", () => {
  it("shows Integrations when supportedClientTypes is missing", () => {
    renderSettings(undefined);
    expect(screen.getByRole("button", { name: "Integrations" })).toBeInTheDocument();
  });

  it("shows Integrations when supportedClientTypes is empty", () => {
    renderSettings([]);
    expect(screen.getByRole("button", { name: "Integrations" })).toBeInTheDocument();
  });

  it("hides Integrations for SC-only agencies", () => {
    renderSettings(["sc"]);
    expect(screen.queryByRole("button", { name: "Integrations" })).not.toBeInTheDocument();
  });
});
