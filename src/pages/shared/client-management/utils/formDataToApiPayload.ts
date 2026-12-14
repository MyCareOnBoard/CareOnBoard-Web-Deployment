import { clientDocumentReplacement } from "./clientDocumentEdits";
import {
  AddClientFormData,
  type HhaAuthorization,
  type HhaInsuranceInfo,
} from "../types/formData";
import { CreateClientRequest } from "@/lib/api/clients";
import {
  wizardOutcomesToApiOutcomes,
} from "./outcomeServices";
import { hasForm485Document } from "./form485GenerationEligibility";

const toIso = (d?: Date) => (d ? d.toISOString() : undefined);
const toCivilDate = (d?: Date) => (d ? d.toISOString().slice(0, 10) : undefined);

function isRealIsoDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

/**
 * The Agency Compliance (MSRT) "Acuity?" column, taken from the documents-step Acuity
 * requirement. Falls back to the stored value when the requirement was never recorded
 * or no type is picked yet.
 */
export function msrtAcuityFromRequirements(
  requirements: AddClientFormData["acuityRequirements"],
  stored: string | undefined,
): string | undefined {
  if (!requirements) return stored || undefined;
  if (!requirements.enabled) return "none";
  const medical = requirements.types.includes("medication");
  const behavioral = requirements.types.includes("behavioral");
  if (medical && behavioral) return "both";
  if (medical) return "medical";
  if (behavioral) return "behavioral";
  return stored || undefined;
}

function structuredPrimaryAddress(s1: AddClientFormData["stage1"]) {
  const value = { line1: s1.line1?.trim(), line2: s1.line2?.trim() || null, city: s1.city?.trim(), state: s1.state?.trim(), postalCode: s1.postalCode?.trim(), country: s1.country?.trim().toUpperCase() };
  return Object.values(value).some((item) => item) ? value : {};
}

function structuredSecondaryAddress(s1: AddClientFormData["stage1"]) {
  const value = { line1: s1.secondaryLine1?.trim(), line2: s1.secondaryLine2?.trim() || null, city: s1.secondaryCity?.trim(), state: s1.secondaryState?.trim(), postalCode: s1.secondaryPostalCode?.trim(), country: s1.secondaryCountry?.trim().toUpperCase() };
  return Object.values(value).some((item) => item) ? value : {};
}

function hasCompleteStructuredPrimaryAddress(s1: AddClientFormData["stage1"]) {
  return Boolean(s1.line1?.trim() && s1.city?.trim() && s1.state?.trim() && s1.postalCode?.trim() && /^[A-Z]{2}$/.test(s1.country?.trim() ?? ""));
}

function hasCompleteStructuredSecondaryAddress(s1: AddClientFormData["stage1"]) {
  return Boolean(s1.secondaryLine1?.trim() && s1.secondaryCity?.trim() && s1.secondaryState?.trim() && s1.secondaryPostalCode?.trim() && /^[A-Z]{2}$/.test(s1.secondaryCountry?.trim() ?? ""));
}

function uniqueServiceLocations(locations: NonNullable<AddClientFormData["stage1"]["payrollServiceLocations"]>) {
  const seen = new Set<string>();
  return locations.filter((location) => {
    if (seen.has(location.source)) return false;
    seen.add(location.source);
    return true;
  }).slice(0, 2);
}

function isMeaningfulHhaInsuranceRow(row: HhaInsuranceInfo): boolean {
  return Boolean(
    row.company?.trim() ||
      row.memberId?.trim() ||
      row.groupNumber?.trim() ||
      row.effectiveDate ||
      row.authorizationRequired,
  );
}

export function isMeaningfulHhaAuthorizationRow(row: HhaAuthorization): boolean {
  return Boolean(
    row.authorizationNumber?.trim() ||
      row.serviceId?.trim() ||
      row.serviceName?.trim() ||
      row.serviceCode?.trim() ||
      row.approvedHours?.trim() ||
      row.startDate ||
      row.endDate ||
      row.payerSource?.trim() ||
      row.rate?.trim() ||
      row.unitType?.trim() ||
      row.staffRate?.trim() ||
      row.payType ||
      (row.assignedDsps?.length ?? 0) > 0,
  );
}

