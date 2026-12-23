import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { Building2, Globe2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useDebounce } from "@/hooks/useDebounce";
import {
  agencyCareApi,
  type CareRelationship,
  type CareGrant,
  type CareSourceLink,
  type CarePage,
  type CareInvitation,
  type CareMember,
} from "@/lib/api/agencyCare";
import { useAgencyCare } from "./AgencyCareLayout";
import type { CareWorkspaceProps } from "./AgencyCareClientWorkspace";
import { CARE_SOURCE_PROGRAMS, CareSourceRecordFields } from "./CareSourceRecordFields";
import { IssueAiInsightButton } from "@/components/compliance/IssueAiInsightButton";
import { CareStaffAssignments } from "./CareStaffAssignments";
import { careRoleLabel } from "./ui";
import { hasCapability, useScopedMutation, useScopedRequest } from "./hooks";
import {
  CareButton as Button,
  CareEmpty,
  CareFailure,
  CareFormDialog,
  CareHeading,
  CareInvitationDelivery,
  CareLoad,
  CareNotice,
  CarePager,
  CarePanel,
  CarePerson,
  CareStatus,
  careDate,
  careLabel,
} from "./ui";

type TeamModal =
  | { kind: "invite" }
  | { kind: "relationship"; target: CareRelationship }
  | { kind: "grant"; target?: CareGrant }
  | { kind: "source"; target?: CareSourceLink };
