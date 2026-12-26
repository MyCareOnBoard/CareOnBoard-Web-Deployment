import type {ReactNode} from "react";
import {useEffect, useMemo} from "react";
import {matchPath, Outlet, useNavigate, useLocation} from "react-router";
import {useAuth} from "@/utils/auth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import {Routes} from "@/routes/constants";
import DashboardHeader from "@/components/DashboardHeader";
import DashboardSidebar, {NavItem} from "@/components/DashboardSidebar";
import {UserPanelAccountMenu, type AccountMenuLink} from "@/layouts/UserPanelAccountMenu";
import {AgencyTopBarDate, agencySidebarLogo} from "@/components/agency/AgencyShell";
import {AgencyGlobalSearch} from "@/components/agency/AgencyTopBarTools";
import {ScrollToTopButton} from "@/components/ScrollToTopButton";
import {useSidebarCollapsed} from "@/hooks/useSidebarCollapsed";
import {UserType} from "@/utils/auth/types/user.types";
import {cn} from "@/lib/utils";
import {
  Home,
  Building2,
  Users,
  Shield,
  FileText,
  DollarSign,
  HelpCircle,
  BarChart3,
  ChartGantt,
  Settings,
  UserLock,
  Contact,
  Briefcase,
  CalendarRange,
  FileCheck2,
  ReceiptText,
  GraduationCap,
} from "lucide-react";

// Sections follow the agency panel's sidebar (new design); labels stay in Title Case.
const allNavItems: NavItem[] = [
  {section: "Overview", label: "Dashboard", path: Routes.superAdmin.dashboard, icon: Home}, // Always accessible
  {section: "Overview", label: "Oversight Center", path: Routes.superAdmin.oversightCenter, icon: BarChart3, accessKey: "Oversight Center"},
  {section: "Overview", label: "Reports", path: Routes.superAdmin.reports.index, icon: ChartGantt, accessKey: "Reports"},
  {section: "Directories", label: "Agency Directory", path: Routes.superAdmin.agencies, icon: Building2, accessKey: "Agency Directory"},
  {section: "Directories", label: "Clients Directory", path: Routes.superAdmin.clientDirectory, icon: UserLock, accessKey: "Clients Directory"},
  {section: "Directories", label: "Staff Directory", path: Routes.superAdmin.staffDirectory, icon: Contact, accessKey: "Staff Directory"},
  {section: "Operations", label: "Shift Management", path: Routes.superAdmin.shifts.index, icon: CalendarRange, accessKey: "Shift Management"},
  {section: "Finance", label: "Billing Management", path: Routes.superAdmin.billing.index, icon: DollarSign, accessKey: "Billing Management"},
  {section: "Finance", label: "Agency Billing Monitor", path: Routes.superAdmin.agencyBillingMonitor, icon: ReceiptText, accessKey: "Agency Billing Monitor"},
  {section: "Compliance", label: "Compliance Monitor", path: Routes.superAdmin.complianceMonitor, icon: Shield, accessKey: "Compliance Monitor"},
  {section: "Compliance", label: "Training Policies", path: Routes.superAdmin.trainingPolicies, icon: GraduationCap, accessKey: "Compliance Monitor"},
  {section: "Compliance", label: "Notes", path: Routes.superAdmin.notes, icon: FileText, accessKey: "Notes"},
  {section: "Compliance", label: "Global Notes Quality", path: Routes.superAdmin.globalNotesQuality, icon: FileCheck2, accessKey: "Global Notes Quality"},
  {section: "Communication", label: "Corporate Support", path: Routes.superAdmin.corporateSupport, icon: HelpCircle, accessKey: "Corporate Support"},
  {section: "Platform", label: "User Access Control", path: Routes.superAdmin.userAccessControl, icon: Users, accessKey: "User Access Control"},
  {section: "Platform", label: "Services", path: Routes.superAdmin.services, icon: Briefcase, accessKey: "Services"},
  // Pinned to the bottom of the sidebar with Collapse menu.
  {label: "System Settings", path: Routes.superAdmin.systemSettings, icon: Settings, accessKey: "System Settings"},
];

function withCurrentSearch(path: string, search: string): string {
  return search ? `${path}${search}` : path;
}

function getNavItemsWithBillingChildren(search: string): NavItem[] {
  return allNavItems.map((item) => {
    if (item.path !== Routes.superAdmin.billing.index) return item;

    return {
      ...item,
      children: [
        {label: "Financial overview", path: withCurrentSearch(Routes.superAdmin.billing.financialOverview, search)},
        {label: "Payroll management", path: withCurrentSearch(Routes.superAdmin.billing.payrollManagement, search)},
        {label: "Claims dashboard", path: withCurrentSearch(Routes.superAdmin.billing.claims, search)},
        {label: "Expenses", path: withCurrentSearch(Routes.superAdmin.billing.expenses, search)},
        {label: "Submitted timesheets", path: withCurrentSearch(Routes.superAdmin.billing.staffTimesheets, search)},
      ],
    };
  });
}

