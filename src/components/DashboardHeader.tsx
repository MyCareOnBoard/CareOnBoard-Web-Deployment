import { ReactNode, useState, useCallback, ComponentType, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { Routes } from "@/routes/constants";
import { useNotifications } from "@/lib/hooks/useNotifications";
import { NotificationItem } from "@/components/NotificationItem";
import { Loader2, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import BellIcon from "@/assets/icons/bell.svg?react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/providers/ThemeProvider";
import CogIcon from "@/assets/icons/cog.svg?react";
import LogoNameIcon from "@/assets/icons/green-green-logo.svg?react";
import LogoMarkIcon from "@/assets/icons/logo.svg?react";
import { Bell, ChevronDown, ChevronUp, User, LogOut, Lock, HelpCircle, Menu, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { toggleDrawer } from "@/hooks/useSidebarDrawer";
import { useSidebarCollapsed } from "@/hooks/useSidebarCollapsed";
import { UserType } from "@/utils/auth/types/user.types";
import { /* careConnectDashboardUrl, */ settingsRouteForUserType } from "./dashboardHeaderRoutes";


export function HeaderActionButton({ icon: Icon, ariaLabel, onClick }: { icon: ComponentType<{ className?: string }>; ariaLabel: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="grid h-[42px] w-[42px] place-items-center rounded-[50px] border border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.5)] text-[#808081] backdrop-blur-[22px] cursor-pointer hover:bg-[rgba(255,255,255,0.7)] hover:border-[rgba(255,255,255,0.5)] transition-all duration-200 dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8] dark:hover:bg-white/10 dark:hover:border-white/20"
    >
      <Icon className="w-5 h-5" />
    </button>
  );
}


export function UserAvatar({ userName, userImage, solid = false }: { userName?: string; userImage?: string; /** Flat dark-teal initials disc (agency design) instead of the gradient. */ solid?: boolean }) {
  const [imageError, setImageError] = useState(false);

  const getInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  // Show initials if no image or image failed to load
  if (!userImage || imageError) {
    return (
      <div className={cn("flex h-[34px] w-[34px] items-center justify-center rounded-full text-white text-xs font-semibold", solid ? "bg-[#0b6566]" : "bg-gradient-to-br from-[#00b4b8] to-[#0090a8]")}>
        {getInitials(userName)}
      </div>
    );
  }

  return (
    <img
      src={userImage}
      alt="User profile"
      className="h-[34px] w-[34px] rounded-full object-cover"
      onError={() => {
        console.warn('⚠️ Failed to load profile image:', userImage);
        setImageError(true);
      }}
    />
  );
}

// Phones: the theme switch lives in the account menu to keep the header row short.
function ThemeMenuItem() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;
  return (
    <DropdownMenuItem
      onSelect={(event) => { event.preventDefault(); toggleTheme(); }}
      className="gap-3 px-4 py-2 rounded-none cursor-pointer hover:bg-white/50 focus:bg-white/50 sm:hidden dark:hover:bg-white/5 dark:focus:bg-white/5"
    >
      <Icon className="w-4 h-4 text-[#808081]" />
      <span className="font-medium text-[14px] text-[#808081]">{isDark ? "Light mode" : "Dark mode"}</span>
    </DropdownMenuItem>
  );
}

// Shared dashboard chrome without the native panel's notification requests.
export function DashboardHeaderFrame({ centerContent, children, sidebarInset = false, surface = "page", leading }: {
  centerContent?: ReactNode;
  children: ReactNode;
  /** The layout uses a full-height sidebar that carries the logo; start the header beside it. */
  sidebarInset?: boolean;
  /**
   * "card": the new agency layout. The page is a white rounded card on the teal background and this
   * bar is the card's top 76px, fixed while the card scrolls (the layout's main adds pt-[76px]).
   */
  surface?: "page" | "card";
  /** Shown left of the actions, after the mobile menu button (the agency's date line). */
  leading?: ReactNode;
}) {
  const [collapsed] = useSidebarCollapsed();
  if (surface === "card") {
    return (
      <header className={cn(
        "fixed left-0 right-0 top-0 z-50 bg-[#003839] px-4 pt-4 dark:bg-[#002c2d] md:pl-0 md:transition-[left] md:duration-200",
        collapsed ? "md:left-[96px]" : "md:left-[256px]"
      )}>
        <div className="flex h-[76px] items-center justify-between gap-2 rounded-t-[24px] bg-white px-4 sm:px-8 dark:bg-[#151c22]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={toggleDrawer}
              className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[50px] text-[#4b535b] cursor-pointer transition-colors hover:bg-[#f3f5f6] md:hidden dark:text-[#9aa4a8] dark:hover:bg-white/5"
            >
              <Menu className="w-6 h-6" />
            </button>
            {leading}
          </div>
          {centerContent && <div className="flex items-center">{centerContent}</div>}
          {children}
        </div>
      </header>
    );
  }
  return (
    <header className={cn(
      "fixed left-0 right-0 top-0 z-50 h-[98px] bg-[#eef4f5] dark:bg-[#10141a]",
      sidebarInset && "md:transition-[left] md:duration-200",
      sidebarInset && (collapsed ? "md:left-[88px]" : "md:left-[248px]")
    )}>
      <div className={cn("mx-auto flex h-full max-w-[1440px] items-center justify-between", sidebarInset ? "gap-2 px-4 sm:px-8" : "px-8")}>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={toggleDrawer}
            className="grid h-[42px] w-[42px] place-items-center rounded-[50px] text-[#808081] cursor-pointer hover:bg-white/50 transition-colors md:hidden dark:text-[#9aa4a8] dark:hover:bg-white/5"
          >
            <Menu className="w-6 h-6" />
          </button>
          <LogoNameIcon className={cn("hidden w-[226px]", !sidebarInset && "md:block")} />
          {/* The drawer carries the logo when the sidebar is inset, leaving room for the actions on phones. */}
          <LogoMarkIcon className={cn("w-auto h-9 md:hidden", sidebarInset && "hidden")} />
        </div>
        {centerContent && <div className="flex items-center">{centerContent}</div>}
        {children}
      </div>
    </header>
  );
}

export default function DashboardHeader(
  { actions, extraActions, centerContent, userName, userImage, userRole, onLogout, userType, sidebarInset, showSettings = true, accountMenu, variant = "classic", surface, leading }: {
    /** Shown before the notification bell in the default actions (the agency's announcement pill and search). */
    extraActions?: ReactNode;
    sidebarInset?: boolean;
    surface?: "page" | "card";
    leading?: ReactNode;
    /** Replaces the default account menu items (the user panel has its own). */
    accountMenu?: ReactNode;
    /** "panel": the redesigned user panel header. Its account menu carries the Care Connect link and theme switch, and the bell uses the new style. */
    variant?: "classic" | "panel";
    /** Hide the settings shortcut when the layout's sidebar already links to settings. */
    showSettings?: boolean;
    actions?: ReactNode;
    centerContent?: ReactNode;
    userName?: string;
    userImage?: string;
    userRole?: string;
    userType?: string;
    onLogout?: () => void
  }) {
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [isNotificationDropdownOpen, setIsNotificationDropdownOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();

  const { notifications, unreadCount, loading, error, markAllAsRead, markAsRead, clearAll } = useNotifications();

  // Track previous notification IDs to detect new ones
  const previousNotificationIdsRef = useRef<Set<string>>(new Set());

  // Show toast when a new notification is received (real-time only, not on initial load)
  useEffect(() => {
    if (loading || notifications.length === 0) {
      return;
    }

    const previousIds = previousNotificationIdsRef.current;

    // Initial load: seed the ref and skip toasts (no toast on refresh/login)
    if (previousIds.size === 0) {
      previousNotificationIdsRef.current = new Set(notifications.map(n => n.id));
      return;
    }

    const currentIds = new Set(notifications.map(n => n.id));

    // Find new notifications (present in current but not in previous)
    const newNotifications = notifications.filter(n => !previousIds.has(n.id));

    // Show toast for each new unread notification
    newNotifications.forEach(notification => {
      if (notification.status === 'unread') {
        toast({
          title: notification.title,
          description: notification.message,
          variant: notification.priority === 'urgent' || notification.priority === 'high'
            ? 'warning'
            : 'default'
        });
      }
    });

    // Update the ref with current IDs
    previousNotificationIdsRef.current = currentIds;
  }, [notifications, loading, toast]);

  const handleMarkAsRead = useCallback((id: string) => {
    markAsRead(id).catch(() => {
      // Error already logged in hook, UI rolled back optimistically
    });
  }, [markAsRead]);

  const handleNavigate = useCallback((url: string) => {
    navigate(url);
  }, [navigate]);

  const handleCloseNotifications = useCallback(() => {
    setIsNotificationDropdownOpen(false);
  }, []);

  const makeCommonRoute = (route: string) => {
    const userTypeKeys: Partial<Record<UserType, string>> = {
      [UserType.APPLICANT]: "applicant",
      [UserType.EMPLOYEE]: "user-panel",
      [UserType.AGENCY]: "agency",
      [UserType.AGENCY_STAFF]: "agency",
      [UserType.SUPER_ADMIN]: "super-admin",
      [UserType.AGENCY_CARE]: "agency-care",
    }
    return route.replace(':userType', userTypeKeys[userType as UserType] || 'applicant');
  }

  const getSettingsRoute = () => {
    return settingsRouteForUserType(userType as UserType);
  }

  // "CareOnboardConnect Login" is hidden for now; restore this with the button below.
  // const getCareConnectDashboardUrl = () => careConnectDashboardUrl(userType as UserType);
  const panel = variant === "panel";
  const onCard = surface === "card";

  return (
    <DashboardHeaderFrame centerContent={centerContent} sidebarInset={sidebarInset} surface={surface} leading={leading}>
        {actions ?? (
          <div className="flex min-w-0 items-center gap-[10px]">
            {extraActions}
            {/* Hidden for now: "CareOnboardConnect Login".
            {!panel && getCareConnectDashboardUrl() && (
              <a
                href={getCareConnectDashboardUrl()!}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="CareOnboardConnect Login"
                className="whitespace-nowrap bg-[#00b4b8] text-white px-2 py-1 text-[10px] rounded-full border border-[rgba(255,255,255,0.3)] font-medium backdrop-blur-[22px] transition-all duration-200 hover:bg-[#00b4b8]/90 hover:border-[rgba(255,255,255,0.5)] sm:px-3 sm:py-1.5 sm:text-[11px] lg:px-4 lg:py-2 lg:text-xs"
              >
                <span className="sm:hidden">Connect</span>
                <span className="hidden sm:inline">CareOnboardConnect Login</span>
              </a>
            )}
            */}
            {!panel && <ThemeToggle className="hidden sm:grid" />}
            {showSettings && (
              <HeaderActionButton
                icon={CogIcon}
                ariaLabel="Settings"
                onClick={() => navigate(getSettingsRoute())}
              />
            )}
            <DropdownMenu open={isNotificationDropdownOpen} onOpenChange={setIsNotificationDropdownOpen}>
              <DropdownMenuTrigger asChild>
                {panel ? <button type="button" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
                  className="relative grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[rgba(22,22,22,0.1)] bg-white text-[#10141a] transition-colors hover:bg-[#f3f5f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:border-white/10 dark:bg-[#1b232b] dark:text-[#f4f6f7] dark:hover:bg-white/5">
                  <Bell className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />
                  {unreadCount > 0 && <span aria-hidden="true" className="absolute right-[9px] top-[8px] h-2 w-2 rounded-full bg-[#e5372b] ring-2 ring-white dark:ring-[#1b232b]" />}
                </button> : <div className="relative">
                  <button
                    type="button"
                    aria-label="Notifications"
                    className="grid h-[42px] w-[42px] place-items-center rounded-[50px] border border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.5)] text-[#808081] backdrop-blur-[22px] cursor-pointer hover:bg-[rgba(255,255,255,0.7)] hover:border-[rgba(255,255,255,0.5)] transition-all duration-200 dark:border-white/10 dark:bg-white/5 dark:text-[#9aa4a8] dark:hover:bg-white/10 dark:hover:border-white/20"
                  >
                    <BellIcon className="w-5 h-5" />
                  </button>
                  {unreadCount > 0 && (
                    <span className="absolute right-[9px] top-[9px] block h-[10px] w-[10px] rounded-full bg-[#d53411] border-2 border-[#eef4f5] dark:border-[#10141a]" />
                  )}
                </div>}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[380px] z-[100] bg-[#f3f6f7] dark:bg-[#1b232b] border-[#e5e5e6] dark:border-white/10 rounded-xl p-0 backdrop-blur-sm max-h-[80vh] flex flex-col">
                {/* Notifications Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(239,239,239,0.08)] dark:border-white/10 shrink-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[16px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Notifications</h3>
                    {unreadCount > 0 && (
                      <span className="bg-[#d53411] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <button
                    disabled={unreadCount === 0}
                    onClick={() => markAllAsRead().catch(() => {
                      // Error already logged in hook, UI rolled back optimistically
                    })}
                    className="text-[12px] font-semibold text-[#007679] cursor-pointer hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline dark:text-[#7fe0e2]"
                  >
                    Mark all as read
                  </button>
                </div>

                {/* Notification List */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  {loading ? (
                    /* Loading State */
                    <div className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <Loader2 className="w-8 h-8 text-[#007679] animate-spin dark:text-[#7fe0e2]" />
                        <p className="text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Loading notifications...</p>
                      </div>
                    </div>
                  ) : error ? (
                    /* Error State */
                    <div className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-red-50 dark:bg-red-500/10">
                          <AlertCircle className="w-8 h-8 text-[#d53411]" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Failed to load notifications</p>
                          <p className="text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Please try again later</p>
                        </div>
                      </div>
                    </div>
                  ) : notifications.length > 0 ? (
                    <div className="flex flex-col">
                      {notifications.map((notification) => (
                        <NotificationItem
                          key={notification.id}
                          notification={notification}
                          onMarkAsRead={handleMarkAsRead}
                          onNavigate={handleNavigate}
                          onClose={handleCloseNotifications}
                        />
                      ))}
                    </div>
                  ) : (
                    /* Empty State */
                    <div className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="flex items-center justify-center w-16 h-16 rounded-full bg-white/50 dark:bg-white/5">
                          <BellIcon className="w-8 h-8 text-[#b2b2b3] dark:text-white/20" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[14px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">No notifications yet</p>
                          <p className="text-[12px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">You'll see updates here when there's activity</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="border-t border-[rgba(239,239,239,0.08)] dark:border-white/10 shrink-0 p-2">
                  <button
                    disabled={notifications.length === 0}
                    className="w-full px-4 py-2 text-[13px] font-medium text-[#5e636e] hover:bg-white/50 hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:bg-white/5 dark:hover:text-[#f4f6f7] transition-colors rounded-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#5e636e]"
                    onClick={() => clearAll().catch(() => {
                      // Error already logged in hook, UI rolled back optimistically
                    })}
                  >
                    Clear notifications
                  </button>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu open={isUserDropdownOpen} onOpenChange={setIsUserDropdownOpen}>
              <DropdownMenuTrigger asChild>
                <div
                  role="button"
                  aria-label={`Account menu for ${userName || 'User'}`}
                  className={cn(
                    "flex shrink-0 items-center gap-3 rounded-[60px] px-[5px] py-[5px] transition-colors cursor-pointer",
                    onCard
                      ? "border border-[rgba(22,22,22,0.1)] bg-white hover:bg-[#f6f8f8] dark:border-white/10 dark:bg-[#1b232b] dark:hover:bg-white/5"
                      : "border border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.5)] backdrop-blur-[22px] hover:bg-[rgba(255,255,255,0.6)] dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
                  )}
                >
                  <UserAvatar userName={userName} userImage={userImage} solid={onCard} />
                  <div className="hidden min-w-0 pr-2 sm:block">
                    <p className="max-w-40 truncate text-sm font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">
                      {userName || 'User'}
                    </p>
                    {userRole && (
                      <p className="mt-0.5 max-w-40 truncate text-[11px] font-medium leading-tight text-[#687173] dark:text-[#9aa4a8]">
                        {userRole}
                      </p>
                    )}
                  </div>
                  {isUserDropdownOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#808081] dark:text-[#9aa4a8] mr-2" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#808081] dark:text-[#9aa4a8] mr-2" />
                  )}
                </div>
              </DropdownMenuTrigger>
              {accountMenu ? <DropdownMenuContent align="end" sideOffset={8} className="z-[100] w-[300px] max-w-[calc(100vw-32px)] rounded-[14px] border-[#e8edef] bg-white p-2 dark:border-white/10 dark:bg-[#1b232b]">
                {accountMenu}
              </DropdownMenuContent> : <DropdownMenuContent align="end" className="w-[214px] z-[100] bg-[#f3f6f7] dark:bg-[#1b232b] border-[#e5e5e6] dark:border-white/10 rounded-xl p-0 backdrop-blur-sm">
                <div className="py-0">
                  <div className="border-b border-[#dde5e6] dark:border-white/10 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                      {userName || "User"}
                    </p>
                    <p className="mt-1 truncate text-xs font-medium text-[#687173] dark:text-[#9aa4a8]">
                      {userRole || "User"}
                    </p>
                  </div>
                  <DropdownMenuItem
                    disabled={userType === UserType.SUPER_ADMIN}
                    className={cn(
                      "px-4 py-2 rounded-none gap-3",
                      userType === UserType.SUPER_ADMIN
                        ? "opacity-50 cursor-not-allowed"
                        : "cursor-pointer",
                      location.pathname === makeCommonRoute(Routes.common.profile)
                        ? "bg-[#e5effa] text-[#00b4b8] hover:bg-[#e5effa] hover:text-[#00b4b8] focus:bg-[#e5effa] focus:text-[#00b4b8] dark:bg-white/10 dark:hover:bg-white/10 dark:focus:bg-white/10"
                        : "hover:bg-white/50 focus:bg-white/50 dark:hover:bg-white/5 dark:focus:bg-white/5"
                    )}
                    onClick={() => userType !== UserType.SUPER_ADMIN && navigate(makeCommonRoute(Routes.common.profile))}
                  >
                    <User className={cn("w-4 h-4", location.pathname === makeCommonRoute(Routes.common.profile) ? "text-[#00b4b8]" : "text-[#808081]")} />
                    <span className={cn(
                      "text-[14px]",
                      location.pathname === makeCommonRoute(Routes.common.profile) ? "font-semibold text-[#00b4b8]" : "font-medium text-[#808081]"
                    )}>Profile</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className={cn(
                      "cursor-pointer px-4 py-2 rounded-none gap-3",
                      location.pathname === getSettingsRoute() || location.pathname === makeCommonRoute(Routes.common.settings)
                        ? "bg-[#e5effa] text-[#00b4b8] hover:bg-[#e5effa] hover:text-[#00b4b8] focus:bg-[#e5effa] focus:text-[#00b4b8] dark:bg-white/10 dark:hover:bg-white/10 dark:focus:bg-white/10"
                        : "hover:bg-white/50 focus:bg-white/50 dark:hover:bg-white/5 dark:focus:bg-white/5"
                    )}
                    onClick={() => navigate(getSettingsRoute())}
                  >
                    <Lock className={cn("w-4 h-4", location.pathname === getSettingsRoute() || location.pathname === makeCommonRoute(Routes.common.settings) ? "text-[#00b4b8]" : "text-[#808081]")} />
                    <span className={cn(
                      "text-[14px]",
                      location.pathname === getSettingsRoute() || location.pathname === makeCommonRoute(Routes.common.settings) ? "font-semibold text-[#00b4b8]" : "font-medium text-[#808081]"
                    )}>Settings</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    className={cn(
                      "cursor-pointer px-4 py-2 rounded-none gap-3",
                      location.pathname === makeCommonRoute(Routes.common.helpCenter)
                        ? "bg-[#e5effa] text-[#00b4b8] hover:bg-[#e5effa] hover:text-[#00b4b8] focus:bg-[#e5effa] focus:text-[#00b4b8] dark:bg-white/10 dark:hover:bg-white/10 dark:focus:bg-white/10"
                        : "hover:bg-white/50 focus:bg-white/50 dark:hover:bg-white/5 dark:focus:bg-white/5"
                    )}
                    onClick={() => navigate(makeCommonRoute(Routes.common.helpCenter))}
                  >
                    <HelpCircle className={cn("w-4 h-4", location.pathname === makeCommonRoute(Routes.common.helpCenter) ? "text-[#00b4b8]" : "text-[#808081]")} />
                    <span className={cn(
                      "text-[14px]",
                      location.pathname === makeCommonRoute(Routes.common.helpCenter) ? "font-semibold text-[#00b4b8]" : "font-medium text-[#808081]"
                    )}>Help Center</span>
                  </DropdownMenuItem>

                  <ThemeMenuItem />

                  <DropdownMenuItem
                    onClick={onLogout}
                    className="gap-3 px-4 py-2 rounded-none cursor-pointer hover:bg-white/50 focus:bg-white/50 dark:hover:bg-white/5 dark:focus:bg-white/5"
                  >
                    <LogOut className="w-4 h-4 text-[#d53411]" />
                    <span className="font-medium text-[14px] text-[#d53411]">Logout</span>
                  </DropdownMenuItem>
                </div>
              </DropdownMenuContent>}
            </DropdownMenu>
          </div>
        )}
    </DashboardHeaderFrame>
  );
}
