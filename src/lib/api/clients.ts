import type { AssignmentReviewEnvelope } from "./assignment-review";
/**
 * Clients and Services API Service
 * Handles all API calls related to clients assigned to the user
 */

import axiosClient from '../axios';
import { ApiResponse } from '@/lib/api-types';
import { createApi } from "@reduxjs/toolkit/query/react";
import { customBaseQuery } from "@/lib/baseQuery";
import type { Coverage, SplitMode } from "@/lib/coverage";

export type ClientType = "ddd" | "hha";

export type ChecklistStatus = 'not_uploaded' | 'multiple_files' | 'needs_review' | 'expired' | 'expires_today' | 'on_file' | 'on_file_no_expiry';
export type ChecklistReason = 'invalid_reference' | 'malformed_entry' | 'invalid_issued_date' | 'invalid_expiry_date' | 'ambiguous_issued_date' | 'ambiguous_expiry_date' | 'reversed_dates' | 'invalid_timezone';
export type ChecklistEntry = {
  documentIndex: number; issuedDate: string | null; expiryDate: string | null;
  status: Exclude<ChecklistStatus, 'multiple_files'>; reasonCode: ChecklistReason | null; warningCode?: ChecklistReason;
};
export type ChecklistRow = {
  key: 'isp' | 'pcpt' | 'sdr' | 'form485' | 'poc' | 'physicianOrders' | 'clinicalAssessment';
  status: ChecklistStatus; reasonCode: ChecklistReason | null; entries: ChecklistEntry[];
};
export type Checklist = { evaluatedAt: string; timezone: string | null; localDate: string | null } & (
  { state: 'ready'; warningCode?: 'malformed_entry'; groups: Array<{ program: 'ddd' | 'hha'; rows: ChecklistRow[] }> }
  | { state: 'unavailable'; reasonCode: 'invalid_programs' | 'invalid_documents' | 'evaluation_failed'; groups: [] }
);

/** Whether a client's services bill the provider (claims) or the payer/family (out of pocket). */
export type ClientBillingDirection = "claims" | "out-of-pocket";

/** Out-of-pocket bill-to: who pays and where the invoice is emailed. */
export interface ClientOutOfPocketPayer {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  relationshipToClient?: string | null;
}

/**
 * Client interface
 * Represents a client/consumer in the care system
 */
export type ClientAcuityRequirements = { enabled: boolean; types: Array<'medication' | 'behavioral'> };

export type MedicationSupportSettings = { underMedication: boolean; trainingRequired: boolean };

export type ScEnrollment = {
  program: "SP" | "CCP";
  hasGuardian: boolean;
  familyMemberParticipates: boolean;
  familyMemberName?: string;
  familyMemberRelationship?: string;
  eligibility: { medicaid: boolean; functional: boolean; financial: boolean; njResident: boolean; documents: boolean; requirements: boolean };
  agreementSummaryReviewed: true;
  participantSignature: string;
  participantSignatureImage: string;
  guardianSignature?: string;
  guardianSignatureImage?: string;
  familySignature?: string;
  familySignatureImage?: string;
  signedOn: string;
};

export type ScAssessment = {
  answer: "yes" | "pending" | "unavailable";
  njcatStatus: string;
  assessmentDate: string;
  assessmentSource: string;
  determinationDate: string;
  effectiveDate: string;
  tierLetterAvailable: string;
};

export type ScAssessmentHistoryEntry = {
  id: string;
  assessment: ScAssessment;
  tier: string;
  submittedAt: string;
  submittedBy: string;
};

/** Where a service row's program came from: the agency's choice, the SDR name, or the code. */
export type ServiceProgramSource = "set" | "name" | "code" | null;

export interface Client {
  /**
   * DDD only, computed by the API on every read: the program (ci, day, prevoc, se,
   * respite, cbs, is) of each service row, keyed by row id. Null key = not a program.
   */
  serviceProgramKeys?: Record<string, { key: string | null; source: ServiceProgramSource }>;
  /** Set when the client was created straight from a folder upload; cleared once reviewed. */
  importReview?: { source: "folder_upload"; status: "needs_review" | "reviewed"; folderName?: string; notes?: string[] };
  scEnrollment?: ScEnrollment;
  scAssessment?: ScAssessment;
  scAssessmentHistory?: ScAssessmentHistoryEntry[];
  scOutcomes?: ClientOutcome[];
  medicationSupportSettings?: MedicationSupportSettings;
  acuityRequirements?: ClientAcuityRequirements;
  documentChecklist?: Checklist;
  servicePrograms?: ("ddd" | "hha" | "sc")[];
  // Core identifiers
  id: string;
  type?: ClientType;
  billingDirection?: ClientBillingDirection;
  outOfPocketPayer?: ClientOutOfPocketPayer | null;
  /** Default coverage for this client's new shifts/rides; a per-line value overrides it. */
  defaultCoverage?: Coverage;
  defaultSplitMode?: SplitMode | null;
  defaultSplitValue?: number | null;
  firstName?: string;
  lastName?: string;
  middleName?: string;
  gender?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string | { _seconds?: number; _nanoseconds?: number } | Date;
  profileImage?: string;

  // DSP information
  primaryDsp?: ClientDsp;
  secondaryDsps?: ClientDsp[];

  // Address information
  location?: { lat: string; lon: string };
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  countyState?: string;
  primaryAddress?: Address;
  payrollServiceLocations?: ClientPayrollServiceLocation[];
  secondaryAddress?: Address;
  languagePreference?: string;
  communicationMethod?: string;
  medicaidId?: string;
  dddId?: string;
  preferredName?: string;
  maritalStatus?: string;
  medicareId?: string;
  homeInfo?: ClientHhaHomeInfo;
  referralInfo?: ClientHhaReferralInfo;
  ssn?: string;
  tier?: string;
  /** MSRT roster "Admission Date". Civil date, YYYY-MM-DD. */
  admissionDate?: string;
  /** MSRT roster "Acuity?": none | behavioral | medical | both. */
  acuity?: string;
  billingRate?: string;
  /**
   * Flat list derived from `outcomes` on the server for each read. Omit from create/update payloads.
   */
  services?: ClientService[];
  /** Canonical nested outcome groups (each owns `services[]`). */
  outcomes?: ClientOutcome[];
  hhaAuthorizations?: ClientHhaAuthorization[];
  ispOutcomes?: string;
  ispMetadata?: ClientIspMetadata;
  ispPeriod?: ClientIspPeriod | null;
  guardians?: ClientGuardianContactRow[];
  careTeam?: ClientCareTeamContact[];
  insuranceInfo?: ClientHhaInsuranceInfo[];
  hhaServiceRequest?: ClientHhaServiceRequest;
  /** When the API nests guardian rows under `guardianInfo`. */
  guardianInfo?: ClientGuardianInfo;