function mostSpecificNavItem(pathname: string): NavItem | undefined {
  if (pathname === Routes.superAdmin.shifts.maintenance) {
    return {
      label: "Shift Management",
      path: Routes.superAdmin.shifts.maintenance,
      icon: CalendarRange,
      accessKey: "Shift Maintenance",
    };
  }

  return allNavItems
    .filter((item) => item.path && matchPath({ path: item.path, end: false }, pathname))
    .sort((left, right) => (right.path?.length ?? 0) - (left.path?.length ?? 0))[0];
}

export default function SuperAdminLayout({children}: { children?: ReactNode }) {
  const {user, logout} = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed] = useSidebarCollapsed();
  const currentNavItem = mostSpecificNavItem(location.pathname);
  const canRenderCurrentRoute = !currentNavItem?.accessKey
    || Boolean(user?.profile?.accessList?.includes(currentNavItem.accessKey));

  const handleLogout = async () => {
    try {
      await logout();
      navigate(Routes.auth.login, {replace: true});
    } catch (error) {
      console.error('[SuperAdminLayout] Logout failed:', error);
    }
  };

  const navItems = useMemo(() => {
    const items = getNavItemsWithBillingChildren(location.search);
    if (!user?.profile?.accessList) {
      return items.filter(item => !item.accessKey);
    }

    const accessList = user.profile.accessList;
    const canManageShifts = accessList.includes("Shift Management");
    const canMaintainShifts = accessList.includes("Shift Maintenance");
    
    return items.flatMap(item => {
      if (!item.accessKey) return [item];

      if (item.path === Routes.superAdmin.shifts.index) {
        if (!canManageShifts && !canMaintainShifts) return [];
        return [{
          ...item,
          path: canManageShifts
            ? Routes.superAdmin.shifts.index
            : Routes.superAdmin.shifts.maintenance,
        }];
      }
      
      return accessList.includes(item.accessKey) ? [item] : [];
    });
  }, [location.search, user?.profile?.accessList]);

  useEffect(() => {
    if (!user || (user?.userType !== UserType.SUPER_ADMIN)) {
      navigate(Routes.auth.login, {replace: true});
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    if (!currentNavItem || !currentNavItem.accessKey) {
      return;
    }

    const userAccessList = user.profile?.accessList || [];
    const hasAccess = userAccessList.includes(currentNavItem.accessKey);

    if (!hasAccess) {
      console.warn(`[SuperAdminLayout] Access denied to ${currentNavItem.label}. Redirecting to dashboard.`);
      navigate(Routes.superAdmin.dashboard, {replace: true});
    }
  }, [user, currentNavItem, navigate]);

  // System Settings is pinned to the bottom of the sidebar, next to Collapse menu.
  const [mainNavItems, bottomNavItems] = useMemo(() => [
    navItems.filter((item) => item.path !== Routes.superAdmin.systemSettings),
    navItems.filter((item) => item.path === Routes.superAdmin.systemSettings),
  ], [navItems]);

  const accountLinks = useMemo<AccountMenuLink[]>(() => bottomNavItems.length
    ? [{label: "System Settings", path: Routes.superAdmin.systemSettings, icon: Settings}]
    : [], [bottomNavItems]);

  const userRole = user?.profile?.role || "Super Admin";

  return (
    <ProtectedRoute>
    <div className="relative min-h-screen overflow-x-hidden bg-[#003839] dark:bg-[#002c2d]">
      <DashboardHeader
        userName={user?.fullName}
        userImage={user?.profilePicture || user?.photo || user?.photoURL || user?.profile?.profilePicture}
        userRole={userRole}
        userType={user?.userType || UserType.SUPER_ADMIN}
        onLogout={handleLogout}
        sidebarInset
        surface="card"
        leading={<AgencyTopBarDate />}
        extraActions={<AgencyGlobalSearch navItems={navItems} agencyId={null} />}
        showSettings={false}
        variant="panel"
        accountMenu={<UserPanelAccountMenu roleLabel={userRole} onLogout={handleLogout} links={accountLinks} fieldStaff={false} careConnectUserType={UserType.SUPER_ADMIN} />}
      />
      <DashboardSidebar navItems={mainNavItems} bottomNavItems={bottomNavItems} variant="brand" density="compact" activeStyle="solid" collapseAtBottom logo={agencySidebarLogo} />
      {/* The page sits in a white card on the teal background; the top bar is fixed over its first 76px. */}
      <main className={cn(
        "relative mx-4 mb-4 mt-4 min-h-[calc(100vh-32px)] rounded-[24px] bg-white pb-10 pt-[76px] transition-[margin] duration-200 dark:bg-[#151c22]",
        collapsed ? "md:ml-[96px]" : "md:ml-[256px]",
      )}>
        <div className="px-4 sm:px-8">{canRenderCurrentRoute ? (children ?? <Outlet/>) : null}</div>
      </main>
      <ScrollToTopButton />
    </div>
    </ProtectedRoute>
  );
}
