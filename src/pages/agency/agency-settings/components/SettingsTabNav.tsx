export type SettingsTabId = "account" | "agencyInfo" | "notification" | "myPayroll" | "payrollSetup" | "evv" | "assignmentChecks" | "referrals";

export type SettingsTabItem = {
  id: SettingsTabId;
  label: string;
};

export { SettingsTabNav as default, SettingsTabNav } from "@/pages/shared/settings/SettingsTabNav";