  // Add Client wizard sections (Stage 2–7)
  guardianName?: string;
  guardianRelationship?: string;
  guardianEmail?: string;
  guardianPhone?: string;
  guardianAddress?: string;
  supportCoordinatorName?: string;
  supportCoordinatorId?: string | null;
  supportCoordinatorAgency?: string;
  supportCoordinatorContact?: string;
  healthcareSafety?: ClientHealthcareSafety;
  documents?: ClientDocument[];
  // Flattened healthcare fields (when stored at top level)
  medicalConditions?: string[];
  allergies?: string[];
  dietaryRestrictions?: string[];
  seizurePlan?: string;
  mobilitySupportNeeds?: string[];
  behaviorSupportPlan?: string;
  communicationNeeds?: string[];
  emergencyProtocols?: string;
  diagnosis?: string;
  healthHazards?: string;
  nutritionNotes?: string;
  selfCareNeeds?: ClientAdlSupportNeed[];
  physicianInfo?: ClientHhaPhysicianInfo;
  fallRisk?: ClientYesNo;
  specialPrecautions?: string;
  evvVisitConfig?: ClientEvvVisitConfig;
  goalsAndEmergency?: ClientGoalsAndEmergency;
  medications?: ClientMedicationRow[];
  emergencyBackupPlan?: ClientEmergencyBackupPlan;
  emergencyContacts?: ClientEmergencyContactRow[];
  employmentStatus?: string;
  employmentPlan?: string;
  votingPlan?: string;
  systemAiAndAudit?: ClientSystemAiAndAudit;
  teamMembers?: ClientTeamMember[];
  caregiverPreferences?: ClientHhaCaregiverPreferences;

  // Family portal access contacts
  familyPortalContacts?: FamilyPortalContact[];

  // Agency relationship
  agencyId?: string;
  agency?: Agency;

  // Status and dates
  status?: 'active' | 'inactive' | 'pending' | 'archived';
  createdAt?: string | { _seconds?: number; _nanoseconds?: number } | Date;
  updatedAt?: string | { _seconds?: number; _nanoseconds?: number } | Date;

  // HHA Form 485 grace tracking (server-managed; see backend utils/form485.js)
  form485UnsignedActivatedAt?: string | { _seconds?: number; _nanoseconds?: number } | Date;
  form485DeactivatedAt?: string | { _seconds?: number; _nanoseconds?: number } | Date;
}

/**
 * Add Client Wizard Models (Stage 1–7)
 * These mirror the fields collected in the Add Client flow.
 * NOTE: Backend support may be incremental; keep fields optional on requests.
 */
export interface ClientServiceSdrDetails {
  deliveryMethods?: string[];
  supportTasks?: string[];
  frequency?: string;
  duration?: string;
  setting?: string;
  staffing?: string;
  source?: {
    outcomeStatement?: string;
    serviceName?: string;
    serviceCode?: string;
    provider?: string;
    claimsSource?: string;
  };
  importedAt?: string;
}

export interface ClientService {
  id: string;
  name: string;
  code: string;
  hours?: string;
  totalHours?: string;
  staffRate?: string;
  payType?: "hourly" | "15-min" | "daily" | "mile";
  clientRate?: string;
  clientPayType?: "hourly" | "15-min" | "daily" | "mile";
  ispEffectiveDate?: string;
  cprRequired?: boolean;
  startAuthDate?: string;
  endAuthDate?: string;
  pcptDate?: string;
  sdrStartDate?: string;
  sdrEndDate?: string;
  provider?: string;
  location?: string;
  claimsSource?: string;
  /** Billing modifier from the HHA authorization (e.g. EPSDT/UA on PDN variants). */
  modifier?: string;
  /** Service catalog category (e.g. "Personal Care"); drives HHA note-type selection. */
  serviceType?: string;
  /** Goal for this service, sourced from the HHA authorization. */
  serviceGoal?: string;
  unitType?: string;
  frequency?: string;
  totalUnits?: string;
  totalCost?: string;
  evvStatus?: string;
  evvDescription?: string;
  /** How this client's service is documented, when set on the row (wins over evvStatus). */
  evvMode?: "required" | "exempt" | "intermittent" | null;
  narrative?: string;
  procedureName?: string;
  sdrPriorAuthorization?: Partial<{
    startDate: string;
    endDate: string;
    paNumber: string;
    approvedUnitsTillDate: string;
  }>;
  sdrWeeklyDistribution?: Partial<{
    standardLine: string;
    rows: Array<Partial<{ weekRange: string; units: string; hours: string }>>;
  }>;
  /** Structured SDR breakdown (from import or API). */
  sdrDetails?: ClientServiceSdrDetails;
  /** Direct support staff assigned to this service (id + name). */
  assignedDsps?: ClientDsp[];
  /** ISP outcome statements for this service (derived / legacy flat row). */
  outcomes?: string[];
}

/** Canonical outcome group: outcome statement owns nested service authorization rows. */
export interface ClientOutcome {
  id: string;
  statement: string;
  services: ClientService[];
}

export interface ClientInsuranceDetail {
  type?: string;
  name?: string;
  idGroup?: string;
  caseManager?: string;
  contact?: string;
}

export interface ClientIspMetadata {
  planId?: string;
  planType?: string;
  planPrintDate?: string;
  program?: string;
  waiverEnrollmentDate?: string;
  dddStatus?: string;
  medicaidType?: string;
  insuranceDetails?: ClientInsuranceDetail[];
}

