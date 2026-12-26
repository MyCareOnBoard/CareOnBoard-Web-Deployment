import React, {useState, useEffect, useRef} from "react";
import {agencyOutlineButton, agencyPrimaryButton} from "@/components/agency/AgencyListKit";
import {cn} from "@/lib/utils";
import {AdminBackHeader} from "@/pages/super-admin/components/AdminBackHeader";
import { adminDangerOutlineButton } from "@/pages/super-admin/components/adminStyles";
import {useToast} from "@/hooks/use-toast";
import {useNavigate, useLocation} from "react-router";
import {Routes} from "@/routes/constants";
import {ArrowRight, ArrowLeft, Bookmark} from "lucide-react";
import {
    useCreateAgencyWithUserMutation, useLazyGetAgencyQuery,
    useLazyGetDraftAgencyQuery,
    useSaveDraftMutation, useUpdateAgencyMutation,
    useUploadAgencyFileMutation, useGetServicesQuery,
    type CreateAgencyWithUserPayloadAgency,
    type CreateAgencyWithUserPayloadUser
} from "./api";
import {UserType} from "@/utils/auth/types/user.types";
import {SaveDraftModal} from "./SaveDraftModal";
import Step1AgencyIdentity from "@/pages/super-admin/agencies/components/StepOne";
import { APP_TIME_ZONE } from "@/lib/shift-time";
import Step3Leadership from "@/pages/super-admin/agencies/components/StepTwo";
import Step5Operational from "@/pages/super-admin/agencies/components/StepThree";
import Step6AISettings from "@/pages/super-admin/agencies/components/StepFour";
import Step8Branding from "@/pages/super-admin/agencies/components/StepFive";
import Step9Billing from "@/pages/super-admin/agencies/components/StepSix";
import Step10Subscription from "@/pages/super-admin/agencies/components/StepSeven";
import {GetDraftAgencyResponse} from "@/pages/super-admin/agencies/apiTypes";
import {useAuth} from "@/utils/auth";
import {useDispatch} from "react-redux";
import {resetSuperAdminCaches} from "@/pages/super-admin/user-access-control/resetSuperAdminCaches";
import {finalizeAgencyCreation} from "./agencyCreationAccessRefresh";
import {
    dismissAgencyAccessRefreshWarning,
    showAgencyAccessRefreshWarning,
} from "./agencyAccessRefreshToast";
import { toCanonicalUsPayrollPhone } from "@/lib/agency/agency-profile-payload";
import { validateCompanySetup } from "@/features/payroll/forms/companySetupValidation";

export interface AgencyFormData {
    // Step 1: Agency Identity Information
    agencyName: string;
    legalBusinessName: string;
    dba: string;
    agencyType: string;
    timezone: string;
    npi: string;
    providerId: string;
    medicaidProviderId: string;

    // Step 2: Contact Information
    primaryAddress: string;
    county_or_state: string;
    zipCode: string;
    mainPhone: string;
    supportEmail: string;
    websiteUrl: string;

    // Step 3: Leadership & Admin Contacts
    userName: string;
    userPhone: string;
    userEmail: string;
    userPassword: string;

    // Supported client types (DDD / HHA)
    supportedClientTypes: ("ddd" | "hha" | "sc")[];

    // Step 4: Service Configuration
    services: string[];
    serviceCodeMapping: Record<string, any>;
    evvSettings: Record<string, any>;

    // Step 5: Operational Settings
    schedulingRules: string;
    maxShiftPerDay: string;
    travelTimeRules: string;
    travelTimeRate: number;
    mileageSettings: string;
    mileageRate: number;
    incidentReportingSettings: string;
    whoReceivesNotifications: string;
    expenseReportSettings: string;
    allowedFileTypes: string[];
    allowRecurringSchedules: boolean;
    allowOverlappingVisits: boolean;
    offerMileageReimbursements: boolean;
    realtimeGpsTracking: boolean;

    // Step 6: AI Settings & Permissions
    aiNotesReview: boolean;
    aiPlanOfCareBuilder: boolean;
    aiScheduleOptimizer: boolean;
    aiDataCleaner: boolean;
    aiBillingValidator: boolean;

    // Step 7: Document Requirements
    requireIds: boolean;
    requireSsn: boolean;
    requireResume: boolean;
    requireCertificates: boolean;
    requireTrainings: boolean;
    requireClearances: boolean;
    expiryRules: boolean;
    autoReminders: boolean;
    reminderFrequency: string;
    whoReceivesReminders: string;

    // Step 10: Subscription & Licensing
    subscriptionTier: string;
    addOns: string[];

    // Step 8: Branding Setup
    logo: File | null;
    themeColor: string;
    letterhead: File | null;

    // Step 9: Billing Configuration
    billingFormat: string;
    dddFormat: string;
    hhaExchangeFormat: string;
    allowCustomReport: boolean;
    invoiceName: string;
    invoiceEmail: string;
    invoiceFax: string;
    payrollSystemIntegration: string;
    quickBooks: string;
    adp: string;
    paycheck: string;

    // Step 11: Security & Compliance
    permissionTemplates: boolean;
    auditRetentionPeriod: string;
    auditRetentionPeriodNumber: string;
    planStartDate: string;
    planEndDate: string | null;
    referralCode: string;
}

const hydrateUsNationalPhone = (value: string | undefined) => /^\+1\d{10}$/.test(value ?? "") ? value!.slice(2) : value ?? "";

