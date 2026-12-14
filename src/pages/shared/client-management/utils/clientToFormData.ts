import {assignmentServiceRowKey} from "@/lib/api/assignment-review";
import { parseClientDocumentDate } from "./clientDocumentEdits";
import { Client } from "@/lib/api/clients";
import {
    AddClientFormData,
    createEmptyCareTeamContact,
    createEmptyGuardianContact,
    createEmptyServiceAuthorization,
    createInitialAddClientFormData,
    createInitialDocs,
    EMERGENCY_CONTACT_RELATIONSHIP_VALUES,
    GUARDIAN_RELATIONSHIP_VALUES,
    type Dsp,
    type EmergencyContactRelationship,
    type GuardianRelationship,
    type Outcome,
} from "../types/formData";
import { groupLoadedServicesIntoOutcomes, clientSdrDetailsToWizard, type ServiceLoadRow } from "./outcomeServices";
import { normalizeMaritalStatusForForm } from "./mergeExtractionDraft";

const EMERGENCY_CONTACT_RELATIONSHIP_LOOKUP = new Set<string>(
    EMERGENCY_CONTACT_RELATIONSHIP_VALUES,
);

const GUARDIAN_RELATIONSHIP_LOOKUP = new Set<string>(GUARDIAN_RELATIONSHIP_VALUES);

