import { describe, expect, it } from "vitest";
import { parseInsightPageLinks } from "./insightPageLinks";

describe("parseInsightPageLinks", () => {
  it("links Staff / DSP Management to the DSP management directory by default", () => {
    const segments = parseInsightPageLinks(
      "Go to Staff / DSP Management, select the staff member, and open their Documents tab.",
      { pathname: "/agency/shifts" },
    );

    expect(segments).toEqual([
      { type: "text", text: "Go to " },
      { type: "link", text: "Staff / DSP Management", href: "/agency/dsp-management" },
      { type: "text", text: ", select the staff member, and open their Documents tab." },
    ]);
  });

  it("collapses redundant directory selection into direct tab links when employeeId and clientId context are provided", () => {
    const staffSegments = parseInsightPageLinks(
      "Open DSP Management → select this staff member → Onboarding Gates tab. Have the staff member upload certificates from Trainings on their dashboard, then open Trainings to click Approve certificate.",
      { employeeId: "emp-42", pathname: "/agency/shifts" },
    );
    expect(staffSegments.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "this staff member's Onboarding Gates tab",
        href: "/agency/dsp-management/emp-42?tab=Onboarding%20Gates",
      },
      { type: "link", text: "Trainings", href: "/agency/trainings?employeeId=emp-42" },
    ]);
    expect(staffSegments.map((s) => s.text).join("")).not.toContain("select this staff member");

    const activitySegments = parseInsightPageLinks(
      "Open DSP Management → select this staff member → Activity tab (Documents section), click Review.",
      { employeeId: "emp-42", pathname: "/agency/shifts" },
    );
    expect(activitySegments.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "this staff member's Activity tab",
        href: "/agency/dsp-management/emp-42?tab=Activity",
      },
    ]);
    expect(activitySegments.map((s) => s.text).join("")).toBe(
      "Open this staff member's Activity tab (Documents section), click Review.",
    );

    const clientSegments = parseInsightPageLinks(
      "Open Clients → select this client → Documents tab to upload the signed Form 485, or Services tab to set CPR applicability.",
      { clientId: "client-7", pathname: "/agency/shifts" },
    );
    expect(clientSegments.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "this client's Documents tab",
        href: "/agency/clients/client-7?tab=documents",
      },
      { type: "link", text: "Services tab", href: "/agency/clients/client-7?tab=services" },
    ]);
    expect(clientSegments.map((s) => s.text).join("")).not.toContain("select this client");
  });

  it("links specific Settings and Compliance Alerts sub-screens instead of generic parent links", () => {
    const settingsSegments = parseInsightPageLinks(
      "Adjust the start date in Settings → Assignment checks or update timezone in Settings → Agency Information, or permissions in Settings → User Levels.",
      { pathname: "/agency/shifts" },
    );
    expect(settingsSegments.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "Settings → Assignment checks",
        href: "/agency/agency-settings?tab=assignmentChecks",
      },
      {
        type: "link",
        text: "Settings → Agency Information",
        href: "/agency/agency-settings?tab=agencyInfo",
      },
      {
        type: "link",
        text: "Settings → User Levels",
        href: "/agency/staff-management",
      },
    ]);

    const alertsSegments = parseInsightPageLinks(
      "Open Compliance Alerts → Shift notes (or Notes) and Compliance Alerts → Service authorizations.",
      { pathname: "/agency/shifts" },
    );
    expect(alertsSegments.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "Compliance Alerts → Shift notes",
        href: "/agency/compliance-alerts?section=shifts&source=shift_notes",
      },
      {
        type: "link",
        text: "Notes",
        href: "/agency/notes",
      },
      {
        type: "link",
        text: "Compliance Alerts → Service authorizations",
        href: "/agency/compliance-alerts?section=clients&source=service_authorizations",
      },
    ]);
  });

  it("avoids false positives on ordinary lowercase prose", () => {
    const text =
      "The shift assignment was blocked because required staff trainings and client documents are missing for these clients.";
    expect(parseInsightPageLinks(text, { pathname: "/agency/shifts" })).toEqual([
      { type: "text", text },
    ]);
  });

  it("adapts routes when inside the super-admin workspace", () => {
    const segments = parseInsightPageLinks(
      "Open Staff / DSP Management and Client Management or check Compliance Alerts.",
      { pathname: "/super-admin/shifts", employeeId: "emp-9", clientId: "cli-3" },
    );
    expect(segments.filter((s) => s.type === "link")).toEqual([
      { type: "link", text: "Staff / DSP Management", href: "/super-admin/emp-9" },
      { type: "link", text: "Client Management", href: "/super-admin/clients/cli-3" },
      { type: "link", text: "Compliance Alerts", href: "/super-admin/compliance-monitor" },
    ]);
  });

  it("keeps agency-only screens as plain text for super-admin users instead of linking to /agency/*", () => {
    const text =
      "Open Trainings, Goals & Documents, Applicant Directory, check Applicants, Agency Care, " +
      "open Mileage, check Incidents, Task Management, or open Announcements.";
    const segments = parseInsightPageLinks(text, {
      pathname: "/super-admin/dashboard",
      employeeId: "emp-9",
      clientId: "cli-3",
    });

    expect(segments.filter((s) => s.type === "link")).toEqual([]);
    expect(segments).toEqual([{ type: "text", text }]);
  });

  it("disambiguates staff Documents tab from client Documents tab when both employeeId and clientId are present", () => {
    const withEmployee = parseInsightPageLinks(
      "Open DSP Management → select this staff member → Documents tab to review CPR, then check Clients → select this client → Documents tab.",
      { employeeId: "emp-42", clientId: "client-7", pathname: "/agency/shifts" },
    );
    expect(withEmployee.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "this staff member's Activity tab",
        href: "/agency/dsp-management/emp-42?tab=Activity",
      },
      {
        type: "link",
        text: "this client's Documents tab",
        href: "/agency/clients/client-7?tab=documents",
      },
    ]);

    const withoutEmployee = parseInsightPageLinks(
      "Open DSP Management → Documents tab to review CPR.",
      { clientId: "client-7", pathname: "/agency/shifts" },
    );
    expect(withoutEmployee.filter((s) => s.type === "link")).toEqual([
      {
        type: "link",
        text: "DSP Management → Documents tab",
        href: "/agency/dsp-management",
      },
    ]);
  });
});
