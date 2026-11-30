import type {ReactNode} from "react";
import {useEffect} from "react";
import {Outlet, useNavigate} from "react-router";
import {useAuth} from "@/utils/auth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import DashboardHeader from "@/components/DashboardHeader";
import DashboardSidebar, {NavItem, brandSidebarLogo} from "@/components/DashboardSidebar";
import {useSidebarCollapsed} from "@/hooks/useSidebarCollapsed";
import {UserType} from "@/utils/auth/types/user.types";
import {Routes} from "@/routes/constants";
import {getDashboardRouteForUserType} from "@/utils/auth/helpers/roleDashboard";
import {CircleHelp, FileText, LayoutDashboard, Megaphone, Settings, UserRound, ClipboardList} from "lucide-react";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import {ScrollToTopButton} from "@/components/ScrollToTopButton";
import {roleLabel} from "@/lib/roleLabel";
import {SidebarHelpCard} from "@/layouts/UserPanelLayout";
import {UserPanelAccountMenu, type AccountMenuLink} from "@/layouts/UserPanelAccountMenu";

// Same items as before; the shell now matches the field staff user panel.
const navItems: NavItem[] = [
  {label: "Dashboard", path: Routes.applicant.dashboard, icon: LayoutDashboard},
  {label: "Application", path: Routes.applicant.application, icon: ClipboardList},
  {label: "Documents", path: Routes.applicant.documents, icon: FileText},
  {label: "Announcements", path: Routes.applicant.announcements, icon: Megaphone},
  {label: "Help Center", path: Routes.applicant.helpCenter, icon: CircleHelp},
  {label: "Settings", path: Routes.applicant.settings, icon: Settings},
];

// The links the old header menu had: Profile, Settings and Help Center.
const accountLinks: AccountMenuLink[] = [
  {label: "Profile", path: Routes.applicant.profile, icon: UserRound},
  {label: "Settings", path: Routes.applicant.settings, icon: Settings},
  {label: "Help Center", path: Routes.applicant.helpCenter, icon: CircleHelp},
];

export default function ApplicantDashboardLayout({children}: { children?: ReactNode }) {
  const {user, logout} = useAuth();
  const navigate = useNavigate();
  const [collapsed] = useSidebarCollapsed();
  const userRole = roleLabel({applicantType: user?.applicantType, role: user?.profile?.role || user?.role});

  const handleLogout = async () => {
    try {
      await logout();
      navigate(Routes.auth.login, {replace: true});
    } catch (error) {
      console.error('[DashboardLayout] Logout failed:', error);
    }
  };

  useEffect(() => {
    if (!user || user.userType !== UserType.APPLICANT) {
      navigate(user ? getDashboardRouteForUserType(user.userType) : Routes.auth.login, {replace: true});
    }
  }, [user]);

  return (
    <ProtectedRoute>
    <div className="relative min-h-screen bg-[#eef4f5] dark:bg-[#10141a] overflow-x-hidden">
      <DashboardHeader
        userName={user?.fullName}
        userImage={(user as any)?.profileImage || user?.photoURL}
        userRole={userRole}
        userType={user?.userType || UserType.APPLICANT}
        onLogout={handleLogout}
        sidebarInset
        showSettings={false}
        variant="panel"
        accountMenu={<UserPanelAccountMenu roleLabel={userRole} onLogout={handleLogout} links={accountLinks} fieldStaff={false} careConnectUserType={UserType.APPLICANT} />}
      />
      <DashboardSidebar navItems={navItems} variant="brand" logo={brandSidebarLogo} footer={<SidebarHelpCard to={Routes.applicant.helpCenter} />} />
      <main className={`ml-0 ${collapsed ? "md:ml-[88px]" : "md:ml-[248px]"} pt-[98px] pb-10 transition-[margin] duration-200`}>
        <AnnouncementBanner endpoint="/applicantPortal/announcements" viewAllPath={Routes.applicant.announcements} className="mx-4 mb-4 sm:mx-8" />
        <div className="px-4 sm:px-8">{children ?? <Outlet/>}</div>
      </main>
      <ScrollToTopButton />
    </div>
    </ProtectedRoute>
  );
}