export interface ClientIspPeriod { startDate: string; endDate: string }

export interface FamilyPortalContact {
  /**
   * Server-set stable id. Present on contacts added through the family portal
   * (see `familyPortalApi` in `family-portal.ts`); may be absent on ones added
   * here by agency staff, since this tab still replaces the whole array via
   * `updateClient` rather than calling that API.
   */
  id?: string;
  name: string;
  /** Either of these identifies the contact at sign-in; at least one is required. */
  primaryPhone?: string;
  email?: string;
  relationship?: string;
  /** Server-set: the family member who granted this access, if it was granted from the family portal rather than added here. */
  addedBy?: string;
  addedAt?: string;
}

export interface ClientGuardianContactRow {
  id?: string;
  name?: string;
  relationship?: string;
  email?: string;
  primaryPhone?: string;
  secondaryPhone?: string;
  address?: string;
  priority?: number;
  supportCoordinatorName?: string;
  supportCoordinatorAgency?: string;
  supportCoordinatorContact?: string;
  isLegalGuardian?: ClientYesNo;
  hasPowerOfAttorney?: ClientYesNo;
}

export interface ClientCareTeamContact {
  role?: string;
  name?: string;
  agency?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface ClientGuardianInfo {
  guardianName?: string;
  guardianRelationship?: string;
  guardianEmail?: string;
  guardianPhone?: string;
  guardianAddress?: string;
  supportCoordinatorName?: string;
  supportCoordinatorAgency?: string;
  supportCoordinatorContact?: string;
  guardians?: ClientGuardianContactRow[];
  careTeam?: ClientCareTeamContact[];
}

export interface ClientHhaReferralInfo {
  source?: string;
  date?: string;
  organization?: string;
  contactPerson?: string;
  contactNumber?: string;
}

export interface ClientHhaHomeInfo {
  apartmentNumber?: string;
  county?: string;
  accessInstructions?: string;
  homeType?: string;
}

export interface ClientHhaInsuranceInfo {
  id?: string;
  type?: "primary" | "secondary";
  company?: string;
  memberId?: string;
  groupNumber?: string;
  effectiveDate?: string;
  authorizationRequired?: ClientYesNo;
}

export interface ClientHhaServiceRequest {
  requestedServices?: string[];
  daysNeeded?: string[];
  startDate?: string;
  preferredTime?: string;
  hoursRequested?: string;
}

export interface ClientHhaAuthorization {
  id?: string;
  authorizationNumber?: string;
  serviceId?: string;
  serviceName?: string;
  serviceCode?: string;
  approvedHours?: string;
  startDate?: string;
  endDate?: string;
  payerSource?: string;
  rate?: string;
  unitType?: string;
  serviceType?: string;
  /** Goal for this service, shown on the HHA Service Activity Log note. */
  goal?: string;
  modifier?: string;
  evvMode?: ClientService["evvMode"];
  clientPayType?: ClientService["payType"];
  staffRate?: string;
  payType?: ClientService["payType"];
  assignedDsps?: ClientDsp[];
}

export interface ClientHhaPhysicianInfo {
  name?: string;
  npi?: string;
  phone?: string;
  fax?: string;
  address?: string;
}

export interface ClientHhaCaregiverPreferences {
  languagePreference?: string;
  smokingAllowed?: ClientYesNo;
  petInHome?: ClientYesNo;
  liftAssistanceRequired?: ClientYesNo;
  vehicleRequired?: ClientYesNo;
  specialSkillsNeeded?: string;
}

export interface ClientAdlSupportNeed {
  domain?: string;
  levelOfSupport?: string;
  notes?: string;
}

export interface ClientHealthcareSafety {
  medicalConditions?: string[];
  allergies?: string[];
  dietaryRestrictions?: string[];
  seizurePlan?: string;
  mobilitySupportNeeds?: string[];
  behaviorSupportPlan?: string;
  communicationNeeds?: string[];
  emergencyProtocols?: string;
  diagnosis?: string;
  healthHazards?: string;
  nutritionNotes?: string;
  selfCareNeeds?: ClientAdlSupportNeed[];
  physicianInfo?: ClientHhaPhysicianInfo;
  fallRisk?: ClientYesNo;
  specialPrecautions?: string;
}

export type ClientDocumentKey =
  | "aenf"
  | "isp"
  | "pcpt"
  | "poc"
  | "sdr"
  | "bsp"
  | "medicalDocs"
  | "consents"
  | "physicianOrders"
  | "insuranceCards"
  | "medicaidCard"
  | "medicareCard"
  | "idCard"
  | "guardianshipDocs"
  | "assessmentForms"
  | "clinicalAssessment"
  | "form485"
  | "hospitalDischarge"
  | "ids"
  | "scDocuments";

export interface ClientDocument {
  key: ClientDocumentKey;
  title?: string;
  fileName?: string;
  url?: string;
  issuedOnDate?: string;
  expiryDate?: string;
  autoReminder?: boolean;
  source?: string;
  provider?: string;
  category?: "ISP" | "Assessment" | "Tier" | "SDR" | "PA" | "Enrollment" | "Other";
  /** Form 485 only: whether the uploaded copy is signed (default false/unsigned). */
  signed?: boolean;
}

/**
 * Upload response for client document files
 */
export interface ClientDocumentUploadResult {
  fileName: string;
  fileSize: number;
  fileType: string;
  url: string;
  storagePath: string;
  uploadedAt: string;
}

export type ClientYesNo = "yes" | "no" | "";

export interface ClientEvvVisitConfig {
  evvRequirement?: ClientYesNo;
  primaryVisitLocationGps?: ClientYesNo;
  allowedSecondaryLocations?: ClientYesNo;
  minShiftLength?: string;
  maxShiftLength?: string;
  backToBackAllowed?: ClientYesNo;
  travelTimeAllowed?: ClientYesNo;
}

export type ClientAutoCheckKey = "compliance" | "training" | "background" | "expired";

/**
 * DSP (Direct Support Professional) interface
 * Represents a DSP assigned to a client
 */
export interface ClientDsp {
  id: string;
  name: string;
}

export interface ClientMedicationRow {
  name?: string;
  dosage?: string;
  frequency?: string;
  notes?: string;
  selfAdminister?: boolean;
}

export interface ClientEmergencyBackupPlan {
  pers?: ClientYesNo;
  providerManagedSetting?: ClientYesNo;
  advanceDirective?: ClientYesNo;
  proxyDecisionMaker?: ClientYesNo;
  narrative?: string;
}

export interface ClientEmergencyContactRow {
  name?: string;
  relationship?: string;
  primaryPhone?: string;
  secondaryPhone?: string;
  hospitalPreference?: string;
  emergencyProtocol?: string;
  priority?: number;
}

export interface ClientTeamMember {
  name?: string;
  relationship?: string;
  contact?: string;
}

export interface ClientGoalsAndEmergency {
  // Goals
  clientGoals?: string;
  communityGoals?: string;
  dailyLivingGoals?: string;
  behavioralGoals?: string;
  skillBuildingGoals?: string;
  ispOutcomes?: string;
  targetBehaviors?: string;
  supportStrategies?: string;