/** Mirrors backend client.schema: rows tied to a service must carry staffRate + payType. */
export function hhaAuthorizationRowMissingPayFields(row: HhaAuthorization): boolean {
  const hasService = Boolean(row.serviceId?.trim() || row.serviceCode?.trim());
  return hasService && (!row.staffRate?.trim() || !row.payType);
}

function sanitizeOptionalEmail(raw: string | undefined): string | undefined {
  const s = raw?.trim() ?? "";
  if (!s) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : undefined;
}

export function formDataToApiPayload(
  formData: AddClientFormData,
  includeAgencyId: boolean = false,
  progressive: boolean = false,
  markComplete: boolean = false
): CreateClientRequest {
  const s1 = formData.stage1;
  const s2 = formData.stage2;
  const s3 = formData.stage3;
  const s4 = formData.stage4;
  const s5 = formData.stage5;
  const s6 = formData.stage6;
  const s7 = formData.stage7;
  const isHhaClient = formData.type === "hha";

  const primaryLocation = s1.location;
  const payrollServiceLocations = s1.payrollServiceLocations && uniqueServiceLocations(s1.payrollServiceLocations);
  for (const serviceLocation of payrollServiceLocations ?? []) {
    if (!isRealIsoDate(serviceLocation.effectiveFrom)) throw new Error("Enter a valid effective date for the actual service-location attestation.");
    if (serviceLocation.source === "primaryAddress" && !hasCompleteStructuredPrimaryAddress(s1)) throw new Error("Select a complete primary address before attesting to the actual service location.");
    if (serviceLocation.source === "secondaryAddress" && !hasCompleteStructuredSecondaryAddress(s1)) throw new Error("Select a complete secondary address before attesting to the actual service location.");
  }
  if (!progressive && (!primaryLocation || !primaryLocation.lat || !primaryLocation.lon)) {
    throw new Error("Please select an address from the suggestions so we can capture coordinates.");
  }

  const outcomesPayload = isHhaClient ? [] : wizardOutcomesToApiOutcomes(s2.outcomes ?? []);
  const hasDddIspMetadata =
    !isHhaClient &&
    Boolean(
      (s1.planId && s1.planId.trim()) ||
        (s1.planType && s1.planType.trim()) ||
        s1.planPrintDate ||
        (s1.program && s1.program.trim()) ||
        s1.waiverEnrollmentDate ||
        (s1.dddStatus && s1.dddStatus.trim()) ||
        (s1.medicaidType && s1.medicaidType.trim()) ||
        (s1.insuranceDetails && s1.insuranceDetails.length > 0),
    );

  if (!progressive && !isHhaClient) {
    const flatForValidation = s2.outcomes?.flatMap((o) => o.services) ?? [];
    const hasInvalidService = flatForValidation.some((svc) => !svc.name || !svc.code);
    if (hasInvalidService) {
      throw new Error(
        "Enter both a service code and service name for each service authorization row.",
      );
    }
  }

  if (!progressive && isHhaClient) {
    const incomplete = (s2.hhaAuthorizations ?? [])
      .filter(isMeaningfulHhaAuthorizationRow)
      .find(hhaAuthorizationRowMissingPayFields);
    if (incomplete) {
      const label =
        incomplete.serviceName?.trim() || incomplete.serviceCode?.trim() || "a service";
      throw new Error(
        `Enter a staff rate and pay type for the authorization covering ${label}.`,
      );
    }
  }

  const defaultCoverage = s2.defaultCoverage;
  const payerEmail = sanitizeOptionalEmail(s2.outOfPocketPayerEmail);
  if (!progressive && s2.outOfPocketPayerEmail?.trim() && !payerEmail) {
    throw new Error("Enter a valid out-of-pocket payer email, or leave it blank.");
  }
  if (!progressive && defaultCoverage === "both") {
    const v = Number(s2.defaultSplitValue);
    if (!Number.isFinite(v) || v < 0 || (s2.defaultSplitMode === "percentage" && v > 100)) {
      throw new Error(
        "Enter how much the payer covers (0–100% or a dollar amount) for split billing.",
      );
    }
  }
  const outOfPocketPayer = {
    name: s2.outOfPocketPayerName?.trim() || undefined,
    email: payerEmail,
    phone: s2.outOfPocketPayerPhone?.trim() || undefined,
    address: s2.outOfPocketPayerAddress?.trim() || undefined,
    relationshipToClient: s2.outOfPocketPayerRelationship?.trim() || undefined,
  };
  const hasOutOfPocketPayer = Object.values(outOfPocketPayer).some(
    (v) => v !== undefined && v !== "",
  );

  const payload: CreateClientRequest = {
    ...(includeAgencyId && formData.agencyId ? { agencyId: formData.agencyId } : {}),
    type: formData.type || "ddd",
    ...(formData.medicationSupportSettings ? {medicationSupportSettings: formData.medicationSupportSettings} : {}),
    ...(formData.acuityRequirements ? {acuityRequirements: formData.acuityRequirements} : {}),
    ...(formData.servicePrograms ? { servicePrograms: formData.servicePrograms } : {}),
    // Coverage drives per-line billing; billingDirection is deprecated (resolver falls back to it).
    ...(defaultCoverage ? { defaultCoverage } : {}),
    ...(defaultCoverage === "both"
      ? {
          defaultSplitMode: s2.defaultSplitMode ?? "percentage",
          defaultSplitValue: s2.defaultSplitValue ?? null,
        }
      : {}),
    ...(hasOutOfPocketPayer ? { outOfPocketPayer } : {}),
    firstName: s1.firstName || undefined,
    lastName: s1.lastName || undefined,
    middleName: s1.middleName || undefined,
    gender: s1.gender || undefined,
    email: s1.email || undefined,
    phone: s1.phone || undefined,
    dateOfBirth: toIso(s1.dob),
    // Civil date, not an ISO timestamp: the backend stores YYYY-MM-DD so a report
    // cannot render an admission a day early once formatted in the agency timezone.
    admissionDate: toCivilDate(s1.admissionDate),
    acuity: isHhaClient ? s1.acuity || undefined : msrtAcuityFromRequirements(formData.acuityRequirements, s1.acuity),
    primaryAddress:
      primaryLocation?.lat && primaryLocation?.lon
        ? {
            address: s1.address || undefined,
            location: primaryLocation,
            countyState: s1.countyState || undefined,
            zipCode: s1.zipCode || undefined,
            ...structuredPrimaryAddress(s1),
          }
        : s1.address || s1.countyState || s1.zipCode
          ? {
              address: s1.address || undefined,
              location: undefined,
              countyState: s1.countyState || undefined,
              zipCode: s1.zipCode || undefined,
              ...structuredPrimaryAddress(s1),
            }
          : undefined,
    ...(payrollServiceLocations ? { payrollServiceLocations: payrollServiceLocations.map(({ source, effectiveFrom }) => ({ source, attestedActualServiceLocation: true as const, effectiveFrom })) } : {}),
    secondaryAddress: s1.secondaryAddress || s1.secondaryLocation || s1.secondaryCountyState || s1.secondaryZipCode || Object.keys(structuredSecondaryAddress(s1)).length
      ? {
          address: s1.secondaryAddress || undefined,
          location: s1.secondaryLocation || undefined,
          countyState: s1.secondaryCountyState || undefined,
          zipCode: s1.secondaryZipCode || undefined,
          ...structuredSecondaryAddress(s1),
        }
      : undefined,
    languagePreference: s1.language || undefined,
    communicationMethod: s1.communicationMethod || undefined,
    medicaidId: s1.medicaidId || undefined,
    dddId: s1.dddId || undefined,
    preferredName: s1.preferredName?.trim() || undefined,
    maritalStatus: s1.maritalStatus?.trim() || undefined,
    medicareId: s1.medicareId?.trim() || undefined,
    homeInfo:
      isHhaClient && s1.homeInfo
        ? {
            apartmentNumber: s1.homeInfo.apartmentNumber?.trim() || undefined,
            county: s1.homeInfo.county?.trim() || undefined,
            accessInstructions: s1.homeInfo.accessInstructions?.trim() || undefined,
            homeType: s1.homeInfo.homeType?.trim() || undefined,
          }
        : undefined,
    referralInfo:
      isHhaClient && s1.referralInfo
        ? {
            source: s1.referralInfo.source?.trim() || undefined,
            date: toIso(s1.referralInfo.date),
            organization: s1.referralInfo.organization?.trim() || undefined,
            contactPerson: s1.referralInfo.contactPerson?.trim() || undefined,
            contactNumber: s1.referralInfo.contactNumber?.trim() || undefined,
          }
        : undefined,
    ssn: s1.ssn || undefined,
    tier: isHhaClient ? undefined : s1.tier || undefined,
    ispMetadata:
      hasDddIspMetadata
        ? {
            planId: s1.planId?.trim() || undefined,
            planType: s1.planType?.trim() || undefined,
            planPrintDate: toIso(s1.planPrintDate),
            program: s1.program?.trim() || undefined,
            waiverEnrollmentDate: toIso(s1.waiverEnrollmentDate),
            dddStatus: s1.dddStatus?.trim() || undefined,
            medicaidType: s1.medicaidType?.trim() || undefined,
            insuranceDetails:
              s1.insuranceDetails && s1.insuranceDetails.length > 0
                ? s1.insuranceDetails.map((d) => ({
                    type: d.type?.trim() || undefined,
                    name: d.name?.trim() || undefined,
                    idGroup: d.idGroup?.trim() || undefined,
                    caseManager: d.caseManager?.trim() || undefined,
                    contact: d.contact?.trim() || undefined,
                  }))
                : undefined,
          }
        : undefined,
    guardians:
      s2.guardians && s2.guardians.length > 0
        ? s2.guardians.map((g) => ({
            id: g.id?.trim() || undefined,
            name: g.name?.trim() || undefined,
            relationship: g.relationship || undefined,
            email: sanitizeOptionalEmail(g.email),
            primaryPhone: g.primaryPhone?.trim() || undefined,
            secondaryPhone: g.secondaryPhone?.trim() || undefined,
            address: g.address?.trim() || undefined,
            priority: g.priority,
            supportCoordinatorName: g.supportCoordinatorName?.trim() || undefined,
            supportCoordinatorAgency: g.supportCoordinatorAgency?.trim() || undefined,
            supportCoordinatorContact: g.supportCoordinatorContact?.trim() || undefined,
            isLegalGuardian: g.isLegalGuardian || undefined,
            hasPowerOfAttorney: g.hasPowerOfAttorney || undefined,
          }))
        : undefined,
    careTeam:
      s2.careTeam && s2.careTeam.length > 0
        ? s2.careTeam.map((c) => ({
            role: c.role?.trim() || undefined,
            name: c.name?.trim() || undefined,
            agency: c.agency?.trim() || undefined,
            phone: c.phone?.trim() || undefined,
            email: sanitizeOptionalEmail(c.email),
            address: c.address?.trim() || undefined,
          }))
        : undefined,
    guardianName: (s2.guardians?.[0]?.name?.trim() || s2.guardianName) || undefined,
    guardianRelationship: s2.guardians?.[0]?.relationship || s2.guardianRelationship || undefined,
    guardianEmail:
      sanitizeOptionalEmail(s2.guardians?.[0]?.email) ??
      sanitizeOptionalEmail(s2.guardianEmail),
    guardianPhone: (s2.guardians?.[0]?.primaryPhone?.trim() || s2.guardianPhone) || undefined,
    guardianAddress: (s2.guardians?.[0]?.address?.trim() || s2.guardianAddress) || undefined,
    supportCoordinatorName:
      (s2.guardians?.[0]?.supportCoordinatorName?.trim() || s2.supportCoordinatorName) || undefined,
    supportCoordinatorAgency:
      (s2.guardians?.[0]?.supportCoordinatorAgency?.trim() || s2.supportCoordinatorAgency) || undefined,
    supportCoordinatorContact:
      (s2.guardians?.[0]?.supportCoordinatorContact?.trim() || s2.supportCoordinatorContact) || undefined,
    outcomes: outcomesPayload,
    insuranceInfo: (() => {
      if (!isHhaClient || !s2.insuranceInfo?.length) return undefined;
      const rows = s2.insuranceInfo
        .filter(isMeaningfulHhaInsuranceRow)
        .map((i) => ({
          id: i.id,
          type: i.type,
          company: i.company?.trim() || undefined,
          memberId: i.memberId?.trim() || undefined,
          groupNumber: i.groupNumber?.trim() || undefined,
          effectiveDate: toIso(i.effectiveDate),
          authorizationRequired: i.authorizationRequired || undefined,
        }));
      return rows.length > 0 ? rows : undefined;
    })(),
    hhaServiceRequest:
      isHhaClient && s2.hhaServiceRequest
        ? {
            requestedServices: s2.hhaServiceRequest.requestedServices?.filter(Boolean),
            daysNeeded: s2.hhaServiceRequest.daysNeeded?.filter(Boolean),
            startDate: toIso(s2.hhaServiceRequest.startDate),
            preferredTime: s2.hhaServiceRequest.preferredTime?.trim() || undefined,
            hoursRequested: s2.hhaServiceRequest.hoursRequested?.trim() || undefined,
          }
        : undefined,
    hhaAuthorizations: (() => {
      if (!isHhaClient || !s2.hhaAuthorizations?.length) return undefined;
      const rows = s2.hhaAuthorizations
        .filter(isMeaningfulHhaAuthorizationRow)
        // Backend rejects service rows without staffRate/payType; keep incomplete
        // rows out of progressive draft saves (they stay in local wizard state).
        .filter((a) => !progressive || !hhaAuthorizationRowMissingPayFields(a))
        .map((a) => ({
          id: a.id,
          authorizationNumber: a.authorizationNumber?.trim() || undefined,
          serviceId: a.serviceId?.trim() || undefined,
          serviceName: a.serviceName?.trim() || undefined,
          serviceCode: a.serviceCode?.trim() || undefined,
          approvedHours: a.approvedHours?.trim() || undefined,
          startDate: toCivilDate(a.startDate),
          endDate: toCivilDate(a.endDate),
          payerSource: a.payerSource?.trim() || undefined,
          rate: a.rate?.trim() || undefined,
          unitType: a.unitType?.trim() || undefined,
          serviceType: a.serviceType?.trim() || undefined,
          goal: a.goal?.trim() || undefined,
          modifier: a.modifier?.trim() || undefined,
          evvMode: a.evvMode,
          clientPayType: a.clientPayType || undefined,
          staffRate: a.staffRate?.trim() || undefined,
          payType: a.payType || undefined,
          assignedDsps:
            a.assignedDsps && a.assignedDsps.length > 0
              ? a.assignedDsps.map((d) => ({ id: d.id, name: d.name }))
              : undefined,
        }));
      return rows.length > 0 ? rows : undefined;
    })(),
    medicalConditions: s3.medicalConditions?.length ? s3.medicalConditions : undefined,
    allergies: s3.allergies?.length ? s3.allergies : undefined,
    dietaryRestrictions: s3.dietaryRestrictions?.length ? s3.dietaryRestrictions : undefined,
    seizurePlan: s3.seizurePlan || undefined,
    mobilitySupportNeeds: s3.mobilitySupportNeeds?.length ? s3.mobilitySupportNeeds : undefined,
    behaviorSupportPlan: s3.behaviorSupportPlan || undefined,
    communicationNeeds: s3.communicationNeeds?.length ? s3.communicationNeeds : undefined,
    emergencyProtocols: s3.emergencyProtocols || undefined,
    diagnosis: s3.diagnosis?.trim() || undefined,
    healthHazards: s3.healthHazards?.trim() || undefined,
    nutritionNotes: s3.nutritionNotes?.trim() || undefined,
    selfCareNeeds:
      s3.selfCareNeeds && s3.selfCareNeeds.length > 0
        ? s3.selfCareNeeds.map((a) => ({
            domain: a.domain?.trim() || undefined,
            levelOfSupport: a.levelOfSupport?.trim() || undefined,
            notes: a.notes?.trim() || undefined,
          }))
        : undefined,
    physicianInfo:
      isHhaClient && s3.physicianInfo
        ? {
            name: s3.physicianInfo.name?.trim() || undefined,
            npi: s3.physicianInfo.npi?.trim() || undefined,
            phone: s3.physicianInfo.phone?.trim() || undefined,
            fax: s3.physicianInfo.fax?.trim() || undefined,
            address: s3.physicianInfo.address?.trim() || undefined,
          }
        : undefined,
    fallRisk: isHhaClient ? s3.fallRisk || undefined : undefined,
    specialPrecautions: isHhaClient ? s3.specialPrecautions?.trim() || undefined : undefined,
    documents: s3.docs?.map(clientDocumentReplacement) ?? [],
    evvRequirement: s4.evvRequirement,
    primaryVisitLocationGps: s4.primaryVisitLocationGps,
    allowedSecondaryLocations: s4.allowedSecondaryLocations,
    minShiftLength: s4.minShiftLength || undefined,
    maxShiftLength: s4.maxShiftLength || undefined,
    backToBackAllowed: s4.backToBackAllowed,
    travelTimeAllowed: s4.travelTimeAllowed,
    genderPreference: s5.genderPreference || undefined,
    requiredCertifications: s5.requiredCertifications || undefined,
    specialConditions: s5.specialConditions || undefined,
    prefersFamiliar: s5.prefersFamiliar,
    noMaleFemaleStaff: s5.noMaleFemaleStaff,
    medicalRestrictionsTrained: s5.medicalRestrictionsTrained,
    caregiverPreferences:
      isHhaClient && s5.hhaCaregiverPreferences
        ? {
            languagePreference: s5.hhaCaregiverPreferences.languagePreference?.trim() || undefined,
            smokingAllowed: s5.hhaCaregiverPreferences.smokingAllowed || undefined,
            petInHome: s5.hhaCaregiverPreferences.petInHome || undefined,
            liftAssistanceRequired:
              s5.hhaCaregiverPreferences.liftAssistanceRequired || undefined,
            vehicleRequired: s5.hhaCaregiverPreferences.vehicleRequired || undefined,
            specialSkillsNeeded:
              s5.hhaCaregiverPreferences.specialSkillsNeeded?.trim() || undefined,
          }
        : undefined,
    autoChecks: s5.autoChecks,
    clientGoals: s6.clientGoals || undefined,
    communityGoals: s6.communityGoals || undefined,
    dailyLivingGoals: s6.dailyLivingGoals || undefined,
    behavioralGoals: s6.behavioralGoals || undefined,
    skillBuildingGoals: s6.skillBuildingGoals || undefined,
    ispOutcomes: s6.ispOutcomes || undefined,
    targetBehaviors: s6.targetBehaviors || undefined,
    supportStrategies: s6.supportStrategies || undefined,
    ...(() => {
      const ec = s6.emergencyContacts ?? [];
      const first = ec[0];
      return {
        emergencyName: first?.name?.trim() || s6.emergencyName || undefined,
        emergencyRelationship: first?.relationship || s6.emergencyRelationship || undefined,
        primaryPhone: first?.primaryPhone?.trim() || s6.primaryPhone || undefined,
        secondaryPhone: first?.secondaryPhone?.trim() || s6.secondaryPhone || undefined,
        hospitalPreference:
          first?.hospitalPreference?.trim() || s6.hospitalPreference || undefined,
        emergencyProtocol: first?.emergencyProtocol?.trim() || s6.emergencyProtocol || undefined,
      };
    })(),
    medicationList: s6.medicationList || undefined,
    medications:
      s6.medications && s6.medications.length > 0
        ? s6.medications.map((m) => ({
            name: m.name?.trim() || undefined,
            dosage: m.dosage?.trim() || undefined,
            frequency: m.frequency?.trim() || undefined,
            notes: m.notes?.trim() || undefined,
            selfAdminister: m.selfAdminister,
          }))
        : undefined,
    emergencyBackupPlan: (() => {
      const ebp = s6.emergencyBackupPlan;
      if (!ebp) return undefined;
      if (
        !ebp.pers &&
        !ebp.providerManagedSetting &&
        !ebp.advanceDirective &&
        !ebp.proxyDecisionMaker &&
        !(ebp.narrative && ebp.narrative.trim())
      ) {
        return undefined;
      }
      return {
        pers: ebp.pers || undefined,
        providerManagedSetting: ebp.providerManagedSetting || undefined,
        advanceDirective: ebp.advanceDirective || undefined,
        proxyDecisionMaker: ebp.proxyDecisionMaker || undefined,
        narrative: ebp.narrative?.trim() || undefined,
      };
    })(),
    emergencyContacts:
      s6.emergencyContacts && s6.emergencyContacts.length > 0
        ? s6.emergencyContacts.map((e) => ({
            name: e.name?.trim() || undefined,
            relationship: e.relationship || undefined,
            primaryPhone: e.primaryPhone?.trim() || undefined,
            secondaryPhone: e.secondaryPhone?.trim() || undefined,
            hospitalPreference: e.hospitalPreference?.trim() || undefined,
            emergencyProtocol: e.emergencyProtocol?.trim() || undefined,
            priority: e.priority,
          }))
        : undefined,
    employmentStatus: s6.employmentStatus?.trim() || undefined,
    employmentPlan: s6.employmentPlan?.trim() || undefined,
    votingPlan: s6.votingPlan?.trim() || undefined,
    aiNotesReview: s7.aiNotesReview,
    aiPlanOfCareBuilder: s7.aiPlanOfCareBuilder,
    aiGoalTracking: s7.aiGoalTracking,
    expiringDocsReminder: s7.expiringDocsReminder,
    renewalsReminder: s7.renewalsReminder,
    auditCycle: s7.auditCycle,
    assignedQaStaff: s7.assignedQaStaff || undefined,
    requiredVisitDocumentation: s7.requiredVisitDocumentation || undefined,
    notesReviewRules: s7.notesReviewRules || undefined,
    billingValidationRules: s7.billingValidationRules || undefined,
    teamMembers:
      s7.teamMembers && s7.teamMembers.length > 0
        ? s7.teamMembers.map((t) => ({
            name: t.name?.trim() || undefined,
            relationship: t.relationship?.trim() || undefined,
            contact: t.contact?.trim() || undefined,
          }))
        : undefined,
    // On the final save, HHA clients can only go "active" once an approved
    // Form 485 is attached; otherwise they're saved "pending" until it's
    // uploaded. The backend re-checks this against the uploaded documents.
    ...(markComplete
      ? {
          status:
            formData.type === "hha" && !hasForm485Document(formData)
              ? ("pending" as const)
              : ("active" as const),
        }
      : {}),
  };

  return payload;
}
