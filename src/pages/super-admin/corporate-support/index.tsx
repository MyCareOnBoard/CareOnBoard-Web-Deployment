import { LifeBuoy } from "lucide-react";
import { useParams, useSearchParams } from "react-router";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";
import { MessagingPage } from "@/components/chat/MessagingPage";
import { SupportDesk } from "@/components/support/SupportDesk";
import { ViewSwitch } from "@/components/support/ViewSwitch";
import { Routes } from "@/routes/constants";

const BASE = Routes.superAdmin.corporateSupport;

/** Corporate Support: agencies' support cases (the CareOnboard assistant answers first) and direct messages. */
export default function SuperAdminCorporateSupportPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [searchParams] = useSearchParams();
  const view = conversationId || searchParams.get("view") === "messages" ? "messages" : "cases";
  const switcher = (
    <ViewSwitch
      label="Corporate support views"
      value={view}
      options={[
        { value: "cases", label: "Agency cases", to: BASE },
        { value: "messages", label: "Messages", to: `${BASE}?view=messages` },
      ]}
    />
  );

  if (view === "messages") {
    return (
      // The admin layout already pads the page, so cancel the messaging page's own gutters.
      <div className="-mx-4 -mt-4 sm:-mx-6">
        <MessagingPage
          variant="agency"
          pageTitle="Corporate support"
          pageIcon={LifeBuoy}
          pageDescription="Direct messages with agencies and their staff."
          basePath={BASE}
          showFilterTabs={true}
          showAgencyName={true}
          headerSlot={switcher}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-160px)] flex-col gap-5 pb-6">
      <AgencyPageHeader
        icon={LifeBuoy}
        title="Corporate support"
        description="Agencies' questions. The assistant answers from platform articles first and hands the rest to the CareOnboard support team."
        actions={switcher}
      />
      <SupportDesk desk="corporate" variant="agency" />
    </div>
  );
}