function isRealIsoDate(value: unknown): value is string {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function hasCompleteStructuredAddress(address: Client["primaryAddress"]): boolean {
    return Boolean(address?.line1?.trim() && address.city?.trim() && address.state?.trim() && address.postalCode?.trim() && /^[A-Z]{2}$/.test(address.country?.trim() ?? ""));
}

function coerceGuardianRelationship(raw: unknown): GuardianRelationship | undefined {
    if (typeof raw !== "string") return undefined;
    const v = raw.trim();
    if (!v) return undefined;
    if (v === "parent") return "relative";
    if (GUARDIAN_RELATIONSHIP_LOOKUP.has(v)) return v as GuardianRelationship;
    return undefined;
}

function coerceEmergencyRelationship(
    raw: unknown,
): EmergencyContactRelationship | undefined {
    if (typeof raw !== "string") return undefined;
    const v = raw.trim();
    if (!v) return undefined;
    return EMERGENCY_CONTACT_RELATIONSHIP_LOOKUP.has(v)
        ? (v as EmergencyContactRelationship)
        : undefined;
}

export function clientToFormData(client: Client, includeAgencyId: boolean = false): AddClientFormData {
    const initial = createInitialAddClientFormData();
    const clientType = client.type === "hha" ? "hha" : "ddd";
    const promotedHhaLine2 =
        clientType === "hha" &&
        !client.primaryAddress?.line2?.trim() &&
        Boolean(client.homeInfo?.apartmentNumber?.trim());
    const payrollServiceLocations = client.payrollServiceLocations === undefined
        ? undefined
        : (() => {
            const seenServiceLocationSources = new Set<string>();
            return (client.payrollServiceLocations ?? []).flatMap((location) => {
                if (location.attestedActualServiceLocation !== true || !isRealIsoDate(location.effectiveFrom)) return [];
                const address = location.source === "primaryAddress" ? client.primaryAddress : client.secondaryAddress;
                if (!hasCompleteStructuredAddress(address)) return [];
                if (location.source === "primaryAddress" && promotedHhaLine2) return [];
                if (seenServiceLocationSources.has(location.source)) return [];
                seenServiceLocationSources.add(location.source);
                return [{ source: location.source, attestedActualServiceLocation: true as const, effectiveFrom: location.effectiveFrom }];
            }).slice(0, 2);
        })();
    const parseDate = (dateValue?: string | { _seconds?: number; _nanoseconds?: number } | Date): Date | undefined => {
        if (!dateValue) return undefined;

        try {
            if (typeof dateValue === 'object' && '_seconds' in dateValue && dateValue._seconds) {
                return new Date(dateValue._seconds * 1000);
            }
            if (dateValue instanceof Date) {
                return dateValue;
            }
            if (typeof dateValue === 'string') {
                return new Date(dateValue);
            }
        } catch {
            return undefined;
        }
        return undefined;
    };

    const apiServiceToWizard = (svc: import("@/lib/api/clients").ClientService) => ({
        id: svc.id,
        reviewSourceRowKey: assignmentServiceRowKey(svc, "ddd"),
        name: svc.name || "",
        code: svc.code || "",
        hours: svc.hours || "",
        totalHours: svc.totalHours || "",
        staffRate: svc.staffRate || "",
        payType: svc.payType,
        clientRate: svc.clientRate || "",
        clientPayType: svc.clientPayType,
        ispEffectiveDate: svc.ispEffectiveDate ? parseDate(svc.ispEffectiveDate) : undefined,
        cprRequired: svc.cprRequired,
        startAuthDate: svc.startAuthDate ? parseDate(svc.startAuthDate) : undefined,
        endAuthDate: svc.endAuthDate ? parseDate(svc.endAuthDate) : undefined,
        pcptDate: svc.pcptDate ? parseDate(svc.pcptDate) : undefined,
        sdrStartDate: svc.sdrStartDate ? parseDate(svc.sdrStartDate) : undefined,
        sdrEndDate: svc.sdrEndDate ? parseDate(svc.sdrEndDate) : undefined,
        provider: svc.provider,
        location: svc.location,
        claimsSource: svc.claimsSource,
        unitType: svc.unitType,
        frequency: svc.frequency,
        totalUnits: svc.totalUnits,
        totalCost: svc.totalCost,
        evvMode: svc.evvMode || undefined,
        evvStatus: svc.evvStatus,
        evvDescription: svc.evvDescription,
        narrative: svc.narrative,
        procedureName: svc.procedureName,
        sdrPriorAuthorization:
          svc.sdrPriorAuthorization &&
          typeof svc.sdrPriorAuthorization === "object"
            ? { ...svc.sdrPriorAuthorization }
            : undefined,
        sdrWeeklyDistribution:
          svc.sdrWeeklyDistribution && typeof svc.sdrWeeklyDistribution === "object"
            ? {
                ...(svc.sdrWeeklyDistribution.standardLine
                  ? { standardLine: svc.sdrWeeklyDistribution.standardLine }
                  : {}),
                ...(Array.isArray(svc.sdrWeeklyDistribution.rows)
                  ? {
                      rows: svc.sdrWeeklyDistribution.rows.map((r) =>
                        r && typeof r === "object"
                          ? {
                              weekRange: r.weekRange,
                              units: r.units,
                              hours: r.hours,
                            }
                          : {},
                      ),
                    }
                  : {}),
              }
            : undefined,
        sdrDetails: clientSdrDetailsToWizard(svc.sdrDetails),
        assignedDsps:
            svc.assignedDsps?.map((d) => ({ id: d.id, name: d.name ?? "" })) ?? [],
    });

    const newOutcomeId = () =>
        typeof crypto !== "undefined" && "randomUUID" in crypto
            ? `outcome-${crypto.randomUUID()}`
            : `outcome-${Math.random().toString(16).slice(2)}`;

    const normalizeYesNo = (value: any): "yes" | "no" | "" => {
        if (value === "yes" || value === "no") return value;
        if (value === true || value === "true") return "yes";
        if (value === false || value === "false") return "no";
        return "";
    };

    return {
        ...initial,
        type: clientType,
        medicationSupportSettings: client.medicationSupportSettings,
        acuityRequirements: client.acuityRequirements,
        servicePrograms: client.servicePrograms,
        ...(includeAgencyId && client.agencyId ? { agencyId: String(client.agencyId) } : {}),
        stage1: {
            firstName: client.firstName || "",
            lastName: client.lastName || "",
            middleName: client.middleName || "",
            gender: client.gender,
            dob: parseDate(client.dateOfBirth),
            medicaidId: client.medicaidId || "",
            dddId: client.dddId || "",
            ssn: client.ssn || "",
            tier: client.tier,
            admissionDate: parseDate(client.admissionDate),
            acuity: client.acuity || "",
            preferredName: client.preferredName || "",
            // Canonicalize stored values (e.g. legacy "Widowed") so the Stage 1 picker
            // matches; keep the raw value if it's an unrecognized variant rather than blanking it.
            maritalStatus:
                normalizeMaritalStatusForForm(client.maritalStatus).value ??
                (client.maritalStatus || ""),
            medicareId: client.medicareId || "",
            homeInfo: {
                apartmentNumber: client.homeInfo?.apartmentNumber ?? "",
                county: client.homeInfo?.county ?? "",
                accessInstructions: client.homeInfo?.accessInstructions ?? "",
                homeType: client.homeInfo?.homeType ?? "",
            },
            referralInfo: {
                source: client.referralInfo?.source ?? "",
                date: parseDate(client.referralInfo?.date),
                organization: client.referralInfo?.organization ?? "",
                contactPerson: client.referralInfo?.contactPerson ?? "",
                contactNumber: client.referralInfo?.contactNumber ?? "",
            },
            address: client.primaryAddress?.address || client.address || "",
            location: client.primaryAddress?.location || client.location,
            countyState: client.primaryAddress?.countyState || client.countyState || "",
            zipCode: client.primaryAddress?.zipCode || client.zipCode || "",
            line1: client.primaryAddress?.line1,
            line2: client.primaryAddress?.line2?.trim() || (clientType === "hha" ? client.homeInfo?.apartmentNumber : undefined),
            city: client.primaryAddress?.city,
            state: client.primaryAddress?.state,
            postalCode: client.primaryAddress?.postalCode,
            country: client.primaryAddress?.country,
            payrollServiceLocations,
            secondaryAddress: client.secondaryAddress?.address || "",
            secondaryLocation: client.secondaryAddress?.location,
            secondaryCountyState: client.secondaryAddress?.countyState || "",
            secondaryZipCode: client.secondaryAddress?.zipCode || "",
            secondaryLine1: client.secondaryAddress?.line1,
            secondaryLine2: client.secondaryAddress?.line2,
            secondaryCity: client.secondaryAddress?.city,
            secondaryState: client.secondaryAddress?.state,
            secondaryPostalCode: client.secondaryAddress?.postalCode,
            secondaryCountry: client.secondaryAddress?.country,
            phone: client.phone || "",
            email: client.email || "",
            language: client.languagePreference,
            communicationMethod: client.communicationMethod,
            planId: client.ispMetadata?.planId,
            planType: client.ispMetadata?.planType,
            planPrintDate: client.ispMetadata?.planPrintDate
                ? parseDate(client.ispMetadata.planPrintDate)
                : undefined,
            program: client.ispMetadata?.program,
            waiverEnrollmentDate: client.ispMetadata?.waiverEnrollmentDate
                ? parseDate(client.ispMetadata.waiverEnrollmentDate)
                : undefined,
            dddStatus: client.ispMetadata?.dddStatus,
            medicaidType: client.ispMetadata?.medicaidType,
            insuranceDetails: client.ispMetadata?.insuranceDetails?.length
                ? client.ispMetadata.insuranceDetails.map((d) => ({
                      type: d.type ?? "",
                      name: d.name ?? "",
                      idGroup: d.idGroup ?? "",
                      caseManager: d.caseManager ?? "",
                      contact: d.contact ?? "",
                  }))
                : [],
        },
        stage2: (() => {
            let outcomes: Outcome[];

            const nestedOutcomes = client.outcomes;
            if (nestedOutcomes?.length) {
                outcomes = nestedOutcomes.map((o) => ({
                    id: (o.id && String(o.id).trim()) || newOutcomeId(),
                    statement: o.statement ?? "",
                    services:
                        o.services && o.services.length > 0
                            ? o.services.map((svc) => apiServiceToWizard(svc))
                            : [createEmptyServiceAuthorization()],
                }));
            } else {
                const loadRows: ServiceLoadRow[] =
                    client.services && client.services.length > 0
                        ? client.services.map((svc) => ({
                              svc: apiServiceToWizard(svc),
                              outcomeTags:
                                  svc.outcomes
                                      ?.map((x) => String(x).trim())
                                      .filter((t) => Boolean(t)) ?? [],
                          }))
                        : [];
                outcomes =
                    loadRows.length > 0
                        ? groupLoadedServicesIntoOutcomes(loadRows)
                        : [];
            }

            const hasAssigned = outcomes.some((og) =>
                og.services.some((s) => (s.assignedDsps?.length ?? 0) > 0),
            );
            if (!hasAssigned && (client.primaryDsp || client.secondaryDsps?.length)) {
                const dspList: Dsp[] = [];
                const seenDspIds = new Set<string>();
                if (client.primaryDsp?.id) {
                    seenDspIds.add(client.primaryDsp.id);
                    dspList.push({
                        id: client.primaryDsp.id,
                        name: client.primaryDsp.name ?? "",
                    });
                }
                for (const d of client.secondaryDsps ?? []) {
                    if (d.id && !seenDspIds.has(d.id)) {
                        seenDspIds.add(d.id);
                        dspList.push({ id: d.id, name: d.name ?? "" });
                    }
                }
                if (dspList.length && outcomes[0]?.services[0]) {
                    outcomes = outcomes.map((og, oi) =>
                        oi === 0
                            ? {
                                  ...og,
                                  services: og.services.map((s, si) =>
                                      si === 0
                                          ? { ...s, assignedDsps: dspList }
                                          : s,
                                  ),
                              }
                            : og,
                    );
                }
            }

            const gi = client.guardianInfo;

            const rawGuardians =
                (client.guardians && client.guardians.length > 0
                    ? client.guardians
                    : gi?.guardians) ?? [];

            const mapGuardianRow = (g: (typeof rawGuardians)[number]) => ({
                id: g.id?.trim() || createEmptyGuardianContact().id,
                name: g.name ?? "",
                relationship: coerceGuardianRelationship(g.relationship),
                email: g.email ?? "",
                primaryPhone: g.primaryPhone ?? "",
                secondaryPhone: g.secondaryPhone ?? "",
                address: g.address ?? "",
                priority: g.priority,
                supportCoordinatorName: g.supportCoordinatorName ?? "",
                supportCoordinatorAgency: g.supportCoordinatorAgency ?? "",
                supportCoordinatorContact: g.supportCoordinatorContact ?? "",
                isLegalGuardian: g.isLegalGuardian ?? undefined,
                hasPowerOfAttorney: g.hasPowerOfAttorney ?? undefined,
            });

            let guardians = rawGuardians.map(mapGuardianRow);

            const hasFlatGuardian =
                (client.guardianName && client.guardianName.trim()) ||
                (gi?.guardianName && gi.guardianName.trim()) ||
                (client.guardianEmail && client.guardianEmail.trim()) ||
                (gi?.guardianEmail && gi.guardianEmail.trim()) ||
                (client.guardianPhone && client.guardianPhone.trim()) ||
                (gi?.guardianPhone && gi.guardianPhone.trim()) ||
                (client.guardianAddress && client.guardianAddress.trim()) ||
                (gi?.guardianAddress && gi.guardianAddress.trim()) ||
                client.guardianRelationship ||
                gi?.guardianRelationship;

            const hasFlatSc =
                (client.supportCoordinatorName && client.supportCoordinatorName.trim()) ||
                (gi?.supportCoordinatorName && gi.supportCoordinatorName.trim()) ||
                (client.supportCoordinatorAgency && client.supportCoordinatorAgency.trim()) ||
                (gi?.supportCoordinatorAgency && gi.supportCoordinatorAgency.trim()) ||
                (client.supportCoordinatorContact && client.supportCoordinatorContact.trim()) ||
                (gi?.supportCoordinatorContact && gi.supportCoordinatorContact.trim());

            if (guardians.length === 0 && (hasFlatGuardian || hasFlatSc)) {
                guardians = [
                    {
                        ...createEmptyGuardianContact(),
                        name: client.guardianName || gi?.guardianName || "",
                        relationship: coerceGuardianRelationship(
                            client.guardianRelationship || gi?.guardianRelationship,
                        ),
                        email: client.guardianEmail || gi?.guardianEmail || "",
                        primaryPhone: client.guardianPhone || gi?.guardianPhone || "",
                        secondaryPhone: "",
                        address: client.guardianAddress || gi?.guardianAddress || "",
                        priority: undefined,
                        supportCoordinatorName:
                            client.supportCoordinatorName || gi?.supportCoordinatorName || "",
                        supportCoordinatorAgency:
                            client.supportCoordinatorAgency || gi?.supportCoordinatorAgency || "",
                        supportCoordinatorContact:
                            client.supportCoordinatorContact || gi?.supportCoordinatorContact || "",
                        isLegalGuardian: undefined,
                        hasPowerOfAttorney: undefined,
                    },
                ];
            } else if (guardians.length > 0 && hasFlatSc) {
                const g0 = guardians[0];
                const scN =
                    client.supportCoordinatorName || gi?.supportCoordinatorName || "";
                const scA =
                    client.supportCoordinatorAgency || gi?.supportCoordinatorAgency || "";
                const scC =
                    client.supportCoordinatorContact || gi?.supportCoordinatorContact || "";
                guardians = [
                    {
                        ...g0,
                        supportCoordinatorName: g0.supportCoordinatorName?.trim() || scN || "",
                        supportCoordinatorAgency: g0.supportCoordinatorAgency?.trim() || scA || "",
                        supportCoordinatorContact: g0.supportCoordinatorContact?.trim() || scC || "",
                    },
                    ...guardians.slice(1),
                ];
            }

            return {
                defaultCoverage:
                    client.defaultCoverage ??
                    (client.billingDirection === "out-of-pocket" ? "out_of_pocket" : "payer"),
                defaultSplitMode: client.defaultSplitMode ?? "percentage",
                defaultSplitValue: client.defaultSplitValue ?? null,
                outOfPocketPayerName: client.outOfPocketPayer?.name ?? "",
                outOfPocketPayerEmail: client.outOfPocketPayer?.email ?? "",
                outOfPocketPayerPhone: client.outOfPocketPayer?.phone ?? "",
                outOfPocketPayerAddress: client.outOfPocketPayer?.address ?? "",
                outOfPocketPayerRelationship: client.outOfPocketPayer?.relationshipToClient ?? "",
                guardianName: "",
                guardianRelationship: undefined,
                guardianEmail: "",
                guardianPhone: "",
                guardianAddress: "",
                supportCoordinatorName: "",
                supportCoordinatorAgency: "",
                supportCoordinatorContact: "",
                outcomes,
                guardians,
                careTeam:
                    ((client.careTeam && client.careTeam.length > 0
                        ? client.careTeam
                        : client.guardianInfo?.careTeam) ?? []).map((c) => ({
                        id: createEmptyCareTeamContact().id,
                        role: c.role ?? "",
                        name: c.name ?? "",
                        agency: c.agency ?? "",
                        phone: c.phone ?? "",
                        email: c.email ?? "",
                        address: c.address ?? "",
                    })),
                insuranceInfo:
                    client.insuranceInfo?.map((i) => ({
                        id: i.id ?? `insurance-${Math.random().toString(16).slice(2)}`,
                        type: i.type ?? "primary",
                        company: i.company ?? "",
                        memberId: i.memberId ?? "",
                        groupNumber: i.groupNumber ?? "",
                        effectiveDate: parseDate(i.effectiveDate),
                        authorizationRequired:
                            i.authorizationRequired === "yes" || i.authorizationRequired === "no"
                                ? i.authorizationRequired
                                : "",
                    })) ?? [],
                hhaServiceRequest: {
                    requestedServices: client.hhaServiceRequest?.requestedServices ?? [],
                    daysNeeded: client.hhaServiceRequest?.daysNeeded ?? [],
                    startDate: parseDate(client.hhaServiceRequest?.startDate),
                    preferredTime: client.hhaServiceRequest?.preferredTime ?? "",
                    hoursRequested: client.hhaServiceRequest?.hoursRequested ?? "",
                },
                hhaAuthorizations:
                    client.hhaAuthorizations?.map((a) => ({
                        id: a.id ?? `hha-auth-${Math.random().toString(16).slice(2)}`,
                        reviewSourceRowKey: assignmentServiceRowKey(a, "hha"),
                        authorizationNumber: a.authorizationNumber ?? "",
                        serviceId: a.serviceId,
                        serviceName: a.serviceName ?? "",
                        serviceCode: a.serviceCode ?? "",
                        approvedHours: a.approvedHours ?? "",
                        startDate: parseDate(a.startDate),
                        endDate: parseDate(a.endDate),
                        payerSource: a.payerSource ?? "",
                        rate: a.rate ?? "",
                        unitType: a.unitType ?? "",
                        serviceType: a.serviceType,
                        goal: a.goal,
                        modifier: a.modifier,
                        evvMode: a.evvMode || undefined,
                        clientPayType: a.clientPayType,
                        staffRate: a.staffRate ?? "",
                        payType: a.payType,
                        assignedDsps:
                            a.assignedDsps?.map((d) => ({ id: d.id, name: d.name ?? "" })) ?? [],
                    })) ?? [],
            };
        })(),
        stage3: {
            medicalConditions: (() => {
                const v = client.healthcareSafety?.medicalConditions ?? client.medicalConditions;
                return Array.isArray(v) ? v : [];
            })(),
            allergies: (() => {
                const v = client.healthcareSafety?.allergies ?? client.allergies;
                return Array.isArray(v) ? v : [];
            })(),
            dietaryRestrictions: (() => {
                const v = client.healthcareSafety?.dietaryRestrictions ?? client.dietaryRestrictions;
                return Array.isArray(v) ? v : [];
            })(),
            seizurePlan: client.healthcareSafety?.seizurePlan ?? client.seizurePlan ?? "",
            mobilitySupportNeeds: (() => {
                const v = client.healthcareSafety?.mobilitySupportNeeds ?? client.mobilitySupportNeeds;
                return Array.isArray(v) ? v : [];
            })(),
            behaviorSupportPlan: client.healthcareSafety?.behaviorSupportPlan ?? client.behaviorSupportPlan ?? "",
            communicationNeeds: (() => {
                const v = client.healthcareSafety?.communicationNeeds ?? client.communicationNeeds;
                return Array.isArray(v) ? v : [];
            })(),
            emergencyProtocols: client.healthcareSafety?.emergencyProtocols ?? client.emergencyProtocols ?? "",
            diagnosis:
                client.healthcareSafety?.diagnosis ??
                (client as any).diagnosis ??
                undefined,
            healthHazards:
                client.healthcareSafety?.healthHazards ?? (client as any).healthHazards ?? undefined,
            nutritionNotes:
                client.healthcareSafety?.nutritionNotes ?? (client as any).nutritionNotes ?? undefined,
            selfCareNeeds: (() => {
                const v =
                    client.healthcareSafety?.selfCareNeeds ?? (client as any).selfCareNeeds;
                return Array.isArray(v) ? v : [];
            })(),
            physicianInfo: {
                name: client.physicianInfo?.name ?? "",
                npi: client.physicianInfo?.npi ?? "",
                phone: client.physicianInfo?.phone ?? "",
                fax: client.physicianInfo?.fax ?? "",
                address: client.physicianInfo?.address ?? "",
            },
            fallRisk: normalizeYesNo(client.fallRisk),
            specialPrecautions: client.specialPrecautions ?? "",
            originalDocuments: client.documents == null ? [] : Array.isArray(client.documents) ? client.documents : undefined,
            docs: (() => {
                const allDocs = createInitialDocs(clientType);
                const existingDocs = Array.isArray(client.documents) ? client.documents : [];
                const knownKeys = new Set(allDocs.map((d) => d.key));

                const mapped = allDocs.map((defaultDoc) => {
                    const existingDoc = existingDocs.find((d) => d?.key === defaultDoc.key);
                    if (existingDoc) {
                        return {
                            ...defaultDoc,
                            originalDocument: existingDoc,
                            url: typeof existingDoc.url === "string" ? existingDoc.url : undefined,
                            fileName: typeof existingDoc.fileName === "string" ? existingDoc.fileName : undefined,
                            issuedOnDate: existingDoc.issuedOnDate ? parseClientDocumentDate(existingDoc.issuedOnDate) : undefined,
                            expiryDate: existingDoc.expiryDate ? parseClientDocumentDate(existingDoc.expiryDate) : undefined,
                            autoReminder: existingDoc.autoReminder ?? defaultDoc.autoReminder,
                            signed: existingDoc.signed,
                        };
                    }
                    return defaultDoc;
                });

                // Preserve persisted documents whose key is no longer in the initial
                // set (e.g. a legacy HHA "assessmentForms" upload, now replaced by
                // "clinicalAssessment") so existing files still display on edit.
                const legacy = existingDocs
                    .filter((d, index) => d?.key && !knownKeys.has(d.key) && existingDocs.findIndex(candidate => candidate?.key === d.key) === index)
                    .map((d) => ({
                        originalDocument: d,
                        key: d.key,
                        title: typeof d.title === "string" ? d.title : d.key,
                        uploadLabel: `Upload ${d.title || d.key}`,
                        url: typeof d.url === "string" ? d.url : undefined,
                        fileName: typeof d.fileName === "string" ? d.fileName : undefined,
                        issuedOnDate: d.issuedOnDate ? parseClientDocumentDate(d.issuedOnDate) : undefined,
                        expiryDate: d.expiryDate ? parseClientDocumentDate(d.expiryDate) : undefined,
                        autoReminder: d.autoReminder ?? true,
                        signed: d.signed,
                    }));

                return [...mapped, ...legacy];
            })(),
        },
        stage4: {
            evvRequirement: normalizeYesNo(client.evvVisitConfig?.evvRequirement ?? (client as any).evvRequirement),
            primaryVisitLocationGps: normalizeYesNo(client.evvVisitConfig?.primaryVisitLocationGps ?? (client as any).primaryVisitLocationGps),
            allowedSecondaryLocations: normalizeYesNo(client.evvVisitConfig?.allowedSecondaryLocations ?? (client as any).allowedSecondaryLocations),
            minShiftLength: client.evvVisitConfig?.minShiftLength ?? (client as any).minShiftLength ?? "",
            maxShiftLength: client.evvVisitConfig?.maxShiftLength ?? (client as any).maxShiftLength ?? "",
            backToBackAllowed: normalizeYesNo(client.evvVisitConfig?.backToBackAllowed ?? (client as any).backToBackAllowed),
            travelTimeAllowed: normalizeYesNo(client.evvVisitConfig?.travelTimeAllowed ?? (client as any).travelTimeAllowed),
        },
        stage5: {
            genderPreference: (client as any).genderPreference ?? undefined,
            requiredCertifications: (client as any).requiredCertifications ?? "",
            specialConditions: (client as any).specialConditions ?? "",
            prefersFamiliar: normalizeYesNo((client as any).prefersFamiliar),
            noMaleFemaleStaff: normalizeYesNo((client as any).noMaleFemaleStaff),
            medicalRestrictionsTrained: normalizeYesNo((client as any).medicalRestrictionsTrained),
            autoChecks: (client as any).autoChecks ? {
                compliance: (client as any).autoChecks.compliance ?? false,
                training: (client as any).autoChecks.training ?? false,
                background: (client as any).autoChecks.background ?? false,
                expired: (client as any).autoChecks.expired ?? false,
            } : {
                compliance: false,
                training: false,
                background: false,
                expired: false,
            },
            hhaCaregiverPreferences: {
                languagePreference: client.caregiverPreferences?.languagePreference ?? "",
                smokingAllowed: normalizeYesNo(client.caregiverPreferences?.smokingAllowed),
                petInHome: normalizeYesNo(client.caregiverPreferences?.petInHome),
                liftAssistanceRequired: normalizeYesNo(client.caregiverPreferences?.liftAssistanceRequired),
                vehicleRequired: normalizeYesNo(client.caregiverPreferences?.vehicleRequired),
                specialSkillsNeeded: client.caregiverPreferences?.specialSkillsNeeded ?? "",
            },
        },
        stage6: {
            clientGoals: client.goalsAndEmergency?.clientGoals ?? (client as any).clientGoals ?? "",
            communityGoals: client.goalsAndEmergency?.communityGoals ?? (client as any).communityGoals ?? "",
            dailyLivingGoals: client.goalsAndEmergency?.dailyLivingGoals ?? (client as any).dailyLivingGoals ?? "",
            behavioralGoals: client.goalsAndEmergency?.behavioralGoals ?? (client as any).behavioralGoals ?? "",
            skillBuildingGoals: client.goalsAndEmergency?.skillBuildingGoals ?? (client as any).skillBuildingGoals ?? "",
            ispOutcomes: client.goalsAndEmergency?.ispOutcomes ?? client.ispOutcomes ?? (client as any).ispOutcomes ?? "",
            targetBehaviors: client.goalsAndEmergency?.targetBehaviors ?? (client as any).targetBehaviors ?? "",
            supportStrategies: client.goalsAndEmergency?.supportStrategies ?? (client as any).supportStrategies ?? "",
            ...(() => {
                const raw =
                    client.goalsAndEmergency?.emergencyContacts ?? client.emergencyContacts;
                const flatName =
                    client.goalsAndEmergency?.emergencyName ?? (client as any).emergencyName ?? "";
                const flatRel = coerceEmergencyRelationship(
                    client.goalsAndEmergency?.emergencyRelationship ??
                        (client as any).emergencyRelationship,
                );
                const flatP1 =
                    client.goalsAndEmergency?.primaryPhone ?? (client as any).primaryPhone ?? "";
                const flatP2 =
                    client.goalsAndEmergency?.secondaryPhone ?? (client as any).secondaryPhone ?? "";
                const flatHosp =
                    client.goalsAndEmergency?.hospitalPreference ??
                    (client as any).hospitalPreference ??
                    "";
                const flatProt =
                    client.goalsAndEmergency?.emergencyProtocol ??
                    (client as any).emergencyProtocol ??
                    "";

                let rows: import("../types/formData").Stage6EmergencyContact[] =
                    raw?.length ?
                        raw.map((e) => ({
                            name: e.name ?? "",
                            relationship: coerceEmergencyRelationship(e.relationship),
                            primaryPhone: e.primaryPhone ?? "",
                            secondaryPhone: e.secondaryPhone ?? "",
                            hospitalPreference: e.hospitalPreference ?? "",
                            emergencyProtocol: e.emergencyProtocol ?? "",
                            priority: e.priority,
                        }))
                    :   [];

                const hasFlatPrimary =
                    flatName.trim() ||
                    flatP1.trim() ||
                    flatP2.trim() ||
                    flatHosp.trim() ||
                    flatProt.trim() ||
                    flatRel !== undefined;

                if (rows.length === 0 && hasFlatPrimary) {
                    rows = [
                        {
                            name: flatName,
                            relationship: flatRel,
                            primaryPhone: flatP1,
                            secondaryPhone: flatP2,
                            hospitalPreference: flatHosp,
                            emergencyProtocol: flatProt,
                            priority: 1,
                        },
                    ];
                }

                const first = rows[0];
                return {
                    emergencyName: first?.name ?? "",
                    emergencyRelationship: first?.relationship,
                    primaryPhone: first?.primaryPhone ?? "",
                    secondaryPhone: first?.secondaryPhone ?? "",
                    hospitalPreference: first?.hospitalPreference ?? "",
                    emergencyProtocol: first?.emergencyProtocol ?? "",
                    emergencyContacts: rows,
                };
            })(),
            medicationList: client.goalsAndEmergency?.medicationList ?? (client as any).medicationList ?? "",
            medications: (() => {
                const raw = client.goalsAndEmergency?.medications ?? (client as any).medications;
                if (!raw?.length) return [];
                return raw.map((m: import("@/lib/api/clients").ClientMedicationRow) => ({
                    name: m.name ?? "",
                    dosage: m.dosage ?? "",
                    frequency: m.frequency ?? "",
                    notes: m.notes ?? "",
                    selfAdminister: typeof m.selfAdminister === "boolean" ? m.selfAdminister : undefined,
                }));
            })(),
            emergencyBackupPlan: (() => {
                const ebp =
                    client.goalsAndEmergency?.emergencyBackupPlan ??
                    (client as any).emergencyBackupPlan;
                if (!ebp) return undefined;
                return {
                    pers: normalizeYesNo(ebp.pers),
                    providerManagedSetting: normalizeYesNo(ebp.providerManagedSetting),
                    advanceDirective: normalizeYesNo(ebp.advanceDirective),
                    proxyDecisionMaker: normalizeYesNo(ebp.proxyDecisionMaker),
                    narrative: ebp.narrative ?? "",
                };
            })(),
            employmentStatus:
                client.goalsAndEmergency?.employmentStatus ??
                (client as any).employmentStatus ??
                undefined,
            employmentPlan:
                client.goalsAndEmergency?.employmentPlan ?? (client as any).employmentPlan ?? undefined,
            votingPlan:
                client.goalsAndEmergency?.votingPlan ?? (client as any).votingPlan ?? undefined,
        },
        stage7: {
            aiNotesReview: client.systemAiAndAudit?.aiNotesReview ?? (client as any).aiNotesReview ?? true,
            aiPlanOfCareBuilder: client.systemAiAndAudit?.aiPlanOfCareBuilder ?? (client as any).aiPlanOfCareBuilder ?? true,
            aiGoalTracking: client.systemAiAndAudit?.aiGoalTracking ?? (client as any).aiGoalTracking ?? true,
            expiringDocsReminder: client.systemAiAndAudit?.expiringDocsReminder ?? (client as any).expiringDocsReminder ?? true,
            renewalsReminder: client.systemAiAndAudit?.renewalsReminder ?? (client as any).renewalsReminder ?? true,
            auditCycle: (client.systemAiAndAudit?.auditCycle ?? (client as any).auditCycle ?? "monthly") as "monthly" | "quarterly",
            assignedQaStaff: client.systemAiAndAudit?.assignedQaStaff ?? (client as any).assignedQaStaff ?? "",
            requiredVisitDocumentation: client.systemAiAndAudit?.requiredVisitDocumentation ?? (client as any).requiredVisitDocumentation ?? "",
            notesReviewRules: client.systemAiAndAudit?.notesReviewRules ?? (client as any).notesReviewRules ?? "",
            billingValidationRules: client.systemAiAndAudit?.billingValidationRules ?? (client as any).billingValidationRules ?? "",
            teamMembers: (() => {
                const raw =
                    client.systemAiAndAudit?.teamMembers ?? (client as any).teamMembers;
                if (!raw?.length) return [];
                return raw.map((t: import("@/lib/api/clients").ClientTeamMember) => ({
                    name: t.name ?? "",
                    relationship: t.relationship ?? "",
                    contact: t.contact ?? "",
                }));
            })(),
        },
    };
}