const STEPS = [
    {
        id: 1,
        number: 1,
        title: "Agency Identity Information",
        description: "These fields uniquely identify the agency in the system.",
        requiredFields: [
            "agencyName",
            "agencyType",
            "primaryAddress",
            "county_or_state",
            "zipCode",
            "mainPhone",
            "supportEmail",
        ]
    },
    {
        id: 2,
        number: 2,
        title: "Leadership & Admin Contacts",
        description: "Defines the default Super Admin for the agency.",
        requiredFields: [
            "userName",
            "userPhone",
            "userEmail",
            "userPassword",
            "supportedClientTypes",
            "services"
        ]
    },
    {
        id: 3,
        number: 5,
        title: "Operational Settings",
        description: "Defines how the agency operates internally.",
        requiredFields: [
            // "schedulingRules",
            "maxShiftPerDay",
            "travelTimeRules",
            // "mileageSettings",
            "mileageRate",
            // "incidentReportingSettings",
            // "expenseReportSettings",
            "allowedFileTypes",
            "allowRecurringSchedules",
            "allowOverlappingVisits",
            "offerMileageReimbursements",
            "realtimeGpsTracking"
        ]
    },
    {
        id: 4,
        number: 6,
        title: "AI Settings & Permissions",
        description: "What AI features are enabled for the agency.",
        requiredFields: []
    },
    {
        id: 5,
        number: 8,
        title: "Branding Setup",
        description: "Aesthetic and identity settings.",
        requiredFields: [
            "logo",
            // "themeColor",
            // "letterhead"
        ]
    },
    {
        id: 6,
        number: 9,
        title: "Billing Configuration",
        description: "Needed for Timesheets, Invoices, and Exports.",
        requiredFields: [
            "billingFormat",
            // "dddFormat",
            // "hhaExchangeFormat",
            // "allowCustomReport",
            "invoiceName",
            // "invoiceEmail",
            // "paycheck"
        ]
    },
    {
        id: 7,
        number: 10,
        title: "Subscription & Licensing Setup",
        description: "Defines how the agency pays and what tier they belong to.",
        requiredFields: [
            "subscriptionTier",
            "auditRetentionPeriod",
            "auditRetentionPeriodNumber",
            "planStartDate",
        ]
    },
];