  // Emergency
  emergencyName?: string;
  emergencyRelationship?: string;
  primaryPhone?: string;
  secondaryPhone?: string;
  hospitalPreference?: string;
  emergencyProtocol?: string;
  medicationList?: string;

  medications?: ClientMedicationRow[];
  emergencyBackupPlan?: ClientEmergencyBackupPlan;
  emergencyContacts?: ClientEmergencyContactRow[];
  employmentStatus?: string;
  employmentPlan?: string;
  votingPlan?: string;
}

export type ClientAuditCycle = "monthly" | "quarterly";

export interface ClientSystemAiAndAudit {
  aiNotesReview?: boolean;
  aiPlanOfCareBuilder?: boolean;
  aiGoalTracking?: boolean;
  expiringDocsReminder?: boolean;
  renewalsReminder?: boolean;
  auditCycle?: ClientAuditCycle;
  assignedQaStaff?: string;
  requiredVisitDocumentation?: string;
  notesReviewRules?: string;
  billingValidationRules?: string;
  teamMembers?: ClientTeamMember[];
}

export interface Agency {
  id: string;
  name: string;
}

/**
 * List Clients Response (new format)
 */
export interface ListClientsResponse {
  success: boolean;
  agency?: Agency;
  clients: Client[];
  total: number;
  count: number;
  pagination?: { fetchedCount?: number };
}

/**
 * List Agency Clients Response (new format)
 */
export interface ListAgencyClientsResponse {
  success: boolean,
  count: number;
  agencyId: string;
  clients: Client[];
  pagination: {
    limit: number;
    offset: number;
    count: number;
    fetchedCount?: number;
  }
}

/**
 * Clients Response (legacy format for backward compatibility)
 */
export interface ClientsResponse {
  data: Client[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Client statistics
 */
export interface ClientStats {
  active: number;
  inactive: number;
  total: number;
  unassigned?: number;
  caseloadByCoordinator?: Record<string, number>;
}

/**
 * Client statistics API response
 */
export interface ClientStatsResponse {
  success: boolean;
  stats: ClientStats;
}

/**
 * List Clients Query Parameters
 */
export interface ListClientsParams {
  agencyId?: string; // Required for employees
  type?: ClientType | "sc";
  mode?: "ddd" | "hha" | "sc";
  assignment?: "unassigned" | "coordinator" | "available";
  coordinatorId?: string;
  coordinatorName?: string;
  brief?: boolean;
  status?: 'active' | 'inactive' | 'pending' | 'archived';
  service?: string;
  search?: string;
  limit?: number;
  offset?: number;
  all?: boolean;
  agency?: boolean;
  signal?: AbortSignal;
}

export interface Address {
  address?: string;
  location?: { lat: string; lon: string };
  countyState?: string;
  zipCode?: string;
  line1?: string;
  line2?: string | null;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface ClientPayrollServiceLocation { source: "primaryAddress" | "secondaryAddress"; attestedActualServiceLocation: true; effectiveFrom: string; }

/**
 * Create Client Request
 */
export interface CreateClientRequest {
  importReview?: import('./client-import-review').ClientImportReviewInput;
  scEnrollment?: ScEnrollment;
  scOutcomes?: ClientOutcome[];
  medicationSupportSettings?: MedicationSupportSettings;
  acuityRequirements?: ClientAcuityRequirements;
  servicePrograms?: ("ddd" | "hha" | "sc")[];
  agencyId?: string;
  type?: ClientType;
  billingDirection?: ClientBillingDirection;
  outOfPocketPayer?: ClientOutOfPocketPayer | null;
  /** Default coverage for this client's new shifts/rides; a per-line value overrides it. */
  defaultCoverage?: Coverage;
  defaultSplitMode?: SplitMode | null;
  defaultSplitValue?: number | null;
  /** Sent on the wizard's final save so completed onboardings activate immediately. */
  status?: 'active' | 'inactive' | 'pending' | 'archived';
  firstName?: string;
  lastName?: string;
  middleName?: string;
  gender?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  location?: { lat: string; lon: string };
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  countyState?: string;
  primaryAddress?: Address;
  payrollServiceLocations?: ClientPayrollServiceLocation[];
  secondaryAddress?: Address;
  languagePreference?: string;
  communicationMethod?: string;
  medicaidId?: string;
  dddId?: string;
  preferredName?: string;
  maritalStatus?: string;
  medicareId?: string;
  homeInfo?: ClientHhaHomeInfo;
  referralInfo?: ClientHhaReferralInfo;
  ssn?: string;
  tier?: string;
  admissionDate?: string;
  acuity?: string;
  service?: string;
  serviceCode?: string;
  billingRate?: string;
  outcomes?: ClientOutcome[];
  hhaAuthorizations?: ClientHhaAuthorization[];
  ispMetadata?: ClientIspMetadata;
  ispPeriod?: ClientIspPeriod | null;
  guardians?: ClientGuardianContactRow[];
  careTeam?: ClientCareTeamContact[];
  insuranceInfo?: ClientHhaInsuranceInfo[];
  hhaServiceRequest?: ClientHhaServiceRequest;

  /**
   * Flattened wizard fields (Stage 2–7)
   * (Preferred for create/update payloads; stored as top-level fields in Firestore)
   */
  guardianName?: string;
  guardianRelationship?: string;
  guardianEmail?: string;
  guardianPhone?: string;
  guardianAddress?: string;
  supportCoordinatorName?: string;
  supportCoordinatorAgency?: string;
  supportCoordinatorContact?: string;

  medicalConditions?: string[];
  allergies?: string[];
  dietaryRestrictions?: string[];
  seizurePlan?: string;
  mobilitySupportNeeds?: string[];
  behaviorSupportPlan?: string;
  communicationNeeds?: string[];
  emergencyProtocols?: string;

  diagnosis?: string;
  healthHazards?: string;
  nutritionNotes?: string;
  selfCareNeeds?: ClientAdlSupportNeed[];
  physicianInfo?: ClientHhaPhysicianInfo;
  fallRisk?: ClientYesNo;
  specialPrecautions?: string;

  evvRequirement?: ClientYesNo;
  primaryVisitLocationGps?: ClientYesNo;
  allowedSecondaryLocations?: ClientYesNo;
  minShiftLength?: string;
  maxShiftLength?: string;
  backToBackAllowed?: ClientYesNo;
  travelTimeAllowed?: ClientYesNo;

  genderPreference?: string;
  requiredCertifications?: string;
  specialConditions?: string;
  prefersFamiliar?: ClientYesNo;
  noMaleFemaleStaff?: ClientYesNo;
  medicalRestrictionsTrained?: ClientYesNo;
  caregiverPreferences?: ClientHhaCaregiverPreferences;
  autoChecks?: Record<ClientAutoCheckKey, boolean>;

  clientGoals?: string;
  communityGoals?: string;
  dailyLivingGoals?: string;
  behavioralGoals?: string;
  skillBuildingGoals?: string;
  ispOutcomes?: string;
  targetBehaviors?: string;
  supportStrategies?: string;

  emergencyName?: string;
  emergencyRelationship?: string;
  primaryPhone?: string;
  secondaryPhone?: string;
  hospitalPreference?: string;
  emergencyProtocol?: string;
  medicationList?: string;

  medications?: ClientMedicationRow[];
  emergencyBackupPlan?: ClientEmergencyBackupPlan;
  emergencyContacts?: ClientEmergencyContactRow[];
  employmentStatus?: string;
  employmentPlan?: string;
  votingPlan?: string;

  aiNotesReview?: boolean;
  aiPlanOfCareBuilder?: boolean;
  aiGoalTracking?: boolean;
  expiringDocsReminder?: boolean;
  renewalsReminder?: boolean;
  auditCycle?: ClientAuditCycle;
  assignedQaStaff?: string;
  requiredVisitDocumentation?: string;
  notesReviewRules?: string;
  billingValidationRules?: string;
  teamMembers?: ClientTeamMember[];
  guardianInfo?: ClientGuardianInfo;
  healthcareSafety?: ClientHealthcareSafety;
  documents?: ClientDocument[];
  evvVisitConfig?: ClientEvvVisitConfig;

  goalsAndEmergency?: ClientGoalsAndEmergency;
  systemAiAndAudit?: ClientSystemAiAndAudit;
}

/**
 * Update Client Request
 */
export interface UpdateClientRequest {
  scEnrollment?: ScEnrollment;
  scAssessment?: ScAssessment;
  scOutcomes?: ClientOutcome[];
  profileImage?: string;
  medicationSupportSettings?: MedicationSupportSettings;
  acuityRequirements?: ClientAcuityRequirements;
  servicePrograms?: ("ddd" | "hha" | "sc")[];
  agencyId?: string;
  type?: ClientType;
  billingDirection?: ClientBillingDirection;
  outOfPocketPayer?: ClientOutOfPocketPayer | null;
  /** Default coverage for this client's new shifts/rides; a per-line value overrides it. */
  defaultCoverage?: Coverage;
  defaultSplitMode?: SplitMode | null;
  defaultSplitValue?: number | null;
  firstName?: string;
  lastName?: string;
  middleName?: string;
  gender?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  location?: { lat: string; lon: string };
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  countyState?: string;
  primaryAddress?: Address;
  payrollServiceLocations?: ClientPayrollServiceLocation[];
  secondaryAddress?: Address;
  languagePreference?: string;
  communicationMethod?: string;
  medicaidId?: string;
  dddId?: string;
  preferredName?: string | null;
  maritalStatus?: string | null;
  medicareId?: string | null;
  homeInfo?: ClientHhaHomeInfo | null;
  referralInfo?: ClientHhaReferralInfo | null;
  ssn?: string;
  tier?: string;
  admissionDate?: string;
  acuity?: string;
  service?: string;
  serviceCode?: string;
  billingRate?: string;
  outcomes?: ClientOutcome[] | null;
  hhaAuthorizations?: ClientHhaAuthorization[] | null;
  ispMetadata?: ClientIspMetadata | null;
  ispPeriod?: ClientIspPeriod | null;
  guardians?: ClientGuardianContactRow[] | null;
  careTeam?: ClientCareTeamContact[] | null;
  insuranceInfo?: ClientHhaInsuranceInfo[] | null;
  hhaServiceRequest?: ClientHhaServiceRequest | null;
  guardianName?: string | null;
  guardianRelationship?: string | null;
  guardianEmail?: string | null;
  guardianPhone?: string | null;
  guardianAddress?: string | null;
  supportCoordinatorName?: string | null;
  supportCoordinatorId?: string | null;
  supportCoordinatorAgency?: string | null;
  supportCoordinatorContact?: string | null;
  medicalConditions?: string[] | null;
  allergies?: string[] | null;
  dietaryRestrictions?: string[] | null;
  seizurePlan?: string | null;
  mobilitySupportNeeds?: string[] | null;
  behaviorSupportPlan?: string | null;
  communicationNeeds?: string[] | null;
  emergencyProtocols?: string | null;
  diagnosis?: string | null;
  healthHazards?: string | null;
  nutritionNotes?: string | null;
  selfCareNeeds?: ClientAdlSupportNeed[] | null;
  physicianInfo?: ClientHhaPhysicianInfo | null;
  fallRisk?: ClientYesNo | null;
  specialPrecautions?: string | null;
  evvRequirement?: ClientYesNo | null;
  primaryVisitLocationGps?: ClientYesNo | null;
  allowedSecondaryLocations?: ClientYesNo | null;
  minShiftLength?: string | null;
  maxShiftLength?: string | null;
  backToBackAllowed?: ClientYesNo | null;
  travelTimeAllowed?: ClientYesNo | null;
  genderPreference?: string | null;
  requiredCertifications?: string | null;
  specialConditions?: string | null;
  prefersFamiliar?: ClientYesNo | null;
  noMaleFemaleStaff?: ClientYesNo | null;
  medicalRestrictionsTrained?: ClientYesNo | null;
  caregiverPreferences?: ClientHhaCaregiverPreferences | null;
  autoChecks?: Record<ClientAutoCheckKey, boolean> | null;
  clientGoals?: string | null;
  communityGoals?: string | null;
  dailyLivingGoals?: string | null;
  behavioralGoals?: string | null;
  skillBuildingGoals?: string | null;
  ispOutcomes?: string | null;
  targetBehaviors?: string | null;
  supportStrategies?: string | null;
  emergencyName?: string | null;
  emergencyRelationship?: string | null;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  hospitalPreference?: string | null;
  emergencyProtocol?: string | null;
  medicationList?: string | null;
  medications?: ClientMedicationRow[] | null;
  emergencyBackupPlan?: ClientEmergencyBackupPlan | null;
  emergencyContacts?: ClientEmergencyContactRow[] | null;
  employmentStatus?: string | null;
  employmentPlan?: string | null;
  votingPlan?: string | null;
  aiNotesReview?: boolean | null;
  aiPlanOfCareBuilder?: boolean | null;
  aiGoalTracking?: boolean | null;
  expiringDocsReminder?: boolean | null;
  renewalsReminder?: boolean | null;
  auditCycle?: ClientAuditCycle | null;
  assignedQaStaff?: string | null;
  requiredVisitDocumentation?: string | null;
  notesReviewRules?: string | null;
  billingValidationRules?: string | null;
  teamMembers?: ClientTeamMember[] | null;
  guardianInfo?: ClientGuardianInfo | null;
  healthcareSafety?: ClientHealthcareSafety | null;
  documents?: ClientDocument[] | null;
  evvVisitConfig?: ClientEvvVisitConfig | null;
  goalsAndEmergency?: ClientGoalsAndEmergency | null;
  systemAiAndAudit?: ClientSystemAiAndAudit | null;
  status?: 'active' | 'inactive' | 'pending' | 'archived';
  familyPortalContacts?: FamilyPortalContact[] | null;
}

/**
 * Seed Clients Request
 */
export interface SeedClientsRequest {
  activeCount?: number;
  inactiveCount?: number;
  pendingCount?: number;
  archivedCount?: number;
  overwrite?: boolean;
}

/**
 * ✅ Create a new agency client
 * Endpoint: POST /clientManagement
 * Agencies default to their own agencyId
 * Employees must supply agencyId
 */
export type ClientMutationResponse = ApiResponse<Client> & Partial<AssignmentReviewEnvelope> & Partial<import('./assignment-decision').AssignmentDecisionEnvelope>;
export async function createClient(data: CreateClientRequest): Promise<Client> {
  return (await createClientWithReview(data)).data;
}
export async function createClientWithReview(data: CreateClientRequest, assignmentAcknowledgments?: import('./assignment-decision').AssignmentAcknowledgment[]): Promise<ClientMutationResponse> {
  try {
    const response = await axiosClient.post<ClientMutationResponse>('/clients', {...data, ...(assignmentAcknowledgments?.length ? {assignmentAcknowledgments} : {})});
    return response.data;
  } catch (error) {
    console.error('Failed to create client for agency.');
    throw error;
  }
}

/**
 * ✅ List agency clients
 * Endpoint: GET /clientManagement
 * Query params: agencyId (required for employees), status, service, search, limit
 */
export async function listAgencyClients(params?: ListClientsParams): Promise<Client[]> {
  try {
    const clients: Client[] = [];
    const limit = params?.limit || 50;
    let offset = params?.offset || 0;
    for (;;) {
      const response = await axiosClient.get<ListAgencyClientsResponse>('/clientManagement', {
        signal: params?.signal,
        params: {
          agencyId: params?.agencyId,
          type: params?.type,
          mode: params?.mode,
          assignment: params?.assignment,
          coordinatorId: params?.coordinatorId,
          coordinatorName: params?.coordinatorName,
          brief: params?.brief,
          status: params?.status,
          service: params?.service,
          search: params?.search,
          limit: params?.limit,
          offset,
        }
      });
      if (!response.data.success) throw new Error('Failed to fetch clients');
      clients.push(...(response.data.clients || []));
      if (!params?.assignment || (response.data.pagination?.fetchedCount ?? 0) < limit) break;
      offset += limit;
    }
    return clients;
  } catch (error) {
    console.error('Failed to fetch clients:', error);
    throw error;
  }
}

export async function saveScCaseload(coordinatorId: string, currentClientIds: string[], selectedClientIds: string[]): Promise<void> {
  const response = await axiosClient.put(`/clientManagement/sc-caseload/${encodeURIComponent(coordinatorId)}`, { currentClientIds, selectedClientIds });
  if (!response.data.success) throw new Error('Failed to save client assignments');
}

/**
 * ✅ Upload a single client document file
 * Endpoint: POST /clients/uploads/:documentType?clientId={clientId}
 */
export async function uploadClientDocument(
  clientId: string,
  documentType: string,
  file: File,
): Promise<ClientDocumentUploadResult> {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await axiosClient.post<ApiResponse<ClientDocumentUploadResult>>(
      `/clients/uploads/${encodeURIComponent(documentType)}`,
      formData,
      {
        params: { clientId },
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

    if (!response.data.success) {
      throw new Error('Failed to upload client document');
    }

    return response.data.data;
  } catch (error) {
    console.error("Failed to upload client document:", error);
    throw error;
  }
}

/**
 * ✅ Get a single client by ID
 * Endpoint: GET /clientManagement/:clientId
 * Employees must supply agencyId via query parameter
 */
export async function getAgencyClientById(clientId: string, options: { signal?: AbortSignal; mode?: 'ddd' | 'hha' | 'sc' | null } = {}): Promise<Client> {
  try {
    const response = await axiosClient.get<ApiResponse<Client>>(`/clientManagement/${clientId}`, { signal: options.signal, params: { mode: options.mode || undefined } });
    return response.data.data;
  } catch (error) {
    console.error(`Failed to fetch client ${clientId}:`, error);
    throw error;
  }
}

/**
 * ✅ List clients
 * Endpoint: GET /clients
 * Query params: agencyId (required for employees), status, service, search, limit
 */
export async function listClients(params?: ListClientsParams): Promise<Client[]> {
  try {
    const clients: Client[] = [];
    const limit = params?.all ? 100 : params?.limit;
    for (let offset = 0; ; offset += limit || 50) {
      const response = await axiosClient.get<ListClientsResponse>('/clients', {
        params: {
          agencyId: params?.agencyId,
          type: params?.type,
          status: params?.status,
          service: params?.service,
          search: params?.search,
          limit,
          offset: params?.all ? offset : undefined,
          agency: params?.agency,
        },
        signal: params?.signal,
      });

      if (!response.data.success) throw new Error('Failed to fetch clients');
      clients.push(...response.data.clients || []);
      if (!params?.all || (response.data.pagination?.fetchedCount ?? response.data.clients.length) < 100) return clients;
      // ponytail: Full-roster fetches stop at 5000 raw clients; use server pagination if an agency grows beyond that.
      if (offset >= 4900) throw new Error('Client roster is too large to load');
    }
  } catch (error) {
    console.error('Failed to fetch clients:', error);
    throw error;
  }
}

/**
 * @deprecated Use listClients instead
 * Get all clients assigned to the current user
 * @param page - Page number for pagination (deprecated, use limit instead)
 * @param pageSize - Number of items per page (deprecated, use limit instead)
 * @returns Promise with clients list
 */
export async function getClients(page: number = 1, pageSize: number = 10): Promise<ClientsResponse> {
  try {
    const response = await axiosClient.get<ClientsResponse>('/clients', {
      params: { limit: pageSize }
    });

    // Transform response to match old format for backward compatibility
    return {
      data: response.data.data,
      total: response.data.total,
      page: page,
      pageSize: pageSize,
    };
  } catch (error) {
    console.error('Failed to fetch clients:', error);
    throw error;
  }
}

/**
 * ✅ Get a single client by ID
 * Endpoint: GET /clients/:clientId
 * Employees must supply agencyId via query parameter
 */
export async function getClientById(
  clientId: string,
  agencyId?: string,
  options: { signal?: AbortSignal; mode?: 'ddd' | 'hha' | 'sc' | null } = {},
): Promise<Client> {
  try {
    const response = await axiosClient.get<{ success: boolean; data: Client }>(`/clients/${clientId}`, {
      params: { agencyId, mode: options.mode || undefined },
      signal: options.signal,
    });

    if (!response.data.success) {
      throw new Error('Client not found');
    }

    return response.data.data;
  } catch (error) {
    console.error(`Failed to fetch client ${clientId}:`, error);
    throw error;
  }
}

/**
 * ✅ Update client information
 * Endpoint: PUT /clients/:clientId
 * agencyId cannot be changed
 * Employees must supply agencyId via query parameter
 */
export async function updateClient(clientId: string, data: UpdateClientRequest, agencyId?: string): Promise<Client> {
  return (await updateClientWithReview(clientId, data, agencyId)).data;
}
export async function updateClientWithReview(clientId: string, data: UpdateClientRequest, agencyId?: string, assignmentAcknowledgments?: import('./assignment-decision').AssignmentAcknowledgment[]): Promise<ClientMutationResponse> {
  try {
    const response = await axiosClient.put<ClientMutationResponse>(`/clients/${clientId}`, {...data, ...(assignmentAcknowledgments?.length ? {assignmentAcknowledgments} : {})}, {
      params: agencyId ? { agencyId } : undefined
    });

    if (!response.data.success) {
      throw new Error('Failed to update client');
    }

    return response.data;
  } catch (err: any) {
    console.error('Failed to update client.');
    throw err;
  }
}

/**
 * ✅ Delete client
 * Endpoint: DELETE /clients/:clientId
 * Employees must supply agencyId via query parameter
 */
export async function deleteClient(clientId: string, agencyId?: string): Promise<{ success: boolean; message: string }> {
  try {
    const response = await axiosClient.delete<{ success: boolean; message: string }>(`/clients/${clientId}`, {
      params: agencyId ? { agencyId } : undefined
    });

    if (!response.data.success) {
      throw new Error('Failed to delete client');
    }

    return response.data;
  } catch (err: any) {
    console.error('deleteClient error:', err);
    throw new Error(err.message || 'Failed to delete client');
  }
}

export type ClientDeletionImpact = { hasShifts: boolean; hasClaims: boolean };

/** Whether a permanent delete would leave shifts or claims without their client. */
export async function getClientDeletionImpact(clientId: string, agencyId?: string, signal?: AbortSignal): Promise<ClientDeletionImpact> {
  const response = await axiosClient.get<{ success: boolean; data: ClientDeletionImpact }>(`/clients/${encodeURIComponent(clientId)}/deletion-impact`, {
    params: agencyId ? { agencyId } : undefined,
    signal,
  });
  return response.data.data;
}

/**
 * ✅ Search clients by name or other criteria
 * Endpoint: GET /clients/search
 * @param query - Search query string
 * @param agencyId - Optional agency ID filter
 * @param type - Optional program filter ("ddd" | "hha") to scope by agency mode
 * @returns Promise with matching clients
 */
export async function searchClients(
  query: string,
  agencyId?: string,
  type?: "ddd" | "hha" | "sc",
): Promise<Client[]> {
  try {
    const response = await axiosClient.get<{ success: boolean; clients: Client[] }>('/clients', {
      params: { search: query, agencyId, ...(type === "sc" ? { mode: type } : { type }) }
    });

    if (!response.data.success) {
      throw new Error('Failed to search clients');
    }

    return response.data.clients || [];
  } catch (error) {
    console.error('Failed to search clients:', error);
    throw error;
  }
}

/**
 * ✅ Get client statistics for an agency
 * Endpoint: GET /clients/stats
 * Query params: agencyId (optional)
 */
export async function getClientStats(agencyId?: string, type?: "sc"): Promise<ClientStats> {
  try {
    const response = await axiosClient.get<ClientStatsResponse>('/clients/stats', {
      params: { agencyId, type },
    });

    if (!response.data.success) {
      throw new Error('Failed to fetch client stats');
    }

    return response.data.stats;
  } catch (err: any) {
    console.error('getClientStats error:', err);
    throw new Error(err.message || 'Failed to fetch client stats');
  }
}

export const clientsApi = createApi({
  reducerPath: "clientsApi",
  baseQuery: customBaseQuery,
  tagTypes: ['Clients', 'ClientStats'],
  keepUnusedDataFor: 300,
  endpoints: (builder) => ({
    listClients: builder.query<
      ListClientsResponse,
      ListClientsParams | void
    >({
      query: (params = {}) => {
        const queryParams = new URLSearchParams();
        if (params?.agencyId) queryParams.append('agencyId', params.agencyId);
        if (params?.type) queryParams.append('type', params.type);
        if (params?.status) queryParams.append('status', params.status);
        if (params?.service) queryParams.append('service', params.service);
        if (params?.search) queryParams.append('search', params.search);
        if (params?.limit) queryParams.append('limit', params.limit.toString());
        if (params?.agency !== undefined) queryParams.append('agency', params.agency.toString());

        return {
          url: `/clients${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "GET",
          requiresAuth: true
        };
      },
      providesTags: ['Clients'],
    }),
    listAgencyClients: builder.query<
      ListAgencyClientsResponse,
      ListClientsParams | void
    >({
      query: (params = {}) => {
        const queryParams = new URLSearchParams();
        if (params?.agencyId) queryParams.append('agencyId', params.agencyId);
        if (params?.status) queryParams.append('status', params.status);
        if (params?.service) queryParams.append('service', params.service);
        if (params?.search) queryParams.append('search', params.search);
        if (params?.type) queryParams.append('type', params.type);
        if (params?.assignment) queryParams.append('assignment', params.assignment);
        if (params?.coordinatorId) queryParams.append('coordinatorId', params.coordinatorId);
        if (params?.coordinatorName) queryParams.append('coordinatorName', params.coordinatorName);
        if (params?.brief !== undefined) queryParams.append('brief', params.brief.toString());
        if (params?.limit) queryParams.append('limit', params.limit.toString());

        return {
          url: `/clientManagement${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "GET",
          requiresAuth: true
        };
      },
      providesTags: ['Clients'],
    }),
    getClient: builder.query<
      { success: boolean; data: Client },
      { clientId: string; agencyId?: string }
    >({
      query: ({ clientId, agencyId }) => {
        const queryParams = new URLSearchParams();
        if (agencyId) queryParams.append('agencyId', agencyId);

        return {
          url: `/clients/${clientId}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "GET",
          requiresAuth: true
        };
      },
      providesTags: (result, error, { clientId }) => [{ type: 'Clients', id: clientId }],
    }),
    getAgencyClient: builder.query<
      { success: boolean; data: Client },
      string
    >({
      query: (clientId) => ({
        url: `/clientManagement/${clientId}`,
        method: "GET",
        requiresAuth: true
      }),
      providesTags: (result, error, clientId) => [{ type: 'Clients', id: clientId }],
    }),
    getClientStats: builder.query<
      ClientStatsResponse,
      { agencyId?: string; type?: string } | string | void
    >({
      query: (arg) => {
        const agencyId = typeof arg === 'string' ? arg : arg?.agencyId;
        const type = typeof arg === 'object' && arg !== null ? arg.type : undefined;
        const queryParams = new URLSearchParams();
        if (agencyId) queryParams.append('agencyId', agencyId);
        if (type) queryParams.append('type', type);

        return {
          url: `/clients/stats${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "GET",
          requiresAuth: true
        };
      },
      providesTags: ['ClientStats'],
    }),
    createClient: builder.mutation<
      { success: boolean; data: Client },
      CreateClientRequest
    >({
      query: (data) => ({
        url: `/clients`,
        method: "POST",
        data,
        requiresAuth: true
      }),
      invalidatesTags: ['Clients', 'ClientStats'],
    }),
    updateClient: builder.mutation<
      { success: boolean; data: Client; assessmentHistoryEntry?: ScAssessmentHistoryEntry },
      { clientId: string; data: UpdateClientRequest; agencyId?: string }
    >({
      query: ({ clientId, data, agencyId }) => {
        const queryParams = new URLSearchParams();
        if (agencyId) queryParams.append('agencyId', agencyId);

        return {
          url: `/clients/${clientId}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "PUT",
          data,
          requiresAuth: true
        };
      },
      invalidatesTags: (result, error, { clientId }) => [
        { type: 'Clients', id: clientId },
        'Clients',
        'ClientStats'
      ],
    }),
    /** Archives the client; with permanent: true it erases the client and its files. */
    deleteClient: builder.mutation<
      { success: boolean; message: string },
      { clientId: string; agencyId?: string; permanent?: boolean }
    >({
      query: ({ clientId, agencyId, permanent }) => {
        const queryParams = new URLSearchParams();
        if (agencyId) queryParams.append('agencyId', agencyId);
        if (permanent) queryParams.append('permanent', 'true');

        return {
          url: `/clients/${clientId}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`,
          method: "DELETE",
          requiresAuth: true
        };
      },
      invalidatesTags: ['Clients', 'ClientStats'],
    }),
  }),
});

export const {
  useListClientsQuery,
  useListAgencyClientsQuery,
  useGetClientQuery,
  useGetAgencyClientQuery,
  useGetClientStatsQuery,
  useCreateClientMutation,
  useUpdateClientMutation,
  useDeleteClientMutation,
} = clientsApi;
