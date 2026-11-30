import { useEffectiveAgencyMode } from '@/hooks/useEffectiveAgencyMode';
import { useClientDocumentRefresh } from '@/pages/shared/client-details/hooks/useClientDocumentRefresh';
import { showClientChecklist } from '@/pages/shared/client-details/components/ClientDocumentChecklist';
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Phone } from "lucide-react";
import { useParams, useSearchParams, useNavigate } from "react-router";
import { Routes } from "@/routes/constants";
import { AgencySegmented, agencyPrimaryButton } from "@/components/agency/AgencyListKit";
import { cn } from "@/lib/utils";
import { AdminBackHeader } from "@/pages/super-admin/components/AdminBackHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import SuperAdminClientActivityShifts from "@/pages/super-admin/clients-directory/client-details/SuperAdminClientActivityShifts";
import { ProfileTab } from "@/pages/shared/client-details/tabs/ProfileTab";
import { ServicesTab } from "@/pages/super-admin/clients-directory/client-details/tabs/ServicesTab";
import { DocumentsTab } from "@/pages/super-admin/clients-directory/client-details/tabs/DocumentsTab";
import { UploadClientDocumentModal } from "@/pages/super-admin/clients-directory/client-details/components/UploadClientDocumentModal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getClientById, updateClient, type Client, type ClientDocument, type ChecklistRow } from "@/lib/api/clients";

import { useAuth } from "@/utils/auth";

type ClientDetailsTab = "activity" | "profile" | "services" | "documents";