export default function AddAgencyWizard() {
    const dispatch = useDispatch();
    const {user, refreshProfile} = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [currentStep, setCurrentStep] = useState(1);
    const [isSavingDraft, setIsSavingDraft] = useState(false);
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [imagesPreview, setImagesPreview] = useState<{
        logo: string | null;
        letterHead: string | null;
    }>({
        logo: null,
        letterHead: null,
    })
    const {toast} = useToast();

    const [createAgencyWithUser, {isLoading: isCreating}] = useCreateAgencyWithUserMutation();
    const [createDraft, {isLoading: isDrafting}] = useSaveDraftMutation();
    const [uploadFile, {isLoading: isUploading}] = useUploadAgencyFileMutation();
    const [getDraftAgency, {data: draft}] = useLazyGetDraftAgencyQuery();
    const [getAgency, {data: currentAgency}] = useLazyGetAgencyQuery();
    const [updateAgency, {isLoading: isUpdating}] = useUpdateAgencyMutation();
    const {data: services} = useGetServicesQuery("shouldPopulate=false&return=name,code,program");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const isSaving = isSubmitting || isCreating || isUploading || isSavingDraft || isUpdating;
    const draftId = new URLSearchParams(location.search).get("draftId");
    const agencyId = new URLSearchParams(location.search).get("agencyId");

    const [fieldsWithErrors, setFieldsWithErrors] = useState<string[]>([]);

    const [formData, setFormData] = useState<AgencyFormData>({
        agencyName: "",
        legalBusinessName: "",
        dba: "",
        agencyType: "",
        timezone: APP_TIME_ZONE,
        npi: "",
        providerId: "",
        medicaidProviderId: "",
        primaryAddress: "",
        county_or_state: "",
        zipCode: "",
        mainPhone: "",
        supportEmail: "",
        websiteUrl: "",
        userName: "",
        userPhone: "",
        userEmail: "",
        userPassword: "",
        supportedClientTypes: [],
        services: [],
        serviceCodeMapping: {},
        evvSettings: {},
        schedulingRules: "",
        maxShiftPerDay: "5",
        travelTimeRules: "",
        travelTimeRate: 7.25,
        mileageSettings: "",
        mileageRate: 0,
        incidentReportingSettings: "",
        whoReceivesNotifications: "",
        expenseReportSettings: "",
        allowedFileTypes: [],
        allowRecurringSchedules: false,
        allowOverlappingVisits: false,
        offerMileageReimbursements: false,
        realtimeGpsTracking: false,
        aiNotesReview: false,
        aiPlanOfCareBuilder: false,
        aiScheduleOptimizer: false,
        aiDataCleaner: false,
        aiBillingValidator: false,
        requireIds: false,
        requireSsn: false,
        requireResume: false,
        requireCertificates: false,
        requireTrainings: false,
        requireClearances: false,
        expiryRules: false,
        autoReminders: false,
        reminderFrequency: "",
        whoReceivesReminders: "",
        subscriptionTier: "basic",
        addOns: [],
        logo: null,
        themeColor: "#2B82FF",
        letterhead: null,
        billingFormat: "",
        dddFormat: "",
        hhaExchangeFormat: "",
        allowCustomReport: false,
        invoiceName: "",
        invoiceEmail: "",
        invoiceFax: "",
        payrollSystemIntegration: "",
        quickBooks: "",
        adp: "",
        paycheck: "",
        permissionTemplates: false,
        auditRetentionPeriod: "monthly",
        auditRetentionPeriodNumber: "",
        planStartDate: "",
        planEndDate: null,
        referralCode: "",
    });

    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const editBaselineRef = useRef<AgencyFormData | null>(null);

    const snapshotFormData = (value: AgencyFormData): AgencyFormData => {
        const snapshot = (entry: any): any => {
            if (entry instanceof File) return entry;
            if (Array.isArray(entry)) return entry.map(snapshot);
            if (entry && typeof entry === "object") {
                return Object.fromEntries(Object.entries(entry).map(([key, nested]) => [key, snapshot(nested)]));
            }
            return entry;
        };
        return snapshot(value);
    };

    const setFormDataBasedOnAPIResponse = (
        responseData: GetDraftAgencyResponse
    ) => {
        const hydratedFormData: AgencyFormData = {
            // Step 1: Agency Identity Information
            agencyName: responseData.agencyData?.name || "",
            legalBusinessName: responseData.agencyData?.legalBusinessName || "",
            dba: responseData.agencyData?.dba || "",
            agencyType: responseData.agencyData?.agencyType || "",
            timezone: APP_TIME_ZONE,
            npi: responseData.agencyData?.npi || "",
            providerId: responseData.agencyData?.providerId ?? "",
            medicaidProviderId: responseData.agencyData?.medicaidProviderId || "",
            // Step 2: Contact Information
            supportEmail: responseData.agencyData?.email || "",
            mainPhone: hydrateUsNationalPhone(responseData.agencyData?.phone),
            primaryAddress: responseData.agencyData?.address || "",
            county_or_state: responseData.agencyData?.state || "",
            zipCode: responseData.agencyData?.zipCode || "",
            websiteUrl: responseData.agencyData?.website || "",
            // Step 3: Leadership & Admin Contacts
            userName: responseData.user?.fullName || "",
            userPhone: responseData.user?.phone || "",
            userEmail: responseData.user?.email || "",
            userPassword: responseData.user?.password || "",
            // Supported client types (DDD / HHA)
            supportedClientTypes: responseData.agencyData?.supportedClientTypes || [],
            // Step 4: Service Configuration
            services: responseData.agencyData?.services || [],
            serviceCodeMapping: responseData.agencyData?.serviceCodeMapping || {},
            evvSettings: responseData.agencyData?.evvSettings || {},
            // Step 5: Operational Settings
            schedulingRules: responseData.agencyData?.schedulingRules || "",
            maxShiftPerDay: responseData.agencyData?.maxShiftPerDay?.toString() || "",
            travelTimeRules: responseData.agencyData?.travelTimeRules || "",
            travelTimeRate: responseData.agencyData?.travelTimeRate ?? 7.25,
            mileageSettings: responseData.agencyData?.mileageSettings || "",
            mileageRate: responseData.agencyData?.mileageRate || 0,
            incidentReportingSettings: responseData.agencyData?.incidentReportingSettings || "",
            whoReceivesNotifications: responseData.agencyData?.whoReceivesNotifications || "",
            expenseReportSettings: responseData.agencyData?.expenseReportSettings || "",
            allowedFileTypes: responseData.agencyData?.allowedFileTypes || [],
            allowRecurringSchedules: responseData.agencyData?.allowRecurringSchedules || false,
            allowOverlappingVisits: responseData.agencyData?.allowOverlappingVisits || false,
            offerMileageReimbursements: responseData.agencyData?.offerMileageReimbursements || false,
            realtimeGpsTracking: responseData.agencyData?.realtimeGpsTracking || false,
            // Step 6: AI Settings & Permissions
            aiNotesReview: responseData.agencyData?.aiNotesReview || false,
            aiPlanOfCareBuilder: responseData.agencyData?.aiPlanOfCareBuilder || false,
            aiScheduleOptimizer: responseData.agencyData?.aiScheduleOptimizer || false,
            aiDataCleaner: responseData.agencyData?.aiDataCleaner || false,
            aiBillingValidator: responseData.agencyData?.aiBillingValidator || false,
            // Step 7: Document Requirements
            requireIds: responseData.agencyData?.requireIds || false,
            requireSsn: responseData.agencyData?.requireSsn || false,
            requireResume: responseData.agencyData?.requireResume || false,
            requireCertificates: responseData.agencyData?.requireCertificates || false,
            requireTrainings: responseData.agencyData?.requireTrainings || false,
            requireClearances: responseData.agencyData?.requireClearances || false,
            expiryRules: responseData.agencyData?.expiryRules || false,
            autoReminders: responseData.agencyData?.autoReminders || false,
            reminderFrequency: responseData.agencyData?.reminderFrequency || "",
            whoReceivesReminders: responseData.agencyData?.whoReceivesReminders || "",
            // Step 8: Branding Setup
            logo: null,
            themeColor: responseData.agencyData?.themeColor || "",
            letterhead: null,
            // Step 9: Billing Configuration
            billingFormat: responseData.agencyData?.billingFormat || "",
            dddFormat: responseData.agencyData?.dddFormat || "",
            hhaExchangeFormat: responseData.agencyData?.hhaExchangeFormat || "",
            allowCustomReport: responseData.agencyData?.allowCustomReport || false,
            invoiceName: responseData.agencyData?.invoiceName || "",
            invoiceEmail: responseData.agencyData?.invoiceEmail || "",
            invoiceFax: responseData.agencyData?.invoiceFax || "",
            payrollSystemIntegration: responseData.agencyData?.payrollSystemIntegration || "",
            quickBooks: responseData.agencyData?.quickBooks || "",
            adp: responseData.agencyData?.adp || "",
            paycheck: responseData.agencyData?.paycheck || "",
            // Step 10: Subscription & Licensing
            subscriptionTier: responseData.agencyData?.subscriptionTier || "",
            addOns: responseData.agencyData?.addOns || [],
            // Step 11: Security & Compliance
            permissionTemplates: responseData.agencyData?.permissionTemplates || false,
            auditRetentionPeriod: responseData.agencyData?.auditRetentionPeriod || "",
            auditRetentionPeriodNumber: responseData.agencyData?.auditRetentionPeriodNumber || "",
            planEndDate: responseData.agencyData?.planEndDate || null,
            planStartDate: responseData.agencyData?.planStartDate || "",
            referralCode: responseData.agencyData?.referralCode || "",
        };
        setFormData(hydratedFormData);
        if (agencyId) editBaselineRef.current = snapshotFormData(hydratedFormData);
        setImagesPreview({
            logo: responseData.agencyData?.logo || "",
            letterHead: responseData.agencyData?.letterhead || "",
        });
        setAgreedToTerms(true);
    }

    // Load saved draft data if editing
    useEffect(() => {
        if (draftId) getDraftAgency(draftId);
    }, [draftId]);

    useEffect(() => {
        if (agencyId) getAgency(agencyId);
    }, [agencyId]);

    useEffect(() => {
        if (draft) setFormDataBasedOnAPIResponse(draft);
    }, [draft]);

    useEffect(() => {
        if (currentAgency) setFormDataBasedOnAPIResponse(currentAgency);
    }, [currentAgency]);

    const handleInputChange = (field: keyof AgencyFormData, value: any) => {
        setFormData((prev) => ({...prev, [field]: value}));
        setFieldsWithErrors((prev) => prev.filter((f) => f !== field));
    };

    const isEditFieldDirty = (field: keyof AgencyFormData) => {
        const baseline = editBaselineRef.current;
        if (baseline === null) return false;
        const current = formData[field];
        const initial = baseline[field];
        if (current instanceof File || initial instanceof File) return current !== initial;
        return JSON.stringify(current) !== JSON.stringify(initial);
    };

    // Upload logo/letterhead files (if newly selected) and return their URLs.
    const uploadBrandingAssets = async (targetAgencyId: string): Promise<{ logoUrl: string; letterheadUrl: string }> => {
        let logoUrl = formData.logo ? (typeof formData.logo === 'string' ? formData.logo : '') : '';
        if (formData.logo && typeof formData.logo !== 'string') {
            const logoResult = await uploadFile({ agencyId: targetAgencyId, file: formData.logo, fileType: 'logo' }).unwrap();
            logoUrl = logoResult.url;
        }

        let letterheadUrl = formData.letterhead ? (typeof formData.letterhead === 'string' ? formData.letterhead : '') : '';
        if (formData.letterhead && typeof formData.letterhead !== 'string') {
            const letterheadResult = await uploadFile({ agencyId: targetAgencyId, file: formData.letterhead, fileType: 'letterhead' }).unwrap();
            letterheadUrl = letterheadResult.url;
        }

        return { logoUrl, letterheadUrl };
    };

    // Single source of truth for the agency payload built from the current form data.
    const identityErrors = () => validateCompanySetup({
        ...(!agencyId || isEditFieldDirty("mainPhone") ? {phone: formData.mainPhone} : {}),
        ...(!agencyId || isEditFieldDirty("websiteUrl") ? {website: formData.websiteUrl} : {}),
    });

    const buildAgencyPayload = (
        logoUrl: string,
        letterheadUrl: string,
    ): CreateAgencyWithUserPayloadAgency => ({
        name: formData.agencyName,
        legalBusinessName: formData.legalBusinessName,
        dba: formData.dba,
        agencyType: formData.agencyType,
        // Every agency runs on Eastern time; the API stores it whatever is sent.
        timezone: APP_TIME_ZONE,
        npi: formData.npi,
        providerId: formData.providerId,
        medicaidProviderId: formData.medicaidProviderId,
        email: formData.supportEmail,
        phone: toCanonicalUsPayrollPhone(formData.mainPhone) ?? "",
        address: formData.primaryAddress,
        state: formData.county_or_state,
        zipCode: formData.zipCode,
        website: formData.websiteUrl,
        supportedClientTypes: formData.supportedClientTypes,
        services: formData.services,
        serviceCodeMapping: formData.serviceCodeMapping,
        evvSettings: formData.evvSettings,
        schedulingRules: formData.schedulingRules,
        maxShiftPerDay: parseInt(formData.maxShiftPerDay),
        travelTimeRules: formData.travelTimeRules,
        travelTimeRate: formData.travelTimeRate,
        mileageSettings: formData.mileageSettings,
        mileageRate: formData.mileageRate,
        incidentReportingSettings: formData.incidentReportingSettings,
        whoReceivesNotifications: formData.whoReceivesNotifications,
        expenseReportSettings: formData.expenseReportSettings,
        allowedFileTypes: formData.allowedFileTypes,
        allowRecurringSchedules: formData.allowRecurringSchedules,
        allowOverlappingVisits: formData.allowOverlappingVisits,
        offerMileageReimbursements: formData.offerMileageReimbursements,
        realtimeGpsTracking: formData.realtimeGpsTracking,
        aiNotesReview: formData.aiNotesReview,
        aiPlanOfCareBuilder: formData.aiPlanOfCareBuilder,
        aiScheduleOptimizer: formData.aiScheduleOptimizer,
        aiDataCleaner: formData.aiDataCleaner,
        aiBillingValidator: formData.aiBillingValidator,
        requireIds: formData.requireIds,
        requireSsn: formData.requireSsn,
        requireResume: formData.requireResume,
        requireCertificates: formData.requireCertificates,
        requireTrainings: formData.requireTrainings,
        requireClearances: formData.requireClearances,
        expiryRules: formData.expiryRules,
        autoReminders: formData.autoReminders,
        reminderFrequency: formData.reminderFrequency,
        whoReceivesReminders: formData.whoReceivesReminders,
        logo: logoUrl,
        themeColor: formData.themeColor,
        letterhead: letterheadUrl,
        primaryColor: formData.themeColor,
        billingFormat: formData.billingFormat,
        dddFormat: formData.dddFormat,
        hhaExchangeFormat: formData.hhaExchangeFormat,
        allowCustomReport: formData.allowCustomReport,
        invoiceName: formData.invoiceName,
        invoiceEmail: formData.invoiceEmail,
        invoiceFax: formData.invoiceFax,
        payrollSystemIntegration: formData.payrollSystemIntegration,
        quickBooks: formData.quickBooks,
        adp: formData.adp,
        paycheck: formData.paycheck,
        subscriptionTier: formData.subscriptionTier,
        addOns: formData.addOns,
        permissionTemplates: formData.permissionTemplates,
        auditRetentionPeriod: formData.auditRetentionPeriod,
        auditRetentionPeriodNumber: formData.auditRetentionPeriodNumber,
        planStartDate: formData.planStartDate,
        planEndDate: formData.planEndDate,
        ...(formData.referralCode.trim() && !agencyId
            ? { referralCode: formData.referralCode.trim().toUpperCase() }
            : {}),
    });

    const buildUserPayload = (): CreateAgencyWithUserPayloadUser => ({
        fullName: formData.userName,
        email: formData.userEmail,
        password: formData.userPassword,
        phone: formData.userPhone,
        userType: UserType.AGENCY,
    });

    const buildSparseAgencyPayload = (branding: { logoUrl?: string; letterheadUrl?: string }) => {
        const agency: Partial<CreateAgencyWithUserPayloadAgency> = {};
        if (isEditFieldDirty("agencyName")) agency.name = formData.agencyName;
        if (isEditFieldDirty("legalBusinessName")) agency.legalBusinessName = formData.legalBusinessName;
        if (isEditFieldDirty("dba")) agency.dba = formData.dba;
        if (isEditFieldDirty("agencyType")) agency.agencyType = formData.agencyType;
        if (isEditFieldDirty("npi")) agency.npi = formData.npi;
        if (isEditFieldDirty("providerId")) agency.providerId = formData.providerId;
        if (isEditFieldDirty("medicaidProviderId")) agency.medicaidProviderId = formData.medicaidProviderId;
        if (isEditFieldDirty("supportEmail")) agency.email = formData.supportEmail;
        if (isEditFieldDirty("mainPhone")) agency.phone = toCanonicalUsPayrollPhone(formData.mainPhone) ?? "";
        if (isEditFieldDirty("primaryAddress")) agency.address = formData.primaryAddress;
        if (isEditFieldDirty("county_or_state")) agency.state = formData.county_or_state;
        if (isEditFieldDirty("zipCode")) agency.zipCode = formData.zipCode;
        if (isEditFieldDirty("websiteUrl")) agency.website = formData.websiteUrl;
        if (isEditFieldDirty("supportedClientTypes")) agency.supportedClientTypes = formData.supportedClientTypes;
        if (isEditFieldDirty("services")) agency.services = formData.services;
        if (isEditFieldDirty("serviceCodeMapping")) agency.serviceCodeMapping = formData.serviceCodeMapping;
        if (isEditFieldDirty("evvSettings")) agency.evvSettings = formData.evvSettings;
        if (isEditFieldDirty("schedulingRules")) agency.schedulingRules = formData.schedulingRules;
        if (isEditFieldDirty("maxShiftPerDay")) agency.maxShiftPerDay = parseInt(formData.maxShiftPerDay);
        if (isEditFieldDirty("travelTimeRules")) agency.travelTimeRules = formData.travelTimeRules;
        if (isEditFieldDirty("travelTimeRate")) agency.travelTimeRate = formData.travelTimeRate;
        if (isEditFieldDirty("mileageSettings")) agency.mileageSettings = formData.mileageSettings;
        if (isEditFieldDirty("mileageRate")) agency.mileageRate = formData.mileageRate;
        if (isEditFieldDirty("incidentReportingSettings")) agency.incidentReportingSettings = formData.incidentReportingSettings;
        if (isEditFieldDirty("whoReceivesNotifications")) agency.whoReceivesNotifications = formData.whoReceivesNotifications;
        if (isEditFieldDirty("expenseReportSettings")) agency.expenseReportSettings = formData.expenseReportSettings;
        if (isEditFieldDirty("allowedFileTypes")) agency.allowedFileTypes = formData.allowedFileTypes;
        if (isEditFieldDirty("allowRecurringSchedules")) agency.allowRecurringSchedules = formData.allowRecurringSchedules;
        if (isEditFieldDirty("allowOverlappingVisits")) agency.allowOverlappingVisits = formData.allowOverlappingVisits;
        if (isEditFieldDirty("offerMileageReimbursements")) agency.offerMileageReimbursements = formData.offerMileageReimbursements;
        if (isEditFieldDirty("realtimeGpsTracking")) agency.realtimeGpsTracking = formData.realtimeGpsTracking;
        if (isEditFieldDirty("aiNotesReview")) agency.aiNotesReview = formData.aiNotesReview;
        if (isEditFieldDirty("aiPlanOfCareBuilder")) agency.aiPlanOfCareBuilder = formData.aiPlanOfCareBuilder;
        if (isEditFieldDirty("aiScheduleOptimizer")) agency.aiScheduleOptimizer = formData.aiScheduleOptimizer;
        if (isEditFieldDirty("aiDataCleaner")) agency.aiDataCleaner = formData.aiDataCleaner;
        if (isEditFieldDirty("aiBillingValidator")) agency.aiBillingValidator = formData.aiBillingValidator;
        if (isEditFieldDirty("requireIds")) agency.requireIds = formData.requireIds;
        if (isEditFieldDirty("requireSsn")) agency.requireSsn = formData.requireSsn;
        if (isEditFieldDirty("requireResume")) agency.requireResume = formData.requireResume;
        if (isEditFieldDirty("requireCertificates")) agency.requireCertificates = formData.requireCertificates;
        if (isEditFieldDirty("requireTrainings")) agency.requireTrainings = formData.requireTrainings;
        if (isEditFieldDirty("requireClearances")) agency.requireClearances = formData.requireClearances;
        if (isEditFieldDirty("expiryRules")) agency.expiryRules = formData.expiryRules;
        if (isEditFieldDirty("autoReminders")) agency.autoReminders = formData.autoReminders;
        if (isEditFieldDirty("reminderFrequency")) agency.reminderFrequency = formData.reminderFrequency;
        if (isEditFieldDirty("whoReceivesReminders")) agency.whoReceivesReminders = formData.whoReceivesReminders;
        if (isEditFieldDirty("logo") && branding.logoUrl !== undefined) agency.logo = branding.logoUrl;
        if (isEditFieldDirty("themeColor")) { agency.themeColor = formData.themeColor; agency.primaryColor = formData.themeColor; }
        if (isEditFieldDirty("letterhead") && branding.letterheadUrl !== undefined) agency.letterhead = branding.letterheadUrl;
        if (isEditFieldDirty("billingFormat")) agency.billingFormat = formData.billingFormat;
        if (isEditFieldDirty("dddFormat")) agency.dddFormat = formData.dddFormat;
        if (isEditFieldDirty("hhaExchangeFormat")) agency.hhaExchangeFormat = formData.hhaExchangeFormat;
        if (isEditFieldDirty("allowCustomReport")) agency.allowCustomReport = formData.allowCustomReport;
        if (isEditFieldDirty("invoiceName")) agency.invoiceName = formData.invoiceName;
        if (isEditFieldDirty("invoiceEmail")) agency.invoiceEmail = formData.invoiceEmail;
        if (isEditFieldDirty("invoiceFax")) agency.invoiceFax = formData.invoiceFax;
        if (isEditFieldDirty("payrollSystemIntegration")) agency.payrollSystemIntegration = formData.payrollSystemIntegration;
        if (isEditFieldDirty("quickBooks")) agency.quickBooks = formData.quickBooks;
        if (isEditFieldDirty("adp")) agency.adp = formData.adp;
        if (isEditFieldDirty("paycheck")) agency.paycheck = formData.paycheck;
        if (isEditFieldDirty("subscriptionTier")) agency.subscriptionTier = formData.subscriptionTier;
        if (isEditFieldDirty("addOns")) agency.addOns = formData.addOns;
        if (isEditFieldDirty("permissionTemplates")) agency.permissionTemplates = formData.permissionTemplates;
        if (isEditFieldDirty("auditRetentionPeriod")) agency.auditRetentionPeriod = formData.auditRetentionPeriod;
        if (isEditFieldDirty("auditRetentionPeriodNumber")) agency.auditRetentionPeriodNumber = formData.auditRetentionPeriodNumber;
        if (isEditFieldDirty("planStartDate")) agency.planStartDate = formData.planStartDate;
        if (isEditFieldDirty("planEndDate")) agency.planEndDate = formData.planEndDate;
        return agency;
    };

    const buildSparseUserPayload = (): Partial<CreateAgencyWithUserPayloadUser> | undefined => {
        const user: Partial<CreateAgencyWithUserPayloadUser> = {};
        if (isEditFieldDirty("userName")) user.fullName = formData.userName;
        if (isEditFieldDirty("userEmail")) user.email = formData.userEmail;
        if (isEditFieldDirty("userPassword")) user.password = formData.userPassword;
        if (isEditFieldDirty("userPhone")) user.phone = formData.userPhone;
        return Object.keys(user).length ? user : undefined;
    };

    // Edit mode: persist the current form data to the agency document at any
    // stage. The backend PATCH preserves existing values for fields left blank,
    // so this is a safe partial update (no full-form validation required).
    const handleSaveEdit = async () => {
        if (!agencyId) return;
        const contactErrors = identityErrors();
        if (Object.keys(contactErrors).length > 0) {
            setCurrentStep(1);
            setFieldsWithErrors(Object.keys(contactErrors));
            toast({ title: "Check agency contact information", description: Object.values(contactErrors)[0], variant: "destructive" });
            return;
        }
        try {
            let branding: { logoUrl?: string; letterheadUrl?: string } = {};
            if (isEditFieldDirty("logo") || isEditFieldDirty("letterhead")) {
                const uploaded = await uploadBrandingAssets(agencyId);
                branding = {
                    ...(isEditFieldDirty("logo") ? {logoUrl: uploaded.logoUrl} : {}),
                    ...(isEditFieldDirty("letterhead") ? {letterheadUrl: uploaded.letterheadUrl} : {}),
                };
            }
            const agency = buildSparseAgencyPayload(branding);
            const sparseUser = buildSparseUserPayload();
            if (Object.keys(agency).length === 0 && !sparseUser) return;
            await updateAgency({
                agencyId,
                data: {
                    agency,
                    ...(sparseUser ? {user: sparseUser} : {}),
                },
            }).unwrap();
            editBaselineRef.current = snapshotFormData(formData);
            toast({
                title: "Changes Saved",
                description: "Agency information has been updated.",
            });
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.data?.error || error?.message || "Failed to update agency",
                variant: "destructive",
            });
        }
    };

    const handleSaveDraft = async (saveName: string) => {
        const contactErrors = identityErrors();
        if (Object.keys(contactErrors).length > 0) {
            setCurrentStep(1);
            setFieldsWithErrors(Object.keys(contactErrors));
            toast({ title: "Check agency contact information", description: Object.values(contactErrors)[0], variant: "destructive" });
            return;
        }
        try {
            // Drafts have no agency ID. Upload new files only after creation.
            const logoUrl = typeof formData.logo === 'string' ? formData.logo : '';
            const letterheadUrl = typeof formData.letterhead === 'string' ? formData.letterhead : '';
            await createDraft({
                agency: buildAgencyPayload(logoUrl, letterheadUrl),
                user: buildUserPayload(),
                name: saveName,
            }).unwrap();

            setShowSaveModal(false);
            toast({
                title: "Draft Saved",
                description: `"${saveName}" has been saved successfully.${formData.logo instanceof File || formData.letterhead instanceof File ? " Reselect new branding files when reopening this draft." : ""}`,
            });
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to save draft",
                variant: "destructive",
            });
        } finally {
            setIsSavingDraft(false);
        }
    };

    const validateCurrentStep = (): { isValid: boolean; missingFields: string[] } => {
        const currentStepConfig = STEPS.find(step => step.id === currentStep);
        if (!currentStepConfig || !currentStepConfig.requiredFields?.length) {
            return { isValid: true, missingFields: [] };
        }

        const missingFields = currentStepConfig.requiredFields.filter(field => {
            if (field === "userPassword" && !!agencyId) return false;
            if (field === "logo" && imagesPreview.logo && !!agencyId) return false;
            if (field === "letterhead" && imagesPreview.letterHead && !!agencyId) return false;
            const value = formData[field as keyof AgencyFormData];
            return value === '' || value === null || value === undefined || 
                   (Array.isArray(value) && value.length === 0);
        });

        setFieldsWithErrors(missingFields);

        return {
            isValid: missingFields.length === 0,
            missingFields
        };
    };

    const handleNext = () => {
        const contactErrors = identityErrors();
        if (currentStep === 1 && Object.keys(contactErrors).length > 0) {
            setFieldsWithErrors(Object.keys(contactErrors));
            toast({ title: "Check agency contact information", description: Object.values(contactErrors)[0], variant: "destructive" });
            return;
        }
        const { isValid, missingFields } = validateCurrentStep();

        if (!isValid) {
            // Format field names for display (add spaces before capital letters and capitalize first letter)
            const formattedFields = missingFields.map(field =>
                field.replace(/([A-Z])/g, ' $1')
                     .replace(/^./, str => str.toUpperCase())
                     .trim()
            );
            
            toast({
                title: "Missing Required Fields",
                description: `Please fill in the following required fields: ${formattedFields.join(', ')}`,
                variant: "destructive",
            });
            return;
        }

        if (currentStep < STEPS.length) {
            setCurrentStep(currentStep + 1);
        }
    };

    const handleBack = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleSubmit = async () => {
        if (agencyId) {
            await handleSaveEdit();
            return;
        }
        const contactErrors = identityErrors();
        if (Object.keys(contactErrors).length > 0) {
            setCurrentStep(1);
            setFieldsWithErrors(Object.keys(contactErrors));
            toast({ title: "Check agency contact information", description: Object.values(contactErrors)[0], variant: "destructive" });
            return;
        }
        // Validate all steps before submission
        for (let i = 0; i < STEPS.length; i++) {
            const step = STEPS[i];
            if (step.requiredFields?.length) {
                const missingFields = step.requiredFields.filter(field => {
                    if (field === "userPassword" && !!agencyId) return false;
                    if (field === "logo" && imagesPreview.logo && !!agencyId) return false;
                    if (field === "letterhead" && imagesPreview.letterHead && !!agencyId) return false;
                    const value = formData[field as keyof AgencyFormData];
                    return value === '' || value === null || value === undefined || 
                           (Array.isArray(value) && value.length === 0);
                });

                if (missingFields.length > 0) {
                    // Format field names for display
                    const formattedFields = missingFields.map(field => 
                        field.replace(/([A-Z])/g, ' $1')
                             .replace(/^./, str => str.toUpperCase())
                             .trim()
                    );

                    setCurrentStep(i + 1); // Navigate to the step with missing fields
                    toast({
                        title: `Step ${i + 1} Incomplete`,
                        description: `Please fill in the following required fields: ${formattedFields.join(', ')}`,
                        variant: "destructive",
                    });
                    setFieldsWithErrors(missingFields);
                    return;
                }
            }
        }

        if (!agreedToTerms) {
            toast({
                title: "Agreement Required",
                description: "Please confirm that all information is correct",
                variant: "destructive",
            });
            return;
        }

        setIsSubmitting(true);
        try {
            const created = await createAgencyWithUser({
                agency: buildAgencyPayload(
                    typeof formData.logo === 'string' ? formData.logo : '',
                    typeof formData.letterhead === 'string' ? formData.letterhead : '',
                ),
                user: buildUserPayload(),
            }).unwrap();
            const createdId = created.agency.id;
            let brandingFailed = false;
            try {
                if (formData.logo instanceof File || formData.letterhead instanceof File) {
                    const { logoUrl, letterheadUrl } = await uploadBrandingAssets(createdId);
                    await updateAgency({
                        agencyId: createdId,
                        data: { agency: { logo: logoUrl, letterhead: letterheadUrl } },
                    }).unwrap();
                }
            } catch {
                brandingFailed = true;
            }
            const referralFailed = created.referral?.success === false;
            const referralErrorDetail =
                typeof created.referral?.error === "string" && created.referral.error.trim()
                    ? created.referral.error.trim().replace(/\.$/, "")
                    : undefined;
            await finalizeAgencyCreation({
                isRestricted: user?.profile?.agencyScope === "selected",
                showSuccess: () => {
                    if (brandingFailed) {
                        toast({
                            title: "Agency created; branding needs attention",
                            description:
                                "The agency was created, but its branding could not be saved. Reselect the files in Branding Setup and save changes.",
                            variant: "destructive",
                        });
                    } else if (!referralFailed) {
                        toast({
                            title: "Success",
                            description: "Agency created successfully",
                        });
                    }
                    if (referralFailed) {
                        toast({
                            title: "Agency created; referral attribution failed",
                            description: referralErrorDetail
                                ? `The agency was created, but referral attribution failed (${referralErrorDetail}). Contact support or an administrator to attach a referral within the 30-day grace window.`
                                : "The agency was created, but referral attribution failed. Contact support or an administrator to attach a referral within the 30-day grace window.",
                            variant: "warning",
                        });
                    }
                },
                navigate: () => navigate(brandingFailed
                    ? location.pathname + "?agencyId=" + encodeURIComponent(createdId)
                    : Routes.superAdmin.agencies, { replace: true }),
                refreshProfile,
                resetCaches: () => resetSuperAdminCaches(dispatch),
                onRefreshFailure: () => showAgencyAccessRefreshWarning(refreshProfile, () => resetSuperAdminCaches(dispatch)),
                onRefreshSuccess: dismissAgencyAccessRefreshWarning,
            });
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.data?.error || error?.message || "Failed to create agency",
                variant: "destructive",
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCancel = () => {
        navigate(-1);
    };

    const currentStepData = STEPS.find((s) => s.id === currentStep);
    const submitButtonText = () => {
        if (!isSaving) {
            if (!!agencyId) return "Edit Agency"
            else return "Create Agency"
        } else {
            return "Saving..."
        }
    }

    const isLastStep = currentStep >= STEPS.length;

    return (
        <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
            <AdminBackHeader
                title={agencyId ? "Edit Agency" : "Add New Agency"}
                description={currentStepData ? `Step ${currentStepData.number} of ${STEPS.length}` : undefined}
                backLabel={agencyId ? "Back to agency" : "Back to agency directory"}
                onBack={() => navigate(agencyId ? Routes.superAdmin.agencyView.replace(":id", agencyId) : Routes.superAdmin.agencies)}
                actions={
                    <button type="button" className={agencyOutlineButton} onClick={() => navigate(Routes.superAdmin.savedAgencies)}>
                        <Bookmark aria-hidden="true" className="h-4 w-4"/>
                        Saved agencies
                    </button>
                }
            />

            <ol aria-label="Steps" className="grid gap-1.5" style={{gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))`}}>
                {STEPS.map((step) => (
                    <li
                        key={step.id}
                        aria-current={step.id === currentStep ? "step" : undefined}
                        title={step.title}
                        className={cn(
                            "h-1.5 rounded-full",
                            step.id < currentStep ? "bg-[#007679] dark:bg-[#0f7e7d]" : step.id === currentStep ? "bg-[#003839] dark:bg-[#7fd3d3]" : "bg-[#e4e7ea] dark:bg-white/10",
                        )}
                    >
                        <span className="sr-only">{step.number}. {step.title}</span>
                    </li>
                ))}
            </ol>

            <section className="rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b]">
                {currentStepData && (
                    <div className="border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
                        <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">
                            {currentStepData.number}. {currentStepData.title}
                        </h2>
                        <p className="mt-0.5 text-[14px] text-[#5b636b] dark:text-[#9aa4a8]">{currentStepData.description}</p>
                    </div>
                )}
                <div className="px-5 py-5">
                    {currentStep === 1 && <Step1AgencyIdentity
                        formData={formData}
                        onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                    />}
                    {currentStep === 2 && <Step3Leadership
                        formData={formData} onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                        services={services?.services || []}
                    />}
                    {currentStep === 3 && <Step5Operational
                        formData={formData} onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                    />}
                    {currentStep === 4 && <Step6AISettings
                        formData={formData} onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                    />}
                    {currentStep === 5 && <Step8Branding
                        formData={formData} onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                        imagesPreview={imagesPreview}
                    />}
                    {currentStep === 6 && <Step9Billing
                        formData={formData}
                        onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                    />}
                    {currentStep === 7 && <Step10Subscription
                        formData={formData}
                        onChange={handleInputChange}
                        fieldsWithErrors={fieldsWithErrors}
                        isEditing={!!agencyId}
                    />}
                </div>

                <div className="flex flex-col gap-4 border-t border-[#eceef0] px-5 py-4 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-2.5">
                        <input
                            type="checkbox"
                            id="terms"
                            checked={agreedToTerms}
                            onChange={(e) => setAgreedToTerms(e.target.checked)}
                            className="h-4 w-4 cursor-pointer rounded border-[#dcdfe2] accent-[#007679] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]"
                        />
                        <label htmlFor="terms" className="cursor-pointer text-[14px] text-[#10141a] dark:text-[#f4f6f7]">
                            I hereby declared that all the information are correct
                        </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button type="button" onClick={handleCancel} disabled={isSaving} className={adminDangerOutlineButton}>
                            Cancel
                        </button>
                        <button type="button" onClick={() => (agencyId ? handleSaveEdit() : setShowSaveModal(true))} disabled={isSaving} className={agencyOutlineButton}>
                            {isSaving ? "Saving..." : agencyId ? "Save Changes" : "Save"}
                        </button>
                        {currentStep > 1 && (
                            <button type="button" onClick={handleBack} disabled={isSaving} className={agencyOutlineButton}>
                                <ArrowLeft aria-hidden="true" className="h-4 w-4"/>
                                Back
                            </button>
                        )}
                        {!isLastStep ? (
                            <button type="button" onClick={handleNext} disabled={isSaving} className={agencyPrimaryButton}>
                                Next
                                <ArrowRight aria-hidden="true" className="h-4 w-4"/>
                            </button>
                        ) : (
                            <button type="button" onClick={handleSubmit} disabled={isSaving || !agreedToTerms} className={agencyPrimaryButton}>
                                {submitButtonText()}
                            </button>
                        )}
                    </div>
                </div>
            </section>

            <SaveDraftModal
                open={showSaveModal}
                onOpenChange={setShowSaveModal}
                onSave={handleSaveDraft}
                isLoading={isDrafting}
            />
        </div>
    );
}
