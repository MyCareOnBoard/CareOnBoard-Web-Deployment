import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Gift, RefreshCw } from "lucide-react";
import SettingsSectionCard from "./SettingsSectionCard";
import SettingsSectionRow from "./SettingsSectionRow";
import { Button } from "@/components/ui/button";
import {
  useGetAgencyReferralSummaryQuery,
  useRotateAgencyReferralCodeMutation,
  type AgencyReferralStatus,
} from "@/lib/api/agency-referrals";

const STATUS_LABELS: Record<AgencyReferralStatus, string> = {
  attributed: "Attributed",
  pending_hold: "Pending hold",
  qualified: "Qualified",
  rewarded: "Rewarded",
  voided: "Voided",
};

const STATUS_STYLES: Record<AgencyReferralStatus, string> = {
  attributed: "bg-[#e6f4f4] text-[#007679] dark:bg-[#007679]/15 dark:text-[#7fd3d3]",
  pending_hold: "bg-[#fef3e2] text-[#9a5b00] dark:bg-[#9a5b00]/15 dark:text-[#f0b848]",
  qualified: "bg-[#e8f7ed] text-[#1a7a3a] dark:bg-[#1a7a3a]/15 dark:text-[#5fd07a]",
  rewarded: "bg-[#e6f4f4] text-[#003839] dark:bg-[#003839]/15 dark:text-[#7fd3d3]",
  voided: "bg-[#fdecec] text-[#b42318] dark:bg-[#b42318]/15 dark:text-[#f3a08c]",
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return iso;
  }
}

function KpiTile({ label, value, sublabel }: { label: string; value: string; sublabel?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[12px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]">
      <span className="text-[13px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">{label}</span>
      <span className="text-2xl font-bold text-[#003839] dark:text-[#f4f6f7]">{value}</span>
      {sublabel && <span className="text-xs text-[#5d6b73] dark:text-[#9aa4a8]">{sublabel}</span>}
    </div>
  );
}