export default function ClientDetailsPage() {
  const { clientId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<string>(searchParams.get("tab") || "activity" as ClientDetailsTab);

  const handleTabChange = (tab: ClientDetailsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };
  const mode = useEffectiveAgencyMode();
  const environment = import.meta.env.VITE_API_ENVIRONMENT || 'staging';
  const scopeKey = JSON.stringify([user?.profile?.accessList, user?.profile?.agencyModes, user?.profile?.isActive, user?.profile?.agencyScope, user?.profile?.agencyIds, user?.profile?.status, user?.profile?.supportedClientTypes, user?.agency?.supportedClientTypes]);
  const loadClient = useCallback((signal: AbortSignal) => getClientById(clientId!, undefined, { signal, mode }), [clientId, mode]);
  const { client, loading: isLoading, refreshing, error, refresh } = useClientDocumentRefresh({
    requestKey: JSON.stringify([environment, user?.uid, user?.userType, user?.agencyId, scopeKey, clientId, mode]),
    enabled: Boolean(clientId && user?.uid), documentsActive: activeTab === 'documents', load: loadClient,
  });
  const fetchClient = useCallback(async () => { await refresh(true); }, [refresh]);
  const [initialDocumentKey, setInitialDocumentKey] = useState<ChecklistRow['key'] | undefined>();
  const canUpload = false;
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [documentToEdit, setDocumentToEdit] = useState<ClientDocument | undefined>(undefined);
  const [activate485Open, setActivate485Open] = useState(false);
  const [isActivating, setIsActivating] = useState(false);

  // Format client name from firstName, lastName, middleName
  const formatClientName = useMemo(() => {
    if (!client) return "Unnamed Client";
    const parts = [
      client.firstName,
      client.middleName,
      client.lastName,
    ].filter(Boolean);
    return parts.join(" ") || "Unnamed Client";
  }, [client]);

  // Calculate age from dateOfBirth
  const calculateAge = useMemo(() => {
    if (!client?.dateOfBirth) return null;
    
    try {
      let birthDate: Date;
      
      // Handle Firestore Timestamp object
      if (typeof client.dateOfBirth === 'object' && '_seconds' in client.dateOfBirth && client.dateOfBirth._seconds) {
        birthDate = new Date(client.dateOfBirth._seconds * 1000);
      }
      // Handle Date object
      else if (client.dateOfBirth instanceof Date) {
        birthDate = client.dateOfBirth;
      }
      // Handle ISO string
      else if (typeof client.dateOfBirth === 'string') {
        birthDate = new Date(client.dateOfBirth);
      }
      else {
        return null;
      }
      
      if (isNaN(birthDate.getTime())) {
        return null;
      }
      
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      
      return age;
    } catch {
      return null;
    }
  }, [client?.dateOfBirth]);

  // Format date from ISO string or Firestore Timestamp
  const formatDate = useCallback((dateValue?: string | { _seconds?: number; _nanoseconds?: number } | Date): string => {
    if (!dateValue) return "N/A";
    
    try {
      let date: Date;
      
      // Handle Firestore Timestamp object
      if (typeof dateValue === 'object' && '_seconds' in dateValue && dateValue._seconds) {
        date = new Date(dateValue._seconds * 1000);
      }
      // Handle Date object
      else if (dateValue instanceof Date) {
        date = dateValue;
      }
      // Handle ISO string
      else if (typeof dateValue === 'string') {
        date = new Date(dateValue);
      }
      else {
        return "N/A";
      }
      
      // Check if date is valid
      if (isNaN(date.getTime())) {
        return "N/A";
      }
      
      return format(date, "MMMM d, yyyy");
    } catch {
      return "N/A";
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    setIsUploadModalOpen(false); setDocumentToEdit(undefined); setInitialDocumentKey(undefined); setActivate485Open(false);
  }, [clientId, mode, user?.uid, environment, scopeKey]);

  // Activate the client after its Form 485 is uploaded (HHA clients are held
  // non-active until then). The backend gate now passes since the 485 exists.
  const handleActivateClient = useCallback(async () => {
    if (!clientId) return;
    try {
      setIsActivating(true);
      await updateClient(clientId, { status: "active" });
      setActivate485Open(false);
      await fetchClient();
    } catch (err) {
      console.error("Failed to activate client:", err);
    } finally {
      setIsActivating(false);
    }
  }, [clientId, fetchClient]);

  const clientDisplay = useMemo(
    () => ({
      id: clientId ?? "",
      name: formatClientName,
      roleLabel: "Client",
      ageLabel: calculateAge != null ? `${calculateAge} yrs old` : "Not available",
      avatarUrl: client?.profileImage,
    }),
    [clientId, formatClientName, calculateAge, client?.profileImage]
  );

  if (!isLoading && !client) {
    return (
      <div className="min-h-[calc(100vh-200px)] flex items-center justify-center">
        <div className="text-center">
          <p className="text-[16px] font-medium text-[#b42318] dark:text-[#f8a1a1] mb-2">
            {error || "Client not found"}
          </p>
          <p className="text-[14px] font-medium text-[#5b636b] dark:text-[#9aa4a8]">
            Please check the client ID and try again.
          </p>
          <Button type="button" variant="outline" className="mt-4" onClick={() => void fetchClient()}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <AdminBackHeader
        title="Client management"
        description={client ? clientDisplay.name : undefined}
        backLabel="Back to clients directory"
        onBack={() => navigate(Routes.superAdmin.clientDirectory)}
      />

      <section aria-label="Client summary" className="flex flex-col gap-5 rounded-[16px] border border-[#e4e7ea] bg-white p-5 dark:border-white/10 dark:bg-[#1b232b] sm:flex-row sm:items-center sm:justify-between">
        {isLoading || !client ? (
          <div
            aria-label="Loading client header"
            aria-busy="true"
            className="flex items-center gap-4"
          >
            <Skeleton className="h-[88px] w-[88px] rounded-[12px]" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-7 w-56 rounded" />
              <Skeleton className="h-3 w-36 rounded" />
              <Skeleton className="h-3 w-44 rounded" />
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="h-[88px] w-[88px] shrink-0 rounded-[12px]">
                {clientDisplay.avatarUrl && (
                  <AvatarImage
                    src={clientDisplay.avatarUrl}
                    alt=""
                    className="h-full w-full rounded-[12px] object-cover"
                  />
                )}
                <AvatarFallback className="h-full w-full rounded-[12px] bg-[#003839] text-xl font-medium text-white dark:bg-[#0f7e7d]">
                  {clientDisplay.name
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join("")}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0">
                <h2 className="truncate text-[22px] font-semibold leading-tight text-[#10141a] dark:text-[#f4f6f7]">
                  {clientDisplay.name}
                </h2>
                <dl className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
                  <div className="flex gap-1.5"><dt className="text-[#6b737a] dark:text-[#9aa4a8]">Age</dt><dd className="font-medium text-[#10141a] dark:text-[#f4f6f7]">{clientDisplay.ageLabel}</dd></div>
                  <div className="flex gap-1.5"><dt className="text-[#6b737a] dark:text-[#9aa4a8]">Medical ID</dt><dd className="font-medium text-[#10141a] dark:text-[#f4f6f7]">{client.medicaidId || "Not available"}</dd></div>
                </dl>
              </div>
            </div>

            {client.phone && (
              <a href={`tel:${client.phone.replace(/\D/g, "")}`} className={cn(agencyPrimaryButton, "shrink-0")}>
                <Phone aria-hidden="true" className="h-4 w-4" />
                Call
              </a>
            )}
          </>
        )}
      </section>

      <AgencySegmented<ClientDetailsTab>
        label="Client sections"
        value={activeTab as ClientDetailsTab}
        onChange={handleTabChange}
        className="w-fit"
        options={[
          { value: "activity", label: "Activity" },
          { value: "profile", label: "Profile" },
          { value: "services", label: "Services" },
          { value: "documents", label: "Documents" },
        ]}
      />

      {isLoading && activeTab === 'documents' && <div role="status" className="rounded-[16px] p-6">Loading document checklist…</div>}
      {/* Tab Content */}
      {!isLoading && client && activeTab === "activity" && (
        <SuperAdminClientActivityShifts
          clientId={clientId || ""}
          agencyId={client?.agencyId || ""}
        />
      )}
      {!isLoading && client && activeTab === "profile" && (
        <ProfileTab
          client={client}
          formatDate={formatDate}
          clientId={clientId || ""}
          onClientUpdated={fetchClient}
          afterDeleteRoute={Routes.superAdmin.clientDirectory}
          readOnly={true}
        />
      )}
      {!isLoading && client && activeTab === "services" && (
        <ServicesTab
          client={client}
          clientId={clientId || ""}
          onServicesUpdated={fetchClient}
          readOnly={true}
        />
      )}
      {!isLoading && client && activeTab === "documents" && (
        <>
        <DocumentsTab
          client={client}
          readOnly={true}
          showChecklist={showClientChecklist(client, user?.userType, mode)}
          refreshing={refreshing} refreshError={error} onRefresh={() => void fetchClient()}
        />
        </>
      )}

      {/* Upload Document Modal */}
      {clientId && canUpload && (
        <UploadClientDocumentModal
          isOpen={isUploadModalOpen}
          setIsOpen={(open) => {
            setIsUploadModalOpen(open);
            if (!open) {
              setDocumentToEdit(undefined);
            }
          }}
          clientId={clientId}
          documentToEdit={documentToEdit}
          initialDocumentKey={initialDocumentKey}
          onComplete={(info) => {
            setIsUploadModalOpen(false);
            setDocumentToEdit(undefined);
            // Offer to activate when a Form 485 lands on a non-active HHA client.
            const offerActivate =
              info?.uploadedKey === "form485" &&
              client?.type === "hha" &&
              client?.status !== "active";
            fetchClient();
            if (offerActivate) setActivate485Open(true);
          }}
          onError={(error) => {
            console.error("Upload error:", error);
            // You could show a toast notification here
          }}
        />
      )}

      <AlertDialog open={activate485Open} onOpenChange={setActivate485Open}>
        <AlertDialogContent className="bg-white dark:bg-[#1b232b]">
          <AlertDialogHeader>
            <AlertDialogTitle>Activate this client?</AlertDialogTitle>
            <AlertDialogDescription>
              The Form 485 has been uploaded. Activating this client lets you schedule
              shifts, rides, and other services. You can do this later instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isActivating}>Not now</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleActivateClient();
              }}
              disabled={isActivating}
            >
              {isActivating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Activating&hellip;
                </>
              ) : (
                "Activate client"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


