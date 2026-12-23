import { useEffect, useId, useState } from "react";
import { Link, useInRouterContext } from "react-router";
import { ShieldCheck } from "lucide-react";
import { agencyField, agencyOutlineButton, agencyPrimaryButton, agencyRowLink } from "@/components/agency/AgencyListKit";
import { Routes } from "@/routes/constants";
import { cn } from "@/lib/utils";
import {
  getOnboardingGates,
  onboardingGateErrorMessage,
  saveOnboardingGate,
  type OnboardingGateStatus,
  type OnboardingGates,
  type OnboardingModuleState,
  type OnboardingScreeningGate,
} from "@/lib/api/onboarding-gates";

const STATUS_OPTIONS: Array<{ value: OnboardingGateStatus; label: string }> = [
  { value: "not_started", label: "Not started" },
  { value: "pending", label: "Pending" },
  { value: "cleared", label: "Cleared" },
  { value: "not_cleared", label: "Not cleared" },
];
const MODULE_LABELS: Record<OnboardingModuleState, string> = {
  cleared: "Cleared",
  missing: "Not completed",
  awaiting_review: "Certificate awaiting review",
  unavailable: "Certificate needs review",
  completed_after_start: "Completed after today",
};

const pillClass = (cleared: boolean) => cn(
  "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
  cleared
    ? "bg-[#e7f6ef] text-[#067647] dark:bg-[#12b76a]/15 dark:text-[#6ce9a6]"
    : "bg-[#fff4e5] text-[#b54708] dark:bg-[#f79009]/15 dark:text-[#fec84b]",
);
const formatDate = (value: string | null) => value ? new Date(`${value}T00:00:00`).toLocaleDateString() : null;

interface Draft { status: OnboardingGateStatus; clearedOn: string; reference: string; note: string }

function GateEditor({ gate, today, saving, error, onCancel, onSave }: {
  gate: OnboardingScreeningGate; today: string; saving: boolean; error: string | null;
  onCancel: () => void; onSave: (draft: Draft) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>({ status: gate.status, clearedOn: gate.clearedOn || "", reference: gate.reference || "", note: gate.note || "" });
  const needsDate = draft.status === "cleared" && !draft.clearedOn;
  return (
    <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); if (!needsDate) onSave(draft); }}>
      <label className="grid gap-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]" htmlFor={`${id}-status`}>
        Result
        <select id={`${id}-status`} className={cn(agencyField, "h-10")} value={draft.status} disabled={saving}
          onChange={event => setDraft({ ...draft, status: event.target.value as OnboardingGateStatus })}>
          {STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {draft.status === "cleared" && (
        <label className="grid gap-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]" htmlFor={`${id}-date`}>
          Date cleared (required)
          <input id={`${id}-date`} type="date" max={today} required className={cn(agencyField, "h-10")} value={draft.clearedOn} disabled={saving}
            onChange={event => setDraft({ ...draft, clearedOn: event.target.value })} />
        </label>
      )}
      <label className="grid gap-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]" htmlFor={`${id}-reference`}>
        Reference (optional)
        <input id={`${id}-reference`} maxLength={100} placeholder="PCN, case or lab number" className={cn(agencyField, "h-10")} value={draft.reference} disabled={saving}
          onChange={event => setDraft({ ...draft, reference: event.target.value })} />
      </label>
      <label className="grid gap-1 text-[13px] text-[#4b535b] sm:col-span-2 dark:text-[#9aa4a8]" htmlFor={`${id}-note`}>
        Note (optional)
        <textarea id={`${id}-note`} maxLength={500} rows={2} className={cn(agencyField, "py-2")} value={draft.note} disabled={saving}
          onChange={event => setDraft({ ...draft, note: event.target.value })} />
      </label>
      {error && <p role="alert" className="text-[13px] text-[#b42318] sm:col-span-2 dark:text-[#f8a1a1]">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className={agencyPrimaryButton} disabled={saving || needsDate}>{saving ? "Saving..." : "Save"}</button>
        <button type="button" className={agencyOutlineButton} disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/**
 * NJ DDD pre-service gates for one DSP: the four screenings the agency records here and the
 * pre-service CDS modules whose certificates are reviewed on the Trainings page. The
 * "NJ DDD onboarding gates" assignment check uses the same data to block assignments and
 * clock-in until every gate is cleared.
 */
function ReviewTrainingsLink({ href }: { href: string }) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <Link to={href} className={agencyRowLink}>
        Review in Trainings
      </Link>
    );
  }
  return (
    <a href={href} className={agencyRowLink}>
      Review in Trainings
    </a>
  );
}

