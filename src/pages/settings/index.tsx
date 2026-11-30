import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/utils/auth";
import { UserType } from "@/utils/auth/types";
import {
  AccountSettingsTab,
  SettingsTabNav,
  SettingsTabSkeleton,
  TabPanel,
  type SettingsTabItem,
} from "@/pages/shared/settings";
import { SettingsFlatProvider } from "@/pages/shared/settings/settingsLayout";

const NotificationPreferencesTab = lazy(
  () => import("@/pages/shared/settings/NotificationPreferencesTab"),
);
const MyPayrollTab = lazy(() => import("@/features/payroll/components/MyPayrollTab"));

type UserSettingsTabId = "account" | "notification" | "payrollSetup";

export default function SettingsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [visitedTabs, setVisitedTabs] = useState<Set<UserSettingsTabId>>(
    () => new Set(["account"]),
  );
  const isEmployee = user?.userType === UserType.EMPLOYEE;

  const tabs = useMemo(() => {
    const items: SettingsTabItem<UserSettingsTabId>[] = [
      { id: "account", label: "Account" },
      { id: "notification", label: "Notifications" },
    ];
    if (user && isEmployee) {
      items.push({ id: "payrollSetup", label: "Payroll Setup" });
    }
    return items;
  }, [user, isEmployee]);

  const subtitle =
    user && isEmployee
      ? "Manage your account, notifications, and payroll setup."
      : "Manage your account and notifications.";

  const requestedTab = searchParams.get("tab");
  const activeTab = tabs.some((tab) => tab.id === requestedTab)
    ? requestedTab as UserSettingsTabId
    : "account";

  const handleTabChange = useCallback((tabId: UserSettingsTabId) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", tabId);
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    setVisitedTabs((prev) => prev.has(activeTab) ? prev : new Set(prev).add(activeTab));
  }, [activeTab]);

  useEffect(() => {
    if (!user || !requestedTab || tabs.some((tab) => tab.id === requestedTab)) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", "account");
    setSearchParams(next, { replace: true });
  }, [requestedTab, searchParams, setSearchParams, tabs, user]);

  return (
    // One white card holding the title, tabs and flat sections, as on the user panel's Profile & settings.
    <div className="flex min-h-[calc(100vh-200px)] min-w-0 flex-col">
    <div className="flex min-w-0 flex-1 flex-col gap-5 rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(16,40,44,0.06)] sm:p-6 dark:bg-[#1b232b]">
      <div>
        <h1 className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">Settings</h1>
        <p className="mt-1 text-[14px] text-[#5d6b73] dark:text-[#9aa4a8]">{subtitle}</p>
      </div>

      <SettingsTabNav
        tabs={tabs}
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      <SettingsFlatProvider>
      <div className="mt-1 flex min-w-0 flex-col gap-4">
        <TabPanel tabId="account" activeTab={activeTab}>
          <AccountSettingsTab />
        </TabPanel>

        {visitedTabs.has("notification") && (
          <TabPanel tabId="notification" activeTab={activeTab}>
            <Suspense fallback={<SettingsTabSkeleton variant="form" cardCount={1} />}>
              <NotificationPreferencesTab />
            </Suspense>
          </TabPanel>
        )}

        {user && isEmployee && activeTab === "payrollSetup" && visitedTabs.has("payrollSetup") && (
          <TabPanel tabId="payrollSetup" activeTab={activeTab}>
            <Suspense fallback={<SettingsTabSkeleton variant="form" cardCount={1} />}>
              <MyPayrollTab
                active={activeTab === "payrollSetup"}
                scope={{
                  audience: "employee",
                  actorUid: user.uid,
                  agencyId: user.agencyId ?? "",
                  employmentId: user.payrollEmploymentId ?? "",
                }}
              />
            </Suspense>
          </TabPanel>
        )}
      </div>
      </SettingsFlatProvider>
    </div>
    </div>
  );
}