export default function ReferralsTab({ isAgencyOwner }: { isAgencyOwner: boolean }) {
  const { data: summary, isLoading, isError } = useGetAgencyReferralSummaryQuery(undefined);
  const [rotateCode, { isLoading: rotating }] = useRotateAgencyReferralCodeMutation();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rotateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelRotateConfirm = useCallback(() => {
    setConfirmRotate(false);
    if (rotateTimeoutRef.current) {
      clearTimeout(rotateTimeoutRef.current);
      rotateTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
      if (rotateTimeoutRef.current) {
        clearTimeout(rotateTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmRotate) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancelRotateConfirm();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmRotate, cancelRotateConfirm]);

  async function copyToClipboard(text: string, field: string, label: string) {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedField(field);
      toast.success(`${label} copied`);
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
        copyTimeoutRef.current = null;
      }, 2000);
    } else {
      toast.error(`Could not copy ${label.toLowerCase()}`);
    }
  }

  async function handleRotate() {
    if (!confirmRotate) {
      setConfirmRotate(true);
      if (rotateTimeoutRef.current) {
        clearTimeout(rotateTimeoutRef.current);
      }
      rotateTimeoutRef.current = setTimeout(() => {
        setConfirmRotate(false);
        rotateTimeoutRef.current = null;
      }, 8000);
      return;
    }
    cancelRotateConfirm();
    try {
      await rotateCode().unwrap();
      toast.success("Referral code rotated");
    } catch {
      toast.error("Could not rotate referral code");
    }
  }

  if (isLoading) {
    return <p className="text-sm text-[#5d6b73] dark:text-[#9aa4a8]">Loading…</p>;
  }

  if (isError || !summary) {
    return <p role="alert" className="text-sm text-[#b42318] dark:text-[#f8a1a1]">Referral summary could not be loaded.</p>;
  }

  if (summary.enabled === false) {
    return (
      <SettingsSectionCard
        title="Referral program"
        subtitle="Agency referrals are not currently enabled for your agency."
      >
        <p className="text-sm text-[#5d6b73] dark:text-[#9aa4a8]">
          Your agency does not currently have access to the referral program. Contact CareOnBoard support if you believe this is unexpected.
        </p>
      </SettingsSectionCard>
    );
  }

  const wallet = summary.wallet;
  const code = summary.code;
  const shareUrl = summary.shareUrl;
  const holdDays = summary.config?.holdDays ?? 30;
  const referrerMonths = summary.config?.referrerMonths ?? 1;
  const annualCapMonths = summary.config?.annualCapMonths ?? 6;
  const referrals = summary.referrals ?? [];

  return (
    <div className="flex flex-col gap-6">
      {/* Referral Code & Share Link */}
      <SettingsSectionCard
        title="Referral code & share link"
        subtitle="Share your code with other agencies. When they sign up and pay, you both earn free months."
      >
        <SettingsSectionRow
          title="Your referral code"
          description="Give this code to agencies you refer to CareOnBoard."
        >
          <div className="flex items-center gap-3">
            {code ? (
              <code className="rounded-lg border border-[#e4e7ea] bg-[#f4f5f6] px-4 py-2 font-mono text-sm font-semibold text-[#003839] dark:border-white/10 dark:bg-[#141b21] dark:text-[#7fd3d3]">
                {code}
              </code>
            ) : (
              <span className="text-sm text-[#5d6b73] dark:text-[#9aa4a8]">No active code</span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              disabled={!code}
              onClick={() => code && copyToClipboard(code, "code", "Code")}
            >
              {copiedField === "code" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedField === "code" ? "Copied" : "Copy code"}
            </Button>
          </div>
        </SettingsSectionRow>

        <SettingsSectionRow
          title="Share link"
          description="A ready-to-share link with your code embedded."
        >
          <div className="flex items-center gap-3">
            {shareUrl ? (
              <span className="min-w-0 truncate text-sm text-[#007679] dark:text-[#7fd3d3]" title={shareUrl}>
                {shareUrl}
              </span>
            ) : (
              <span className="text-sm text-[#5d6b73] dark:text-[#9aa4a8]">No share link</span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              disabled={!shareUrl}
              onClick={() => shareUrl && copyToClipboard(shareUrl, "shareUrl", "Share link")}
            >
              {copiedField === "shareUrl" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedField === "shareUrl" ? "Copied" : "Copy link"}
            </Button>
          </div>
        </SettingsSectionRow>

        {isAgencyOwner && code && (
          <SettingsSectionRow
            title="Rotate referral code"
            description="Generate a new code and share link. The old code stops working immediately."
          >
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={rotating}
                onClick={() => void handleRotate()}
              >
                <RefreshCw className="h-4 w-4" />
                {confirmRotate ? "Click again to confirm" : rotating ? "Rotating…" : "Rotate code"}
              </Button>
              {confirmRotate && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={rotating}
                  onClick={cancelRotateConfirm}
                >
                  Cancel
                </Button>
              )}
            </div>
          </SettingsSectionRow>
        )}
      </SettingsSectionCard>

      {/* How it works */}
      <SettingsSectionCard
        title="How it works"
        subtitle="Both you and the referred agency earn free subscription months."
      >
        <ol className="flex flex-col gap-3 text-sm text-[#10141a] dark:text-[#f4f6f7]">
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007679] text-xs font-bold text-white dark:bg-[#007679]">1</span>
            <span>Share your referral code or link with another agency.</span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007679] text-xs font-bold text-white dark:bg-[#007679]">2</span>
            <span>They sign up for CareOnBoard and confirm a paid subscription.</span>
          </li>
          <li className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#007679] text-xs font-bold text-white dark:bg-[#007679]">3</span>
            <span>
              After a {holdDays}-day paid hold, you each get {referrerMonths} free month
              {referrerMonths !== 1 ? "s" : ""} — up to {annualCapMonths} free months per year.
            </span>
          </li>
        </ol>
      </SettingsSectionCard>

      {/* Credit Balance Summary */}
      {wallet && (
        <SettingsSectionCard
          title="Credit balance"
          subtitle="Free months earned through referrals, applied to your CareOnBoard subscription."
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiTile
              label="Available credits"
              value={`${wallet.availableMonths} mo`}
              sublabel="Ready to apply"
            />
            <KpiTile
              label={`Pending ${holdDays}-day hold`}
              value={`${wallet.pendingMonths} mo`}
              sublabel="Waiting for hold period"
            />
            <KpiTile
              label="Applied to subscription"
              value={`${wallet.appliedMonths} mo`}
              sublabel="Lifetime applied"
            />
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-[#cfeaea] bg-[#f2fbfb] p-3 text-sm text-[#10141a] dark:border-[#00a3a7]/25 dark:bg-[#00a3a7]/10 dark:text-[#f4f6f7]">
            <Gift className="h-4 w-4 shrink-0 text-[#007679] dark:text-[#7fd3d3]" />
            <span>
              {wallet.ytdEarnedMonths} of {wallet.annualCapMonths} free months used in {wallet.ytdYear}
              {wallet.annualCapRemainingMonths > 0 && ` · ${wallet.annualCapRemainingMonths} remaining`}
            </span>
          </div>
        </SettingsSectionCard>
      )}

      {/* Referred Agencies Table */}
      <SettingsSectionCard
        title="Referred agencies"
        subtitle="Agencies that signed up using your referral code."
      >
        {referrals.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Gift className="h-8 w-8 text-[#d5dadf] dark:text-[#4b535b]" />
            <p className="text-sm text-[#5d6b73] dark:text-[#9aa4a8]">
              No referrals yet. Share your code to start earning free months.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#e4e7ea] text-left dark:border-white/10">
                  <th className="py-2 pr-4 font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Agency</th>
                  <th className="py-2 pr-4 font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Date onboarded</th>
                  <th className="py-2 pr-4 font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Status</th>
                  <th className="py-2 pr-4 font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Reward</th>
                </tr>
              </thead>
              <tbody>
                {referrals.map((ref) => (
                  <tr key={ref.referredAgencyId} className="border-b border-[#edf1f2] last:border-0 dark:border-white/5">
                    <td className="py-3 pr-4 font-medium text-[#10141a] dark:text-[#f4f6f7]">{ref.referredAgencyName}</td>
                    <td className="py-3 pr-4 text-[#5d6b73] dark:text-[#9aa4a8]">{formatDate(ref.createdAt)}</td>
                    <td className="py-3 pr-4">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[ref.status]}`}>
                        {STATUS_LABELS[ref.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[#5d6b73] dark:text-[#9aa4a8]">{ref.rewardMonths} free month{ref.rewardMonths !== 1 ? "s" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsSectionCard>

      {/* Program Terms Disclosure */}
      <SettingsSectionCard
        title="Program terms"
        subtitle="Important details about referral credits."
      >
        <div className="flex flex-col gap-2 text-sm text-[#5d6b73] dark:text-[#9aa4a8]">
          <p>
            Referral credits apply strictly to your agency's CareOnBoard software subscription and have no cash value.
          </p>
          <p>
            Credits are completely independent of client care coordination or patient referrals. They do not affect
            billing for client services, payroll, or any care-related activity.
          </p>
          <p>
            Free months are capped at {annualCapMonths} per calendar year. The {holdDays}-day hold ensures
            the referred agency maintains an active paid subscription before credits are released.
          </p>
        </div>
      </SettingsSectionCard>
    </div>
  );
}