export default function OnboardingGatesCard({ employeeId, agencyId }: { employeeId: string; agencyId?: string }) {
  const [gates, setGates] = useState<OnboardingGates | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    getOnboardingGates(employeeId, agencyId, controller.signal)
      .then(setGates)
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [employeeId, agencyId, reload]);

  if (loadError && !gates) {
    return (
      <section role="alert" className="rounded-[16px] border border-[#f0c8c4] bg-[#fdf3f2] p-5 text-sm text-[#b42318] dark:border-[#ff6b5e]/30 dark:bg-[#ff6b5e]/10 dark:text-[#f8a1a1]">
        NJ DDD onboarding gates could not be loaded. <button type="button" className="font-semibold underline" onClick={() => setReload(value => value + 1)}>Try again</button>
      </section>
    );
  }
  if (!gates) return <section aria-label="Loading NJ DDD onboarding gates" aria-busy="true" role="status" className="h-40 animate-pulse rounded-[16px] bg-[#f4f5f6] dark:bg-white/5" />;

  const save = async (gateId: string, draft: Draft) => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await saveOnboardingGate(employeeId, gateId, {
        status: draft.status,
        clearedOn: draft.status === "cleared" ? draft.clearedOn : null,
        reference: draft.reference.trim() || null,
        note: draft.note.trim() || null,
        expectedRevision: gates.revision,
      }, agencyId);
      setGates(next);
      setEditing(null);
    } catch (error) {
      setSaveError(onboardingGateErrorMessage(error, "The gate could not be saved. Please try again."));
      if ((error as { response?: { status?: number } })?.response?.status === 409) setReload(value => value + 1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="NJ DDD onboarding gates" className="rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b]">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f4f5f6] text-[#007679] dark:bg-white/5 dark:text-[#7fd3d3]">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">NJ DDD onboarding gates</h3>
            <p className="mt-0.5 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
              When the "NJ DDD onboarding gates" assignment check is on, this DSP can't be assigned or clock in until every gate is cleared.
            </p>
          </div>
        </div>
        <span className={pillClass(gates.cleared)}>{gates.cleared ? "All cleared" : "Not cleared"}</span>
      </header>

      <ul aria-label="Background screenings">
        {gates.screenings.map(gate => {
          const cleared = gate.status === "cleared" && Boolean(gate.clearedOn);
          const details = [
            gate.status === "cleared" && gate.clearedOn ? `Cleared ${formatDate(gate.clearedOn)}` : STATUS_OPTIONS.find(option => option.value === gate.status)?.label,
            gate.reference ? `Ref. ${gate.reference}` : null,
          ].filter(Boolean).join(" · ");
          return (
            <li key={gate.id} className="border-b border-[#eceef0] px-5 py-4 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{gate.label}</p>
                  <p className="text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{details}</p>
                  {gate.note && <p className="mt-1 text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">{gate.note}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <span className={pillClass(cleared)}>{cleared ? "Cleared" : "Not cleared"}</span>
                  {editing !== gate.id && (
                    <button type="button" className={agencyRowLink} disabled={saving} onClick={() => { setSaveError(null); setEditing(gate.id); }} aria-label={`Update ${gate.label}`}>
                      Update
                    </button>
                  )}
                </div>
              </div>
              {editing === gate.id && (
                <GateEditor gate={gate} today={gates.today} saving={saving} error={saveError}
                  onCancel={() => { setEditing(null); setSaveError(null); }} onSave={draft => void save(gate.id, draft)} />
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1 pt-4">
        <div>
          <p className="text-[13px] font-semibold text-[#4b535b] dark:text-[#9aa4a8]">Pre-service CDS modules</p>
          <p className="text-[12px] text-[#6b737b] dark:text-[#8a9498]">
            Staff upload completion certificates from Trainings on their dashboard; cleared once approved on the Trainings page.
          </p>
        </div>
        <ReviewTrainingsLink href={`${Routes.agency.trainings}?employeeId=${encodeURIComponent(employeeId)}`} />
      </div>
      <ul aria-label="Pre-service CDS modules">
        {gates.modules.map(module => (
          <li key={module.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eceef0] px-5 py-3 last:border-b-0 dark:border-white/10">
            <div className="min-w-0">
              <p className="text-[14px] text-[#10141a] dark:text-[#f4f6f7]">{module.label}</p>
              <p className="text-[13px] text-[#4b535b] dark:text-[#9aa4a8]">
                {module.completedOn ? `Completed ${formatDate(module.completedOn)}` : MODULE_LABELS[module.state] || "Not completed"}
              </p>
            </div>
            <span className={pillClass(module.state === "cleared")}>{module.state === "cleared" ? "Cleared" : "Not cleared"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
