import { lazy } from "react";
import { createBrowserRouter } from "react-router";
import { Routes } from "@/routes/constants";
import { preloadDirectAgencyPayrollRoute } from "@/routes/preloadDirectPayrollRoute";
import RouteErrorPage from "@/pages/error/RouteErrorPage";
import { ProtectedRoute } from "@/components/ProtectedRoute";
const AgencyCareLayout = lazy(() => import('@/features/agency-care/AgencyCareLayout').then(module => ({ default: module.AgencyCareLayout })));
const AgencyCareHome = lazy(() => import('@/features/agency-care/AgencyCareHome').then(module => ({ default: module.AgencyCareHome })));
const AgencyCareDashboard = lazy(() => import('@/features/agency-care/AgencyCareDashboard').then(module => ({ default: module.AgencyCareDashboard })));
const AgencyCareClientWorkspace = lazy(() => import('@/features/agency-care/AgencyCareClientWorkspace').then(module => ({ default: module.AgencyCareClientWorkspace })));
const AgencyCareInvitationPage = lazy(() => import('@/features/agency-care/AgencyCarePortal').then(module => ({ default: module.AgencyCareInvitationPage })));
const AgencyCareReviewQueue = lazy(() => import('@/features/agency-care/AgencyCarePortal').then(module => ({ default: module.AgencyCareReviewQueue })));
const AgencyCareReports = lazy(() => import('@/features/agency-care/AgencyCarePortal').then(module => ({ default: module.AgencyCareReports })));
const AgencyCareRecovery = lazy(() => import('@/features/agency-care/AgencyCarePortal').then(module => ({ default: module.AgencyCareRecovery })));
const AgencyCareSettings = lazy(() => import('@/features/agency-care/AgencyCarePortal').then(module => ({ default: module.AgencyCareSettings })));
const AgencyCareNotifications = lazy(() => import('@/features/agency-care/AgencyCareNotifications').then(module => ({ default: module.AgencyCareNotifications })));
const CareerPlanningPage = lazy(() => import('@/pages/agency/goalsAndDocuments/CareerPlanning'));
const CareerPlanningNotePage = lazy(() => import('@/pages/userPanel/notes/career-planning'));