export function CareTeamPage(props: CareWorkspaceProps) {
  const { network, scope, agencyKey } = props;
  const { organization } = useAgencyCare();
  const manage = hasCapability(network, "manage");
  const [search, setSearch] = useSearchParams();
  const requestedSection = search.get("section");
  const restrictedInvitation = requestedSection === "invitations" && !manage;
  const section = ["grants", "relationships", "invitations", "source"].includes(requestedSection || "") && !restrictedInvitation ? requestedSection! : "grants";
  const notificationTarget = restrictedInvitation || section === "source" ? "" : search.get(section === "relationships" ? "agency" : section === "invitations" ? "invitation" : "staff") || "";
  const pageKey = `${section}|${notificationTarget}`;
  const [page, setPage] = useState({ key: pageKey, cursor: "" });
  const cursor = page.key === pageKey ? page.cursor : "";
  function setCursor(value: string) { setPage({ key: pageKey, cursor: value }); }
  function setSection(value: string) {
    setSearch(current => {
      const next = new URLSearchParams(current);
      next.set("section", value);
      ["agency", "invitation", "staff"].forEach(key => next.delete(key));
      return next;
    });
    setPage({ key: "", cursor: "" });
  }
  const [assignRequested, setAssignRequested] = useState(false);
  const [modal, setModal] = useState<TeamModal | null>(null);
  const data = useScopedRequest<
    CarePage<CareRelationship | CareGrant | CareSourceLink | CareInvitation>
  >(`${scope}|${section}|${cursor}`, (signal) =>
    section === "relationships"
      ? agencyCareApi.relationships(network.id, { agencyKey, cursor, signal })
      : section === "invitations"
        ? agencyCareApi.invitations(network.id, { agencyKey, cursor, signal })
        : section === "grants"
          ? agencyCareApi.grants(network.id, { agencyKey, cursor, signal })
          : agencyCareApi.sourceLinks(network.id, {
              agencyKey,
              cursor,
              signal,
            }),
    section !== "grants",
  );
  const mutation = useScopedMutation(`${scope}|${section}`);
  const notificationRow = data.data?.items.find(item => section === "relationships"
    ? (item as CareRelationship).agencyKey === notificationTarget
    : section === "invitations" && (item as CareInvitation).id === notificationTarget);
  const notificationRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    if (!notificationTarget || !notificationRow) return;
    notificationRef.current?.scrollIntoView?.({ block: "center" });
    notificationRef.current?.focus({ preventScroll: true });
  }, [section, notificationTarget, Boolean(notificationRow), cursor]);
  function refresh() {
    data.reload();
    props.refreshNetwork();
  }
  return (
    <div className="ac-stack">
      <CareHeading
        title="Care team"
        description="People and agencies supporting this client’s care."
        actions={
          <div className="ac-actions">
          {hasCapability(network, "invite") && (
            <Button variant={manage ? "outline" : "default"} onClick={() => setModal({ kind: "invite" })}>
              Add an agency
            </Button>
          )}
          {manage && organization.role === "administrator" && <Button onClick={() => { setSection("grants"); setAssignRequested(true); }}>Assign staff</Button>}
          </div>
        }
      />
      <div className="ac-subtabs" role="group" aria-label="Care team views">
        {[
          ["grants", "My agency’s staff"],
          ["relationships", "Connected agencies"],
          ...(manage ? [["invitations", "Invitations"]] : []),
          ["source", "Client record connections"],
        ].map(([value, label]) => (
          <Button
            key={value}
            variant={section === value ? "default" : "outline"}
            aria-pressed={section === value}
            onClick={() => {
              setSection(value);
              setCursor("");
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {restrictedInvitation && search.get("invitation") && <CareNotice>The invitation referenced by this notification is unavailable with your current access. Your current agency team is shown below.</CareNotice>}
      {notificationTarget && ["relationships", "invitations"].includes(section) && !data.loading && !data.error && <CareNotice>
        <p>{notificationRow ? "The record referenced by your notification is highlighted below. These are its current details." : data.data?.nextCursor
          ? `The ${section === "relationships" ? "agency" : "invitation"} referenced by this notification is not on this page. Use Next page to check more current records.`
          : `The ${section === "relationships" ? "agency" : "invitation"} referenced by this notification is not shown in the current results. Access or status may have changed.`}</p>
        {!notificationRow && cursor && <Button type="button" variant="link" onClick={() => setCursor("")}>Back to first page</Button>}
      </CareNotice>}
      {section === "grants" ? <CareStaffAssignments
        {...props}
        highlightedUid={notificationTarget}
        openRequested={assignRequested}
        onRequestHandled={() => setAssignRequested(false)}
        onAdvancedAccess={manage && organization.kind === "internal" && network.sourceClient.agencyId === organization.id
          ? (target) => setModal({ kind: "grant", target }) : undefined}
      /> : data.loading ? (
        <CareLoad />
      ) : data.error ? (
        <CareFailure message={data.error} onRetry={data.reload} />
      ) : (
        <CarePanel
          title={careLabel(section)}
          actions={
            section === "source" && manage ? (
              <Button
                variant="outline"
                onClick={() => setModal({ kind: "source" })}
              >
                Connect existing client record
              </Button>
            ) : undefined
          }
        >
          {!data.data?.items.length ? (
            <CareEmpty title="No records in this view">
              Connections and access are explicit. New members receive client
              access only after a fresh assignment.
            </CareEmpty>
          ) : (
            <ul className="ac-list">
              {data.data.items.map((item) => {
                if (section === "relationships") {
                  const target = item as CareRelationship;
                  return (
                    <li key={target.agencyKey} ref={notificationTarget === target.agencyKey ? notificationRef : undefined} tabIndex={notificationTarget === target.agencyKey ? -1 : undefined} className={notificationTarget === target.agencyKey ? "ac-notification-target" : undefined}>
                      <div>
                        <strong>{target.name}</strong>
                        <p>
                          {target.kind} ·{" "}
                          {target.expiresAt
                            ? `Expires ${careDate(target.expiresAt)}`
                            : "Client connection"}
                        </p>
                        {Boolean(target.members?.length) && <ul className="ac-shared-team">
                          {target.members!.map((member) => <li key={member.uid}>
                            <CarePerson name={member.name} detail={member.isSourceCoordinator ? "Formally assigned Support Coordinator" : careRoleLabel(member.careRole)} />
                            {member.isSourceCoordinator && <CareStatus>Assigned SC</CareStatus>}
                            {member.isPrimaryContact && <CareStatus>Agency primary contact</CareStatus>}
                          </li>)}
                        </ul>}
                      </div>
                      <CareStatus>{careLabel(target.state)}</CareStatus>
                      {manage && Boolean(target.allowedActions?.length) && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            setModal({ kind: "relationship", target })
                          }
                        >
                          Manage connection
                        </Button>
                      )}
                    </li>
                  );
                }
                if (section === "source") {
                  const target = item as CareSourceLink;
                  const isSameAgencyOwner =
                    organization.kind === "internal" &&
                    organization.id === network.sourceClient.agencyId;
                  const isOwnPendingProposal =
                    target.state === "pending" &&
                    target.agencyKey === agencyKey &&
                    !isSameAgencyOwner;
                  const canManageTarget =
                    manage &&
                    target.clientId !== network.sourceClient.clientId &&
                    (target.state !== "withdrawn" || target.agencyKey === agencyKey);
                  return (
                    <li key={target.clientId}>
                      <div>
                        <strong>
                          {target.clientName || "Existing client record"}
                        </strong>
                        <p>
                          {target.programs.length
                            ? `${target.programs.join(", ")} · `
                            : ""}
                          {target.agencyKey}
                        </p>
                      </div>
                      <CareStatus>{careLabel(target.state)}</CareStatus>
                      {canManageTarget && (
                        <Button
                          variant="outline"
                          onClick={() => setModal({ kind: "source", target })}
                        >
                          {target.state === "withdrawn"
                            ? "Reconnect"
                            : isOwnPendingProposal
                              ? "Withdraw pending connection"
                              : "Review connection"}
                        </Button>
                      )}
                    </li>
                  );
                }
                const target = item as CareInvitation;
                return (
                  <li key={target.id} ref={notificationTarget === target.id ? notificationRef : undefined} tabIndex={notificationTarget === target.id ? -1 : undefined} className={notificationTarget === target.id ? "ac-notification-target" : undefined}>
                    <div>
                      <strong>
                        {target.agencyName ||
                          target.recipientEmail ||
                          "Agency invitation"}
                      </strong>
                      <p>Expires {careDate(target.expiresAt)}</p>
                      <CareInvitationDelivery
                        delivery={target.delivery}
                        recipientMode={target.recipientMode}
                        showResendHint={
                          hasCapability(network, "invite") &&
                          target.status === "pending"
                        }
                      />
                    </div>
                    <CareStatus>{careLabel(target.status)}</CareStatus>
                    {hasCapability(network, "invite") &&
                      target.status === "pending" && (
                        <div className="ac-actions">
                          <Button
                            variant="outline"
                            disabled={mutation.saving || mutation.uncertain}
                            onClick={async () => {
                              if (
                                await mutation.run((operationId, signal) =>
                                  agencyCareApi.invitationAction(
                                    target.id,
                                    "resend",
                                    {
                                      operationId,
                                      expectedRevision: target.revision,
                                    },
                                    { agencyKey, signal },
                                  ),
                                  { title: "Replacement invitation created", description: "Delivery is queued. The previous invitation is no longer valid." },
                                )
                              )
                                data.reload();
                            }}
                          >
                            Resend
                          </Button>
                          <Button
                            variant="outline"
                            disabled={mutation.saving || mutation.uncertain}
                            onClick={async () => {
                              if (
                                await mutation.run((operationId, signal) =>
                                  agencyCareApi.invitationAction(
                                    target.id,
                                    "revoke",
                                    {
                                      operationId,
                                      expectedRevision: target.revision,
                                    },
                                    { agencyKey, signal },
                                  ),
                                  { title: "Invitation revoked" },
                                )
                              )
                                data.reload();
                            }}
                          >
                            Revoke invitation
                          </Button>
                        </div>
                      )}
                  </li>
                );
              })}
            </ul>
          )}
          <CarePager cursor={data.data?.nextCursor} onNext={setCursor} />
        </CarePanel>
      )}
      {mutation.error && (
        <CareFailure
          message={mutation.error}
          onRetry={() => {
            data.reload();
            mutation.reset();
          }}
        />
      )}
      {modal && (
        <TeamForm
          {...props}
          modal={modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

export function TeamForm({
  network,
  scope,
  agencyKey,
  modal,
  onClose,
  onSaved,
}: CareWorkspaceProps & {
  modal: TeamModal;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { organization } = useAgencyCare();
  const mutation = useScopedMutation(`${scope}|${modal.kind}`);
  const [invitationMode, setInvitationMode] = useState<"existing" | "external">("existing");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [selectedAgency, setSelectedAgency] = useState("");
  const internalInvitation = invitationMode === "existing" && selectedAgency.startsWith("internal:");
  const [recipientName, setRecipientName] = useState("");
  const [email, setEmail] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [reason, setReason] = useState("");
  const [action, setAction] = useState<
    "suspend" | "resume" | "revoke" | "expire"
  >(
    modal.kind === "relationship"
      ? modal.target.allowedActions?.[0] || "revoke"
      : "revoke",
  );
  const [uid, setUid] = useState(
    modal.kind === "grant" ? modal.target?.uid || "" : "",
  );
  const [memberCursor, setMemberCursor] = useState("");
  const [selectedMember, setSelectedMember] = useState<CareMember | null>(null);
  const [capabilities, setCapabilities] = useState<string[]>(
    modal.kind === "grant" ? modal.target?.capabilities || ["view"] : [],
  );
  const [clientId, setClientId] = useState(
    modal.kind === "source" ? modal.target?.clientId || "" : "",
  );
  const [selectedClientRevision, setSelectedClientRevision] = useState(0);
  const [programs, setPrograms] = useState<string[]>(
    modal.kind === "source" ? modal.target?.programs || [] : [],
  );
  const [confirmed, setConfirmed] = useState(false);
  const [formError, setFormError] = useState("");
  const [dialogContentEl, setDialogContentEl] = useState<HTMLElement | null>(null);
  const sameAgencyOwner =
    organization.kind === "internal" &&
    organization.id === network.sourceClient.agencyId;
  const confirmingSourceLink =
    modal.kind === "source" &&
    (sameAgencyOwner ||
      Boolean(
        modal.target &&
          modal.target.state === "pending" &&
          modal.target.agencyKey !== agencyKey,
      ));
  const withdrawingSourceLink =
    modal.kind === "source" &&
    Boolean(
      modal.target &&
        (modal.target.state === "confirmed" ||
          (modal.target.state === "pending" && !confirmingSourceLink)),
    );
  const selectedSourceProgram =
    modal.kind === "source" &&
    programs.length === 1 &&
    (programs[0] === "ddd" || programs[0] === "hha" || programs[0] === "sc")
      ? programs[0]
      : undefined;
  const insightProgram =
    selectedSourceProgram ?? (sameAgencyOwner ? network.sourceClient.program : undefined);
  const directoryQuery = useDebounce(queryInput.trim());
  const waitingForSearch = directoryQuery !== queryInput.trim();
  const directory = useScopedRequest(
    `${scope}|directory|${directoryQuery}`,
    (signal) =>
      agencyCareApi.directory({ agencyKey, query: directoryQuery, signal, limit: 25 }),
    modal.kind === "invite" && invitationMode === "existing" && directoryQuery.length >= 2 && !waitingForSearch,
  );
  const localClients = useScopedRequest(
    `${scope}|local-clients|${query}`,
    (signal) =>
      agencyCareApi.sourceLinkCandidates(network.id, {
        agencyKey,
        query,
        limit: 25,
        signal,
      }),
    modal.kind === "source" &&
      !modal.target &&
      organization.kind === "internal" &&
      query.length >= 2,
  );
  const members = useScopedRequest(
    `${scope}|grant-candidates|${memberCursor}`,
    (signal) =>
      agencyCareApi.networkMembers(network.id, {
        agencyKey,
        cursor: memberCursor,
        signal,
      }),
    modal.kind === "grant",
  );
  const title =
    modal.kind === "invite"
      ? "Invite an agency"
      : modal.kind === "grant"
        ? "Client access"
        : modal.kind === "source"
          ? withdrawingSourceLink && modal.target?.state === "pending"
            ? "Withdraw pending connection"
            : "Confirm client record connection"
          : "Manage agency connection";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (
      modal.kind === "invite" &&
      (invitationMode === "existing"
        ? !selectedAgency || (!internalInvitation && !email.trim())
        : !agencyName.trim() || !recipientName.trim() || !email.trim())
    ) {
      setFormError(
        invitationMode === "existing"
          ? "Select an agency and provide a recipient email if required."
          : "Enter the agency name, recipient name, and work email.",
      );
      return;
    }
    if (
      (modal.kind === "relationship" || withdrawingSourceLink) &&
      !reason.trim()
    ) {
      setFormError("A reason is required.");
      return;
    }
    if (
      modal.kind === "source" &&
      (!modal.target || modal.target.state === "withdrawn") &&
      organization.kind === "internal" &&
      (!clientId || !programs.length)
    ) {
      setFormError(!clientId ? "Search for your client record and select it." : "Select at least one program to confirm.");
      return;
    }
    if (modal.kind === "source" && !confirmed) {
      setFormError("Confirm the intended client identity before continuing.");
      return;
    }
    const result = await mutation.run<
      CareRelationship | CareInvitation | CareGrant | CareSourceLink
    >((operationId, signal) => {
      const options = { agencyKey, signal };
      if (modal.kind === "invite")
        return agencyCareApi.invite(
          network.id,
          invitationMode === "existing"
            ? {
                agencyKey: selectedAgency,
                ...(!internalInvitation ? { recipientEmail: email.trim() } : {}),
                operationId,
              }
            : {
                recipientName: recipientName.trim(),
                recipientEmail: email.trim(),
                agencyName: agencyName.trim(),
                operationId,
              },
          options,
        );
      if (modal.kind === "relationship")
        return agencyCareApi.relationship(
          network.id,
          modal.target.agencyKey,
          {
            action,
            expectedRevision: modal.target.revision,
            reason: reason.trim(),
            operationId,
          },
          options,
        );
      if (modal.kind === "grant")
        return agencyCareApi.grant(
          network.id,
          uid.trim(),
          {
            agencyKey,
            capabilities,
            expectedRevision: modal.target?.revision ?? 0,
            operationId,
          },
          options,
        );
      if (withdrawingSourceLink && modal.target)
        return agencyCareApi.withdrawSourceLink(
          network.id,
          modal.target.clientId,
          {
            expectedRevision: modal.target.revision,
            reason: reason.trim(),
            operationId,
          },
          options,
        );
      return agencyCareApi.sourceLink(
        network.id,
        {
          clientId,
          programs,
          action: confirmingSourceLink ? "confirm" : "propose",
          expectedRevision: modal.target?.revision ?? selectedClientRevision,
          operationId,
        },
        options,
      );
    }, {
      title: modal.kind === "invite"
        ? "Invitation created"
        : modal.kind === "relationship"
          ? { suspend: "Agency connection suspended", resume: "Agency connection resumed", revoke: "Agency connection revoked", expire: "Agency connection expired" }[action]
          : modal.kind === "grant"
            ? "Client access updated"
            : withdrawingSourceLink
              ? modal.target?.state === "pending"
                ? "Pending connection withdrawn"
                : "Client record connection withdrawn"
              : confirmingSourceLink ? "Client record connection confirmed" : "Client record connection proposed",
      description: modal.kind === "invite" ? "Delivery is queued. The agency must accept the connection before access is added." : undefined,
    });
    if (result) onSaved();
  }
  return (
    <CareFormDialog
      open
      title={title}
      description={`${network.client.name} · ${organization.name}`}
      onClose={onClose}
      busy={mutation.saving}
      className="ac-form-dialog"
      onContentElement={setDialogContentEl}
    >
      <form onSubmit={(event) => void submit(event)} className="ac-dialog-form">
        <div className="ac-dialog-body">
          <fieldset disabled={mutation.saving} className="ac-stack">
            {modal.kind === "invite" && (
              <>
                <div className="ac-invite-modes" role="group" aria-label="Agency invitation type">
                  <Button type="button" variant="ghost" aria-pressed={invitationMode === "existing"} disabled={mutation.uncertain} onClick={() => { setInvitationMode("existing"); setFormError(""); }}>
                    <Building2 aria-hidden="true" />Existing agency
                  </Button>
                  <Button type="button" variant="ghost" aria-pressed={invitationMode === "external"} disabled={mutation.uncertain} onClick={() => { setInvitationMode("external"); setFormError(""); }}>
                    <Globe2 aria-hidden="true" />External agency
                  </Button>
                </div>
                {invitationMode === "existing" && <>
                <div className="ac-field">
                  <label htmlFor="care-agency-search">Find an existing agency</label>
                  <Input
                    id="care-agency-search"
                    type="search"
                    value={queryInput}
                    onChange={(event) => {
                      setQueryInput(event.target.value);
                      setSelectedAgency("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                    maxLength={80}
                    placeholder="Search by agency name"
                    aria-describedby="agency-search-help"
                  />
                  <small id="agency-search-help">Type at least 2 characters. Results appear as you type.</small>
                </div>
                {queryInput.trim().length >= 2 && (waitingForSearch || directory.loading) ? (
                  <CareLoad rows={1} />
                ) : directory.error ? (
                  <CareFailure
                    message={directory.error}
                    onRetry={directory.reload}
                  />
                ) : (
                  directory.data && (directory.data.items.length ? (
                    <fieldset className="ac-agency-results">
                      <legend>Matching agencies</legend>
                      <div className="ac-agency-result-list">
                        {directory.data.items.map((item) => (
                          <label key={item.agencyKey} className="ac-agency-result">
                            <input
                              type="radio"
                              name="agency-result"
                              value={item.agencyKey}
                              checked={selectedAgency === item.agencyKey}
                              onChange={() => setSelectedAgency(item.agencyKey)}
                              aria-label={`Select ${item.name}`}
                            />
                            <span className="ac-agency-result-details">
                              <strong>{item.name}</strong>
                              <small>{[item.city, item.state].filter(Boolean).join(", ") || "Location not provided"}</small>
                              <small>{item.kind === "internal" ? "CareOnBoard agency" : "External agency"} · {item.id}</small>
                              {Boolean(item.serviceTypes?.length) && <small>{item.serviceTypes?.map(careLabel).join(" · ")}</small>}
                            </span>
                            {item.verificationStatus && <CareStatus>{careLabel(item.verificationStatus)}</CareStatus>}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : (
                    <p className="ac-muted" role="status">No matching agencies. Try another name or choose External agency.</p>
                  ))
                )}
                {selectedAgency && (
                  <div className="ac-dialog-section ac-stack">
                    <div className="ac-actions">
                      <strong>{internalInvitation ? "Invitation delivery" : "Invitation recipient"}</strong>
                      <Button type="button" variant="ghost" onClick={() => setSelectedAgency("")}>Clear selection</Button>
                    </div>
                    {internalInvitation ? (
                      <CareNotice>
                        The agency's administrators and owner, along with platform
                        administrators, will receive in-app notifications and email.
                        An authorized agency administrator or owner must review and
                        accept the connection.
                      </CareNotice>
                    ) : <div className="ac-field">
                      <label htmlFor="care-invitation-email">Intended recipient work email</label>
                      <Input
                        id="care-invitation-email"
                        aria-describedby="care-invitation-email-help"
                        required
                        type="email"
                        value={email}
                        maxLength={254}
                        placeholder="name@agency.com"
                        onChange={(event) => setEmail(event.target.value)}
                      />
                      <small id="care-invitation-email-help">
                        The intended recipient must verify this email before accepting
                        for the selected organization.
                      </small>
                    </div>}
                  </div>
                )}
                </>}
                {invitationMode === "external" && (
                  <div className="ac-dialog-section ac-invite-details">
                    <h3>Agency and contact details</h3>
                    <p className="ac-muted">Invite an agency that isn't already in the directory.</p>
                    <div className="ac-form-grid">
                      <label className="ac-field">
                        <span>External agency name</span>
                        <Input
                          required
                          value={agencyName}
                          onChange={(event) => setAgencyName(event.target.value)}
                          maxLength={160}
                          placeholder="Agency name"
                        />
                      </label>
                      <label className="ac-field">
                        <span>Recipient name</span>
                        <Input
                          required
                          value={recipientName}
                          onChange={(event) => setRecipientName(event.target.value)}
                          maxLength={120}
                          placeholder="Full name"
                        />
                      </label>
                      <label className="ac-field ac-field-full">
                        <span>Recipient work email</span>
                        <Input
                          required
                          type="email"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          maxLength={254}
                          placeholder="name@agency.com"
                        />
                      </label>
                    </div>
                  </div>
                )}
                <CareNotice>
                  The recipient verifies their identity and accepts this client
                  connection. An invitation alone does not grant access.
                </CareNotice>
              </>
            )}
            {modal.kind === "relationship" && (
              <>
                <p>
                  <strong>{modal.target.name}</strong> ·{" "}
                  {careLabel(modal.target.state)}
                </p>
                <label className="ac-field">
                  <span>Action</span>
                  <select
                    value={action}
                    onChange={(event) =>
                      setAction(event.target.value as typeof action)
                    }
                  >
                    {modal.target.allowedActions?.map((value) => (
                      <option value={value} key={value}>
                        {value === "expire"
                          ? "Expire connection now"
                          : `${careLabel(value)} connection`}
                      </option>
                    ))}
                  </select>
                </label>
                <CareNotice>
                  Revoked or expired connections require a fresh invitation and new
                  client grants. Previous history does not restore access
                  automatically.
                </CareNotice>
              </>
            )}
            {modal.kind === "grant" && (
              <>
                {members.loading ? (
                  <CareLoad rows={1} />
                ) : members.error ? (
                  <CareFailure message={members.error} onRetry={members.reload} />
                ) : (
                  <>
                    <label className="ac-field">
                      <span>Current organization member</span>
                      <select
                        required
                        disabled={Boolean(modal.target)}
                        value={uid}
                        onChange={(event) => {
                          const member = members.data?.items.find(
                            (item) => item.uid === event.target.value,
                          );
                          setUid(event.target.value);
                          setSelectedMember(member || null);
                          setCapabilities((current) =>
                            current.filter((value) =>
                              (
                                member?.allowedCapabilities || [
                                  "view",
                                  "send",
                                  "submit",
                                ]
                              ).includes(value),
                            ),
                          );
                        }}
                      >
                        <option value="">Choose a permitted member</option>
                        {uid &&
                          !members.data?.items.some((member) => member.uid === uid) && (
                            <option value={uid}>
                              {selectedMember?.name || modal.target?.name || uid}
                              {selectedMember
                                ? ` · ${selectedMember.email || selectedMember.role || uid}`
                                : modal.target?.name
                                  ? ` · ${uid}`
                                  : ""}
                            </option>
                          )}
                        {members.data?.items.map((member) => (
                          <option key={member.uid} value={member.uid}>
                            {member.name} · {member.email || member.role}
                          </option>
                        ))}
                      </select>
                      <small>
                        Current membership and the permitted client capabilities are
                        verified before assignment.
                      </small>
                    </label>
                    <CarePager
                      cursor={members.data?.nextCursor}
                      disabled={mutation.saving}
                      onNext={(value) => {
                        const member = members.data?.items.find(
                          (item) => item.uid === uid,
                        );
                        if (member) setSelectedMember(member);
                        setMemberCursor(value);
                      }}
                    />
                  </>
                )}
                <fieldset>
                  <legend>Client capabilities</legend>
                  <div className="ac-check-list">
                    {(
                      members.data?.items.find((member) => member.uid === uid)
                        ?.allowedCapabilities ||
                      selectedMember?.allowedCapabilities || ["view", "send", "submit"]
                    ).map((value) => (
                      <label key={value}>
                        <input
                          type="checkbox"
                          checked={capabilities.includes(value)}
                          onChange={(event) =>
                            setCapabilities((current) =>
                              event.target.checked
                                ? [...current, value]
                                : current.filter((item) => item !== value),
                            )
                          }
                        />
                        {careLabel(value)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <CareNotice>
                  Only capabilities within your own management authority can be
                  assigned. Rejoining members require fresh grants.
                </CareNotice>
              </>
            )}
            {modal.kind === "source" && (
              <>
                {modal.target ? (
                  <>
                    <dl className="ac-details">
                      <dt>Care client</dt>
                      <dd>{network.client.name}</dd>
                      <dt>Existing destination client</dt>
                      <dd>{modal.target.clientName || modal.target.clientId}</dd>
                      {modal.target.state !== "withdrawn" && (
                        <>
                          <dt>Programs</dt>
                          <dd>{modal.target.programs.join(", ")}</dd>
                        </>
                      )}
                      <dt>Connection state</dt>
                      <dd>{careLabel(modal.target.state)}</dd>
                    </dl>
                    {modal.target.state === "withdrawn" && (
                      <fieldset>
                        <legend>Programs to confirm</legend>
                        <div className="ac-check-list">
                          {CARE_SOURCE_PROGRAMS.map((program) => (
                            <label key={program.value}>
                              <input
                                type="checkbox"
                                checked={programs.includes(program.value)}
                                onChange={(event) =>
                                  setPrograms((current) =>
                                    event.target.checked
                                      ? [...current, program.value]
                                      : current.filter(
                                          (item) => item !== program.value,
                                        ),
                                  )
                                }
                              />
                              {program.label}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </>
                ) : organization.kind === "internal" ? (
                  <CareSourceRecordFields
                    careClientName={network.client.name}
                    careAgencyName={organization.name}
                    sameAgency={sameAgencyOwner}
                    onSearch={setQuery}
                    searching={localClients.loading}
                    searchError={localClients.error}
                    onRetry={localClients.reload}
                    records={localClients.data?.items}
                    clientId={clientId}
                    onClientId={(nextId) => {
                      setClientId(nextId);
                      const match = localClients.data?.items.find(
                        (item) => item.id === nextId,
                      );
                      setSelectedClientRevision(match?.linkRevision ?? 0);
                    }}
                    programs={programs}
                    onPrograms={setPrograms}
                    confirmed={confirmed}
                    onConfirmed={setConfirmed}
                  />
                ) : (
                  <CareNotice>
                    An external care organization can participate without an
                    operational client record.
                  </CareNotice>
                )}
                {(modal.target || organization.kind !== "internal") && <label className="ac-check">
                  <input
                    type="checkbox"
                    required
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  <span>
                    {withdrawingSourceLink
                      ? modal.target?.state === "pending"
                        ? "I confirm withdrawal of this pending connection proposal."
                        : "I confirm withdrawal of this destination connection. Existing publication receipts remain in history."
                      : confirmingSourceLink
                        ? "I verified that these records refer to the same individual and confirm this connection."
                        : "I verified that these records refer to the same individual. The other agency must confirm before publication."}
                  </span>
                </label>}
              </>
            )}
            {(modal.kind === "relationship" ||
              modal.kind === "grant" ||
              withdrawingSourceLink) && (
                <label className="ac-field">
                  <span>Reason{modal.kind === "grant" ? " (optional)" : ""}</span>
                  <Textarea
                    required={modal.kind !== "grant"}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={2000}
                  />
                </label>
              )}
            {(formError || mutation.error) && (
              <CareNotice danger>
                <span>{formError || mutation.error}</span>
                {!formError && mutation.error && (
                  <>
                    {" "}
                    <IssueAiInsightButton
                      className="ml-1 inline-flex align-middle"
                      portalContainer={dialogContentEl}
                      issue={{
                        message: mutation.error,
                        label: "Care team action error",
                        severity: "error",
                        context: "action_error",
                        ...(insightProgram ? { program: insightProgram } : {}),
                      }}
                    />
                  </>
                )}
              </CareNotice>
            )}
          </fieldset>
        </div>
        <div className="ac-dialog-footer">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            aria-busy={mutation.saving}
            disabled={
              mutation.saving ||
              mutation.uncertain ||
              (modal.kind === "invite" && invitationMode === "existing" && !selectedAgency) ||
              (modal.kind === "grant" &&
                (members.loading || Boolean(members.error) || !uid)) ||
              (modal.kind === "source" &&
                !modal.target &&
                organization.kind === "external")
            }
          >
            {mutation.saving && <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
            {mutation.saving
              ? modal.kind === "invite" ? "Sending invitation…" : "Saving…"
              : modal.kind === "invite"
                ? "Send invitation"
                : withdrawingSourceLink
                  ? modal.target?.state === "pending"
                    ? "Withdraw pending connection"
                    : "Withdraw connection"
                  : "Confirm"}
          </Button>
        </div>
      </form>
    </CareFormDialog>
  );
}