const SplashScreen = lazy(() => import("@/pages/splash"));
const VerifyOTP = lazy(() => import("@/pages/onboarding/VerifyOTP"));
const VerifyEmail = lazy(() => import("@/pages/onboarding/VerifyEmail"));
const LoginPage = lazy(() => import("@/pages/auth/login"));
const SignUpPage = lazy(() => import("@/pages/auth/signup"));
const ForgotPasswordPage = lazy(() => import("@/pages/auth/forgot-password"));
const ResetPasswordPage = lazy(() => import("@/pages/auth/reset-password"));
const AuthActionPage = lazy(() => import("@/pages/auth/action"));
const MfaEnrollPage = lazy(() => import("@/pages/auth/mfa-enroll"));
const MfaChallengePage = lazy(() => import("@/pages/auth/mfa-challenge"));
const FamilyLoginPage = lazy(() => import("@/pages/auth/family-login"));
const FamilyLayout = lazy(() => import("@/layouts/FamilyLayout"));
const FamilyDashboardPage = lazy(() => import("@/pages/family/dashboard"));
const FamilySchedulePage = lazy(() => import("@/pages/family/schedule"));
const FamilyMessagesPage = lazy(() => import("@/pages/family/messages"));
const FamilyAnnouncementsPage = lazy(() => import("@/pages/family/announcements"));
const FamilyGrantAccessPage = lazy(() => import("@/pages/family/grant-access"));
const ApplicantDashboardPage = lazy(() => import("@/pages/applicant/dashboard"));
const DocumentsPage = lazy(() => import("@/pages/applicant/documents"));
const HelpCenterPage = lazy(() => import("@/pages/help-center"));
const FieldStaffHelpCenterPage = lazy(() => import("@/pages/userPanel/helpCenter"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const AgencySettingsPage = lazy(() => import("@/pages/agency/agency-settings"));
const StaffManagementPage = lazy(() => import("@/pages/agency/staff-management"));
const ProfilePage = lazy(() => import("@/pages/profile"));
const UserPanelProfilePage = lazy(() => import("@/pages/userPanel/profile"));
const UserPanelSettingsRedirect = lazy(() => import("@/pages/userPanel/profile/SettingsRedirect"));
const ApplicationStepper = lazy(() => import("@/pages/applicant/application"));
const OnboardingSlider = lazy(() => import("@/pages/onboarding/components/OnboardingSlider"));
const SuccessScreen = lazy(() => import("@/pages/onboarding/SuccessScreen"));
const AuthLayout = lazy(() => import("@/layouts/AuthLayout"));
const ApplicantDashboardLayout = lazy(() => import("@/layouts/ApplicantDashboardLayout"));
const OnboardingLayout = lazy(() => import("@/layouts/OnboardingLayout"));
const UserPanelDashboardLayout = lazy(() => import("@/layouts/UserPanelLayout"));
const AgencyDashboardLayout = lazy(() => import("@/layouts/AgencyLayout"));
const MyPayrollPage = lazy(() =>
    import("@/features/payroll/pages/MyPayrollPage").then((module) => ({ default: module.MyPayrollPage }))
);
const UserPanelDashboard = lazy(() => import("@/pages/userPanel/dashboard"));
const UserPanelMileage = lazy(() => import("@/pages/userPanel/mileage"));
const UserPanelIncidentPage = lazy(() => import("@/pages/userPanel/incident"));
const UserPanelMessagesPage = lazy(() => import("@/pages/userPanel/messages"));
const ShiftManagementPage = lazy(() => import("@/pages/userPanel/shiftManagement"));
const ManualShiftManagementPage = lazy(() => import("@/pages/userPanel/manualShiftManagement"));
const ClientsAndServicesPage = lazy(() => import("@/pages/userPanel/clientsAndServices"));
const ClientMonitoringPage = lazy(() => import("@/pages/userPanel/clientMonitoring"));
const PlanOfCarePage = lazy(() => import("@/pages/userPanel/planOfCare"));
const CommunityBasedPage = lazy(() => import("@/pages/userPanel/notes/community-based"));
const CommunityInclusionPage = lazy(() => import("@/pages/userPanel/notes/community-inclusion"));
const UserDayProgramPage = lazy(() => import("@/pages/userPanel/day-program"));
const DayHabilitationPage = lazy(() => import("@/pages/userPanel/notes/day-habilitation"));
const PrevocationalTrainingPage = lazy(() => import("@/pages/userPanel/notes/prevocational-training"));
const RespiteLogPage = lazy(() => import("@/pages/userPanel/notes/respite-log"));
const SupportedEmploymentInterventionPage = lazy(() => import("@/pages/userPanel/notes/supported-employment-intervention"));
const SupportedEmploymentPrePage = lazy(() => import("@/pages/userPanel/notes/supported-employment-pre"));
const HhaPersonalCareNotePage = lazy(() => import("@/pages/userPanel/notes/hha-personal-care"));
const HhaServiceActivityLogPage = lazy(() => import("@/pages/userPanel/notes/hha-service-activity-log"));
const Expenses = lazy(() => import("@/pages/userPanel/expenses"));
const UserPanelCommunityInclusionPage = lazy(() => import("@/pages/userPanel/community-inclusion"));
const AgencyDashboardPage = lazy(() => import("@/pages/agency/dashboard"));
const DSPManagementPage = lazy(() => import("@/pages/agency/dsp-management"));
const DSPProfilePage = lazy(() => import("@/pages/agency/dsp-management/DSPProfilePage"));
const ClientsPage = lazy(() => import("@/pages/agency/clients-management"));
const ClientDetailsPage = lazy(() => import("@/pages/agency/client-details"));
const AgencyAddClientPage = lazy(() => import("@/pages/shared/client-management/wrappers/AgencyAddClientPage"));
const AgencyEditClientPage = lazy(() => import("@/pages/shared/client-management/wrappers/AgencyEditClientPage"));
const AgencyCommunityInclusionsPage = lazy(() => import("@/pages/agency/community-inclusion"));
const AgencyCommunityInclusionHistoryPage = lazy(() => import("@/pages/agency/community-inclusion/history"));
const AgencyDayProgramPage = lazy(() => import("@/pages/agency/day-program"));
const AgencyDayProgramHistoryPage = lazy(() => import("@/pages/agency/day-program/history"));
const BillingAndApprovalsPage = lazy(() => import("@/pages/agency/billing-and-approvals"));
const BillingFinancialOverviewPage = lazy(() =>
    import("@/pages/agency/billing/pages").then((module) => ({ default: module.FinancialOverview }))
);
const loadBillingPayrollManagementPage = () =>
    import("@/pages/agency/billing/payroll").then((module) => ({ default: module.AgencyPayrollDashboardPage }));
const BillingPayrollManagementPage = lazy(loadBillingPayrollManagementPage);
preloadDirectAgencyPayrollRoute(
    window.location.pathname,
    loadBillingPayrollManagementPage,
);
const StaffTimesheetPage = lazy(() => import("@/pages/agency/staff-timesheet"));
const StaffTimesheetsApprovalPage = lazy(() =>
    import("@/pages/agency/billing/staff-timesheets").then((module) => ({ default: module.AgencyStaffTimesheetsApprovalPage }))
);
const BillingClaimsDashboardPage = lazy(() =>
    import("@/pages/agency/billing/claims").then((module) => ({ default: module.AgencyClaimsDashboardPage }))
);
const BillingExpensesDashboardPage = lazy(() =>
    import("@/pages/agency/billing/pages").then((module) => ({ default: module.ExpensesDashboard }))
);
const BillingEvvPage = lazy(() => import("@/pages/agency/billing/evv"));
const AgencyBillingIndexRedirect = lazy(() =>
    import("@/pages/agency/billing/BillingIndexRedirect").then((module) => ({ default: module.AgencyBillingIndexRedirect }))
);
const ClientClaimsPage = lazy(() => import("@/pages/agency/billing-and-approvals/client-claims"));
const AgencySchedulingRoute = lazy(() =>
    import("@/pages/agency/scheduling/AgencyShiftOperationsRoutes").then((module) => ({ default: module.AgencySchedulingRoute }))
);
const SupportPage = lazy(() => import("@/pages/agency/support"));
const AnalyticsPage = lazy(() => import("@/pages/agency/analytics"));
const AnalyticsPrintPage = lazy(() => import("@/pages/agency/analytics/print"));
const ApplicantDirectoryPage = lazy(() => import("@/pages/agency/applicant-directory"));
const AllApplicants = lazy(() => import("@/pages/agency/applicant-directory/AllApplicants"));
const ClearanceHiring = lazy(() => import("@/pages/agency/applicant-directory/ClearanceHiring"));
const PendingApplicants = lazy(() => import("@/pages/agency/applicant-directory/PendingApplicants"));
const ApplicantProfilePage = lazy(() => import("@/pages/agency/applicant-directory/ApplicantProfilePage"));
const ComplianceAlertsPage = lazy(() => import("@/pages/agency/compliance-alerts"));
const ManualStaffOnboardingPage = lazy(() => import("@/pages/agency/dsp-management/ManualStaffOnboarding"));
const ShiftsPage = lazy(() => import("@/pages/agency/shifts"));
const AgencyShiftsListRoute = lazy(() =>
    import("@/pages/agency/scheduling/AgencyShiftOperationsRoutes").then((module) => ({ default: module.AgencyShiftsListRoute }))
);
const AgencyShiftApprovalsRoute = lazy(() =>
    import("@/pages/agency/scheduling/AgencyShiftOperationsRoutes").then((module) => ({ default: module.AgencyShiftApprovalsRoute }))
);
const AgencyShiftActivityLogsRoute = lazy(() =>
    import("@/pages/agency/scheduling/AgencyShiftOperationsRoutes").then((module) => ({ default: module.AgencyShiftActivityLogsRoute }))
);
const AgencyShiftMaintenancePage = lazy(() => import("@/pages/agency/shift-maintenance"));
const AgencyShiftDetailsRoute = lazy(() =>
    import("@/pages/agency/scheduling/AgencyShiftOperationsRoutes").then((module) => ({ default: module.AgencyShiftDetailsRoute }))
);
const NotesPage = lazy(() => import("@/pages/userPanel/notes"));
const AgencyNotesPage = lazy(() => import("@/pages/agency/notes"));
const SuperAdminLayout = lazy(() => import("@/layouts/SuperAdminLayout"));
const AgenciesPage = lazy(() => import("@/pages/super-admin/agencies"));
const AddAgencyWizard = lazy(() => import("@/pages/super-admin/agencies/AddAgencyWizard"));
const SavedAgencies = lazy(() => import("@/pages/super-admin/agencies/SavedAgencies"));
const AgencyView = lazy(() => import("@/pages/super-admin/agencies/AgencyView"));
const DSPClaimsPage = lazy(() => import("@/pages/agency/billing-and-approvals/dsp-info"));
const SuperAdminDashboard = lazy(() => import("@/pages/super-admin/dashboard"));
const ComplianceMonitor = lazy(() => import("@/pages/super-admin/compliance-monitor"));
const SuperAdminTrainingPoliciesPage = lazy(() => import("@/pages/super-admin/training-policies"));
const UserAccessControlPage = lazy(() => import("@/pages/super-admin/user-access-control"));
const ClientsDirectory = lazy(() => import("@/pages/super-admin/clients-directory"));
const StaffDirectory = lazy(() => import("@/pages/super-admin/staff-directory"));
const SuperAdminStaffDetails = lazy(() => import("@/pages/super-admin/staff-details"));
const AdminClientDetails = lazy(() => import("@/pages/super-admin/clients-directory/client-details"));
const SuperAdminAddClientPage = lazy(() => import("@/pages/shared/client-management/wrappers/SuperAdminAddClientPage"));
const SuperAdminEditClientPage = lazy(() => import("@/pages/shared/client-management/wrappers/SuperAdminEditClientPage"));
const CorporateSupportPage = lazy(() => import("@/pages/super-admin/corporate-support"));
const OversightCenterPage = lazy(() => import("@/pages/super-admin/oversight-center"));
const SuperAdminReports = lazy(() => import("@/pages/super-admin/reports"));
const SuperAdminClientReports = lazy(() => import("@/pages/super-admin/reports/clientsReport"));
const SuperAdminDSPReports = lazy(() => import("@/pages/super-admin/reports/dspReports"));
const SuperAdminTimesheetReports = lazy(() => import("@/pages/super-admin/reports/timesheetReports"));
const SuperAdminNoteReports = lazy(() => import("@/pages/super-admin/reports/noteReports"));
const SuperAdminMileageReports = lazy(() => import("@/components/report/mileageReports"));
const SuperAdminExpenseReports = lazy(() => import("@/components/report/expenseReports"));
const SuperAdminBillingReports = lazy(() => import("@/components/report/billingReports"));
const SuperAdminIncidentReports = lazy(() => import("@/components/report/incidentReports"));
const SuperAdminCommunityInclusionReports = lazy(() => import("@/components/report/communityInclusionReports"));
const SuperAdminSystemSettingsPage = lazy(() => import("@/pages/super-admin/system-settings"));
const ServicesManagementPage = lazy(() => import("@/pages/super-admin/services"));
const AgencyTrainings = lazy(() => import("@/pages/agency/trainings"));
const GlobalNotesQualityPage = lazy(() => import("@/pages/super-admin/global-notes-quality"));
const SuperAdminNotesPage = lazy(() => import("@/pages/super-admin/notes"));
const SuperAdminShiftMaintenancePage = lazy(() => import("@/pages/super-admin/shift-maintenance"));
const SuperAdminShiftManagementPage = lazy(() => import("@/pages/super-admin/shift-management"));
const SuperAdminShiftWorkspaceIndexPage = lazy(() =>
    import("@/pages/super-admin/shift-management").then((module) => ({ default: module.SuperAdminShiftWorkspaceIndex }))
);
const SuperAdminShiftListPage = lazy(() => import("@/pages/super-admin/shift-management/SuperAdminShiftList"));
const SuperAdminShiftMaintenanceWorkspacePage = lazy(() => import("@/pages/super-admin/shift-management/SuperAdminShiftMaintenance"));
const LegacyShiftSectionRedirect = lazy(() => import("@/pages/super-admin/shift-management/LegacyShiftSectionRedirect"));
const SuperAdminShiftDetailsPage = lazy(() => import("@/pages/super-admin/shift-management/SuperAdminShiftDetails"));
const SuperAdminBillingPage = lazy(() => import("@/pages/super-admin/billing"));
const SuperAdminBillingIndexPage = lazy(() =>
    import("@/pages/super-admin/billing").then((module) => ({ default: module.SuperAdminBillingIndex }))
);
const SuperAdminBillingFinancialOverviewPage = lazy(() =>
    import("@/pages/super-admin/billing/SuperAdminBillingFinancialOverview")
);
const SuperAdminBillingClaimsPage = lazy(() => import("@/pages/super-admin/billing/SuperAdminBillingClaims"));
const SuperAdminBillingPayrollPage = lazy(() => import("@/pages/super-admin/billing/SuperAdminBillingPayroll"));
const SuperAdminBillingExpensesPage = lazy(() => import("@/pages/super-admin/billing/SuperAdminBillingExpenses"));
const SuperAdminBillingStaffTimesheetsPage = lazy(() => import("@/pages/super-admin/billing/SuperAdminBillingTimesheets"));
const AgencyBillingMonitorPage = lazy(() => import("@/pages/super-admin/agency-billing-monitor"));
const AIAutomationPage = lazy(() => import("@/pages/agency/ai-automation"));
const AgencyMileagePage = lazy(() => import("@/pages/agency/mileage"));
const AgencyIncidentPage = lazy(() => import("@/pages/agency/incident"));
const AgencyAnnouncementsPage = lazy(() => import("@/pages/agency/announcements"));
const StaffTasksPage = lazy(() => import("@/pages/agency/staff-tasks"));
const RemindersPage = lazy(() => import("@/pages/agency/reminders"));
const AgencyReports = lazy(() => import("@/pages/agency/reports"));
const AgencyClientReports = lazy(() => import("@/pages/agency/reports/clientsReport"));
const AgencyDSPReports = lazy(() => import("@/pages/agency/reports/dspReports"));
const AgencyTimesheetReports = lazy(() => import("@/pages/agency/reports/timesheetReports"));
const AgencyNoteReports = lazy(() => import("@/pages/agency/reports/noteReports"));
const AgencyMileageReports = lazy(() => import("@/components/report/mileageReports"));
const AgencyExpenseReports = lazy(() => import("@/components/report/expenseReports"));
const AgencyBillingReports = lazy(() => import("@/components/report/billingReports"));
const AgencyIncidentReports = lazy(() => import("@/components/report/incidentReports"));
const AgencyCommunityInclusionReports = lazy(() => import("@/components/report/communityInclusionReports"));
const GoalsAndDocumentsPage = lazy(() => import("@/pages/agency/goalsAndDocuments"));
const GoalsAndDocumentsList = lazy(() => import("@/pages/agency/goalsAndDocuments/GoalsAndDocumentsList"));
const NaturalSupportsTraining = lazy(() => import("@/pages/agency/goalsAndDocuments/NaturalSupportsTraining"));
const CommunityInclusionServices = lazy(() => import("@/pages/agency/goalsAndDocuments/CommunityInclusionServices"));
const CommunityInclusionIndividualizedGoals = lazy(() => import("@/pages/agency/goalsAndDocuments/CommunityInclusionIndividualizedGoals"));
const DayHabilitationServices = lazy(() => import("@/pages/agency/goalsAndDocuments/DayHabilitationServices"));
const PrevocationalTrainingServices = lazy(() => import("@/pages/agency/goalsAndDocuments/PrevocationalTrainingServices"));
const DayHabilitationIndividualizedGoals = lazy(() => import("@/pages/agency/goalsAndDocuments/DayHabilitationIndividualizedGoals"));
const PrevocationalTrainingIndividualizedGoals = lazy(() => import("@/pages/agency/goalsAndDocuments/PrevocationalTrainingIndividualizedGoals"));
const InternalUsersPage = lazy(() => import("@/pages/agency/agency-settings/user-levels/InternalUsersPage"));
const DSPDirectoryPage = lazy(() => import("@/pages/agency/agency-settings/user-levels/DSPDirectoryPage"));
const ClientDirectoryPage = lazy(() => import("@/pages/agency/agency-settings/user-levels/ClientDirectoryPage"));
const MobileAppRedirect = lazy(() => import("@/pages/app/MobileAppRedirect"));
const EmployeeAnnouncementsPage = lazy(() => import("@/pages/userPanel/announcements"));
const ApplicantAnnouncementsPage = lazy(() => import("@/pages/applicant/announcements"));


export const router = createBrowserRouter([
    {
        errorElement: <RouteErrorPage />,
        children: [
    {
        element: <ProtectedRoute allowAgencyCare><AgencyCareLayout /></ProtectedRoute>,
        children: [
            { path: Routes.agencyCare.home, Component: AgencyCareDashboard },
            { path: Routes.agencyCare.clients, Component: AgencyCareHome },
            { path: Routes.agencyCare.network, Component: AgencyCareClientWorkspace },
            { path: Routes.agencyCare.reviewQueue, Component: AgencyCareReviewQueue },
            { path: Routes.agencyCare.reports, Component: AgencyCareReports },
            { path: Routes.agencyCare.recovery, Component: AgencyCareRecovery },
            { path: Routes.agencyCare.settings, Component: AgencyCareSettings },
            { path: Routes.agencyCare.notifications, Component: AgencyCareNotifications },
        ],
    },
    {
        path: Routes.root,
        Component: SplashScreen,
    },
    {
        path: Routes.agencySplash,
        Component: SplashScreen,
    },
    {
        path: Routes.mobileAppRedirect,
        Component: MobileAppRedirect,
    },
    {
        path: Routes.mobileAppDownload,
        Component: MobileAppRedirect,
    },
    {
        path: Routes.agency.analyticsPrint,
        element: <ProtectedRoute><AnalyticsPrintPage /></ProtectedRoute>,
    },
    {
        Component: OnboardingLayout,
        children: [
            {
                path: Routes.onboarding.index,
                Component: OnboardingSlider,
            },
            {
                path: Routes.onboarding.email,
                Component: VerifyEmail,
            },
            {
                path: Routes.onboarding.otp,
                Component: VerifyOTP,
            },
            {
                path: Routes.onboarding.success,
                Component: SuccessScreen,
            },
        ]
    },
    {
        Component: AuthLayout,
        children: [
            {
                path: Routes.agencyCare.invitation,
                Component: AgencyCareInvitationPage,
            },
            {
                path: Routes.auth.login,
                Component: LoginPage,
            },
            {
                path: Routes.auth.signup,
                Component: SignUpPage,
            },
            {
                path: Routes.auth.forgotPassword,
                Component: ForgotPasswordPage,
            },
            {
                path: Routes.auth.resetPassword,
                Component: ResetPasswordPage,
            },
            {
                path: Routes.auth.action,
                Component: AuthActionPage,
            },
            {
                path: Routes.auth.mfaEnroll,
                Component: MfaEnrollPage,
            },
            {
                path: Routes.auth.mfaChallenge,
                Component: MfaChallengePage,
            },
        ],
    },
    {
        // Family portal login — standalone layout (not AuthLayout)
        path: Routes.auth.familyLogin,
        Component: FamilyLoginPage,
    },
    {
        element: <ProtectedRoute><ApplicantDashboardLayout /></ProtectedRoute>,
        children: [
            {
                path: Routes.applicant.application,
                Component: ApplicationStepper,
            },
            {
                path: Routes.applicant.dashboard,
                Component: ApplicantDashboardPage,
            },
            {
                path: Routes.applicant.documents,
                Component: DocumentsPage,
            },
            {
                path: Routes.applicant.announcements,
                Component: ApplicantAnnouncementsPage,
            },
            {
                path: Routes.applicant.helpCenter,
                Component: HelpCenterPage,
            },
            {
                path: Routes.applicant.settings,
                Component: SettingsPage,
            },
            {
                path: Routes.applicant.profile,
                Component: ProfilePage,
            },
        ],
    },
    {
        element: <ProtectedRoute><AgencyDashboardLayout /></ProtectedRoute>,
        children: [
            {
                path: Routes.agency.dashboard,
                Component: AgencyDashboardPage,
            },
            {
                path: Routes.agency.dspManagement,
                Component: DSPManagementPage,
            },
            {
                path: Routes.agency.dspProfile,
                Component: DSPProfilePage,
            },
            {
                path: Routes.agency.clients,
                Component: ClientsPage,
            },
            {
                path: Routes.agency.addClient,
                Component: AgencyAddClientPage,
            },
            {
                path: Routes.agency.editClient,
                Component: AgencyEditClientPage,
            },
            {
                path: Routes.agency.clientDetails,
                Component: ClientDetailsPage,
            },
            {
                path: Routes.agency.communityInclusions,
                Component: AgencyCommunityInclusionsPage,
            },
            {
                path: Routes.agency.communityInclusionHistory,
                Component: AgencyCommunityInclusionHistoryPage,
            },
            {
                path: Routes.agency.dayProgram,
                Component: AgencyDayProgramPage,
            },
            {
                path: Routes.agency.dayProgramHistory,
                Component: AgencyDayProgramHistoryPage,
            },
            {
                path: Routes.agency.billingAndApprovals,
                Component: BillingAndApprovalsPage,
            },
            {
                path: Routes.agency.billing.index,
                Component: AgencyBillingIndexRedirect,
            },
            {
                path: Routes.agency.billing.financialOverview,
                Component: BillingFinancialOverviewPage,
            },
            {
                path: Routes.agency.billing.payrollManagement,
                Component: BillingPayrollManagementPage,
            },
            {
                path: Routes.agency.billing.claims,
                Component: BillingClaimsDashboardPage,
            },
            {
                path: Routes.agency.billing.expenses,
                Component: BillingExpensesDashboardPage,
            },
            {
                path: Routes.agency.billing.staffTimesheets,
                Component: StaffTimesheetsApprovalPage,
            },
            {
                path: Routes.agency.billing.evv,
                Component: BillingEvvPage,
            },
            {
                path: Routes.agency.staffTimesheet,
                Component: StaffTimesheetPage,
            },
            {
                path: Routes.agency.clientClaims,
                Component: ClientClaimsPage,
            },
            {
                path: Routes.agency.dspClaims,
                Component: DSPClaimsPage,
            },
            {
                path: Routes.agency.aiAutomation,
                Component: AIAutomationPage,
            },
            {
                path: Routes.agency.aiAutomationConversation,
                Component: AIAutomationPage,
            },
            {
                path: Routes.agency.scheduling,
                Component: AgencySchedulingRoute,
            },
            {
                path: Routes.agency.shiftsList,
                Component: AgencyShiftsListRoute,
            },
            {
                path: Routes.agency.supportConversation,
                Component: SupportPage,
            },
            {
                path: Routes.agency.support,
                Component: SupportPage,
            },
            {
                path: Routes.agency.approvals,
                Component: AgencyShiftApprovalsRoute,
            },
            {
                path: Routes.agency.activityLogs,
                Component: AgencyShiftActivityLogsRoute,
            },
            {
                path: Routes.agency.shiftMaintenance,
                Component: AgencyShiftMaintenancePage,
            },
            {
                path: Routes.agency.shiftDetails,
                Component: AgencyShiftDetailsRoute,
            },
            {
                path: Routes.agency.analytics,
                Component: AnalyticsPage,
            },
            {
                path: Routes.agency.applicantDirectory,
                Component: ApplicantDirectoryPage,
            },
            {
                path: Routes.agency.applicantAllApplicants,
                Component: AllApplicants,
            },
            {
                path: Routes.agency.applicantClearanceHiring,
                Component: ClearanceHiring,
            },
            {
                path: Routes.agency.applicantPendingApplicants,
                Component: PendingApplicants,
            },
            {
                path: Routes.agency.applicantProfile,
                Component: ApplicantProfilePage,
            },
            {
                path: Routes.agency.manualStaffOnboarding,
                Component: ManualStaffOnboardingPage,
            },
            {
                path: Routes.agency.complianceAlerts,
                Component: ComplianceAlertsPage,
            },
            {
                path: Routes.agency.shifts,
                Component: ShiftsPage,
            },
            {
                path: Routes.agency.notes,
                Component: AgencyNotesPage,
            },
            {
                path: Routes.agency.trainings,
                Component: AgencyTrainings,
            },
            {
                path: Routes.agency.mileage,
                Component: AgencyMileagePage,
            },
            {
                path: Routes.agency.incident,
                Component: AgencyIncidentPage,
            },
            {
                path: Routes.agency.announcements,
                Component: AgencyAnnouncementsPage,
            },
            {
                path: Routes.agency.tasks,
                Component: StaffTasksPage,
            },
            {
                path: Routes.agency.reminders,
                Component: RemindersPage,
            },
            {
                path: Routes.agency.helpCenter,
                Component: HelpCenterPage,
            },
            {
                path: Routes.agency.agencySettings,
                Component: AgencySettingsPage,
            },
            {
                path: Routes.agency.staffManagement,
                Component: StaffManagementPage,
            },
            {
                path: Routes.agency.myPayroll,
                Component: MyPayrollPage,
            },
            {
                path: Routes.agency.agencySettingsInternalUsers,
                Component: InternalUsersPage,
            },
            {
                path: Routes.agency.agencySettingsDSP,
                Component: DSPDirectoryPage,
            },
            {
                path: Routes.agency.agencySettingsClients,
                Component: ClientDirectoryPage,
            },
            {
                path: Routes.agency.profile,
                Component: ProfilePage,
            },
            {
                path: Routes.agency.reports.index,
                Component: AgencyReports,
            },
            {
                path: Routes.agency.reports.clients,
                Component: AgencyClientReports,
            },
            {
                path: Routes.agency.reports.dsp,
                Component: AgencyDSPReports,
            },
            {
                path: Routes.agency.reports.shifts,
                Component: AgencyTimesheetReports,
            },
            {
                path: Routes.agency.reports.notes,
                Component: AgencyNoteReports,
            },
            {
                path: Routes.agency.reports.mileage,
                Component: AgencyMileageReports,
            },
            {
                path: Routes.agency.reports.expense,
                Component: AgencyExpenseReports,
            },
            {
                path: Routes.agency.reports.billing,
                Component: AgencyBillingReports,
            },
            {
                path: Routes.agency.reports.incidents,
                Component: AgencyIncidentReports,
            },
            {
                path: Routes.agency.reports.community_inclusions,
                Component: AgencyCommunityInclusionReports,
            },
            {
                path: Routes.agency.goalsAndDocuments.index,
                Component: GoalsAndDocumentsPage,
            },
            {
                path: `${Routes.agency.goalsAndDocuments.index}/list`,
                Component: GoalsAndDocumentsList,
            },
            {
                path: Routes.agency.goalsAndDocuments.careerPlanning, Component: CareerPlanningPage,
            },
            {
                path: Routes.agency.goalsAndDocuments.naturalSupportsTraining,
                Component: NaturalSupportsTraining,
            },
            {
                path: Routes.agency.goalsAndDocuments.communityInclusionServices,
                Component: CommunityInclusionServices,
            },
            {
                path: Routes.agency.goalsAndDocuments.communityInclusionIndividualizedGoals,
                Component: CommunityInclusionIndividualizedGoals,
            },
            {
                path: Routes.agency.goalsAndDocuments.dayHabilitationIndividualizedGoals,
                Component: DayHabilitationIndividualizedGoals,
            },
            {
                path: Routes.agency.goalsAndDocuments.prevocationalTrainingIndividualizedGoals,
                Component: PrevocationalTrainingIndividualizedGoals,
            },
            {
                path: Routes.agency.goalsAndDocuments.dayHabilitationServices,
                Component: DayHabilitationServices,
            },
            {
                path: Routes.agency.goalsAndDocuments.prevocationalTrainingServices,
                Component: PrevocationalTrainingServices,
            },
        ],
    },
    {
        element: <ProtectedRoute><UserPanelDashboardLayout /></ProtectedRoute>,
        children: [
            {
                path: Routes.userPanel.dashboard,
                Component: UserPanelDashboard,
            },
            {
                path: Routes.userPanel.shiftManagement,
                Component: ShiftManagementPage,
            },
            {
                path: Routes.userPanel.manualShiftManagement,
                Component: ManualShiftManagementPage,
            },
            {
                path: Routes.userPanel.clientsAndServices,
                Component: ClientsAndServicesPage,
            },
            {
                path: Routes.userPanel.clientMonitoring,
                Component: ClientMonitoringPage,
            },
            {
                path: Routes.userPanel.planOfCare,
                Component: PlanOfCarePage,
            },
            {
                path: Routes.userPanel.helpCenter,
                Component: FieldStaffHelpCenterPage,
            },
            {
                path: Routes.userPanel.settings,
                Component: UserPanelSettingsRedirect,
            },
            {
                path: Routes.userPanel.payroll,
                Component: MyPayrollPage,
            },
            {
                path: Routes.userPanel.profile,
                Component: UserPanelProfilePage,
            },
            {
                path: Routes.userPanel.mileage,
                Component: UserPanelMileage,
            },
            {
                path: Routes.userPanel.incident,
                Component: UserPanelIncidentPage,
            },
            {
                path: Routes.userPanel.announcements,
                Component: EmployeeAnnouncementsPage,
            },
            {
                path: Routes.userPanel.messagesConversation,
                Component: UserPanelMessagesPage,
            },
            {
                path: Routes.userPanel.messages,
                Component: UserPanelMessagesPage,
            },
            {
                path: Routes.userPanel.notes.index,
                Component: NotesPage,
            },
            {
                path: Routes.userPanel.notes.communityBased,
                Component: CommunityBasedPage,
            },
            {
                path: Routes.userPanel.notes.individualSupports,
                element: <CommunityBasedPage noteType="individual-supports"/>,
            },
            {
                path: Routes.userPanel.notes.communityInclusion,
                Component: CommunityInclusionPage,
            },
            {
                path: Routes.userPanel.notes.dayHabilitation,
                Component: DayHabilitationPage,
            },
            {
                path: Routes.userPanel.notes.preVocationalTraining,
                Component: PrevocationalTrainingPage,
            },
            {
                path: Routes.userPanel.notes.respiteLog,
                Component: RespiteLogPage,
            },
            {
                path: Routes.userPanel.dayProgram,
                Component: UserDayProgramPage,
            },
            {
                path: Routes.userPanel.notes.supportedEmploymentIntervention,
                Component: SupportedEmploymentInterventionPage,
            },
            {
                path: Routes.userPanel.notes.careerPlanning, Component: CareerPlanningNotePage,
            },
            {
                path: Routes.userPanel.notes.supportedEmploymentPre,
                Component: SupportedEmploymentPrePage,
            },
            {
                path: Routes.userPanel.notes.hhaPersonalCare,
                Component: HhaPersonalCareNotePage,
            },
            {
                path: Routes.userPanel.notes.hhaServiceActivityLog,
                Component: HhaServiceActivityLogPage,
            },
            {
                path: Routes.userPanel.expenses,
                Component: Expenses,
            },
            {
                path: Routes.userPanel.communityInclusion,
                Component: UserPanelCommunityInclusionPage,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.naturalSupportsTraining,
                Component: NaturalSupportsTraining,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.communityInclusionServices,
                Component: CommunityInclusionServices,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.communityInclusionIndividualizedGoals,
                Component: CommunityInclusionIndividualizedGoals,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.dayHabilitationServices,
                Component: DayHabilitationServices,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.dayHabilitationIndividualizedGoals,
                Component: DayHabilitationIndividualizedGoals,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.prevocationalTrainingServices,
                Component: PrevocationalTrainingServices,
            },
            {
                path: Routes.userPanel.goalsAndDocuments.prevocationalTrainingIndividualizedGoals,
                Component: PrevocationalTrainingIndividualizedGoals,
            },
        ],
    },
    {
        element: <ProtectedRoute><SuperAdminLayout /></ProtectedRoute>,
        children: [
            {
                path: Routes.superAdmin.dashboard,
                Component: SuperAdminDashboard,
            },
            {
                path: Routes.superAdmin.agencies,
                Component: AgenciesPage,
            },
            {
                path: Routes.superAdmin.addAgency,
                Component: AddAgencyWizard,
            },
            {
                path: Routes.superAdmin.savedAgencies,
                Component: SavedAgencies,
            },
            {
                path: Routes.superAdmin.agencyView,
                Component: AgencyView,
            },
            {
                path: Routes.superAdmin.staffDirectory,
                Component: StaffDirectory,
            },
            {
                path: Routes.superAdmin.staffDetails,
                Component: SuperAdminStaffDetails,
            },
            {
                path: Routes.superAdmin.complianceMonitor,
                Component: ComplianceMonitor,
            },
            {
                path: Routes.superAdmin.trainingPolicies,
                Component: SuperAdminTrainingPoliciesPage,
            },
            {
                path: Routes.superAdmin.userAccessControl,
                Component: UserAccessControlPage,
            },
            {
                path: Routes.superAdmin.notes,
                Component: SuperAdminNotesPage,
            },
            {
                path: Routes.superAdmin.globalNotesQuality,
                Component: GlobalNotesQualityPage,
            },
            {
                path: Routes.superAdmin.agencyBillingMonitor,
                Component: AgencyBillingMonitorPage,
            },
            {
                path: Routes.superAdmin.shiftMaintenance,
                Component: SuperAdminShiftMaintenancePage,
            },
            {
                path: Routes.superAdmin.shifts.index,
                Component: SuperAdminShiftManagementPage,
                children: [
                    {
                        index: true,
                        Component: SuperAdminShiftWorkspaceIndexPage,
                    },
                    {
                        path: "list",
                        Component: SuperAdminShiftListPage,
                    },
                    {
                        path: "maintenance",
                        Component: SuperAdminShiftMaintenanceWorkspacePage,
                    },
                    {
                        path: "approvals",
                        Component: LegacyShiftSectionRedirect,
                    },
                    {
                        path: "activity-logs",
                        Component: LegacyShiftSectionRedirect,
                    },
                    {
                        path: ":shiftId",
                        Component: SuperAdminShiftDetailsPage,
                    },
                ],
            },
            {
                path: Routes.superAdmin.billing.index,
                Component: SuperAdminBillingPage,
                children: [
                    {
                        index: true,
                        Component: SuperAdminBillingIndexPage,
                    },
                    {
                        path: "financial-overview",
                        Component: SuperAdminBillingFinancialOverviewPage,
                    },
                    {
                        path: "payroll-management",
                        Component: SuperAdminBillingPayrollPage,
                    },
                    {
                        path: "claims",
                        Component: SuperAdminBillingClaimsPage,
                    },
                    {
                        path: "expenses",
                        Component: SuperAdminBillingExpensesPage,
                    },
                    {
                        path: "staff-timesheets",
                        Component: SuperAdminBillingStaffTimesheetsPage,
                    },
                ],
            },
            {
                path: Routes.superAdmin.reports.index,
                Component: SuperAdminReports,
            },
            {
                path: Routes.superAdmin.reports.clients,
                Component: SuperAdminClientReports,
            },
            {
                path: Routes.superAdmin.reports.dsp,
                Component: SuperAdminDSPReports,
            },
            {
                path: Routes.superAdmin.reports.shifts,
                Component: SuperAdminTimesheetReports,
            },
            {
                path: Routes.superAdmin.reports.notes,
                Component: SuperAdminNoteReports,
            },
            {
                path: Routes.superAdmin.reports.mileage,
                Component: SuperAdminMileageReports,
            },
            {
                path: Routes.superAdmin.reports.expense,
                Component: SuperAdminExpenseReports,
            },
            {
                path: Routes.superAdmin.reports.billing,
                Component: SuperAdminBillingReports,
            },
            {
                path: Routes.superAdmin.reports.incidents,
                Component: SuperAdminIncidentReports,
            },
            {
                path: Routes.superAdmin.reports.community_inclusions,
                Component: SuperAdminCommunityInclusionReports,
            },
            {
                path: Routes.superAdmin.clientDirectory,
                Component: ClientsDirectory,
            },
            {
                path: Routes.superAdmin.careerPlanning, Component: CareerPlanningPage,
            },
            {
                path: Routes.superAdmin.clientDetails,
                Component: AdminClientDetails,
            },
            {
                path: Routes.superAdmin.addClient,
                Component: SuperAdminAddClientPage,
            },
            {
                path: Routes.superAdmin.editClient,
                Component: SuperAdminEditClientPage,
            },
            {
                path: Routes.superAdmin.corporateSupportConversation,
                Component: CorporateSupportPage,
            },
            {
                path: Routes.superAdmin.corporateSupport,
                Component: CorporateSupportPage,
            },
            {
                path: Routes.superAdmin.oversightCenter,
                Component: OversightCenterPage,
            },
            {
                path: Routes.superAdmin.systemSettings,
                Component: SuperAdminSystemSettingsPage,
            },
            {
                path: Routes.superAdmin.services,
                Component: ServicesManagementPage,
            },
        ],
    },
    {
        element: <ProtectedRoute><FamilyLayout /></ProtectedRoute>,
        children: [
            {
                path: Routes.family.dashboard,
                Component: FamilyDashboardPage,
            },
            {
                path: Routes.family.schedule,
                Component: FamilySchedulePage,
            },
            {
                path: Routes.family.messages,
                Component: FamilyMessagesPage,
            },
            {
                path: Routes.family.announcements,
                Component: FamilyAnnouncementsPage,
            },
            {
                path: Routes.family.grantAccess,
                Component: FamilyGrantAccessPage,
            },
        ],
    },
        ],
    },
]);
