import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getFinalReviewChecklist, FinalReviewChecklistItem } from "@/lib/api/job-application";

type ReviewItemStatus = "confirmed" | "pending";

interface ReviewItem {
  id: string;
  title: string;
  date: string;
  time: string;
  status: ReviewItemStatus;
}

interface FinalReviewStepProps {
  onSuccess?: () => void;
}

const STATUS_STYLES: Record<
  ReviewItemStatus,
  { label: string; badgeClassName: string; connectorColor: string; haloShadow: string }
> = {
  confirmed: {
    label: "Confirmed",
    badgeClassName: "bg-[#e6f6ed] border-[0.5px] border-[#16924f] text-[#16924f] dark:bg-[#20a35c]/15 dark:border-[#7fd6a3] dark:text-[#7fd6a3]",
    connectorColor: "#007679",
    haloShadow: "shadow-[0_0_0_6px_rgba(0,118,121,0.18)]",
  },
  pending: {
    label: "Pending",
    badgeClassName: "bg-[#eef1f2] border-[0.5px] border-[#b2b2b3] text-[#5d6b73] dark:bg-white/10 dark:border-white/20 dark:text-[#c9d3d6]",
    connectorColor: "#d9d9d9",
    haloShadow: "shadow-[0_0_0_6px_rgba(217,217,217,0.2)]",
  },
};

function StatusBadge({ status }: { status: ReviewItemStatus }) {
  const { label, badgeClassName } = STATUS_STYLES[status];

  return (
    <span
      className={cn(
        "inline-flex min-w-[90px] items-center justify-center gap-[4px] rounded-[60px] border-solid px-[10px] py-[6px] text-center text-[12px] font-semibold leading-[normal]",
        badgeClassName
      )}
    >
      {label}
    </span>
  );
}

interface TimelineIndicatorProps {
  status: ReviewItemStatus;
  isFirst: boolean;
  isLast: boolean;
  previousStatus?: ReviewItemStatus;
}

function TimelineIndicator({ status, isFirst, isLast }: TimelineIndicatorProps) {
  const currentStyle = STATUS_STYLES[status];

  return (
    <div className="box-border flex h-full w-[12px] flex-col items-center px-0 pb-px pt-0">
      {/* Center dot with halo */}
      <div className="relative size-[12px] shrink-0">
        <span
          className={cn(
            "block size-[12px] rounded-full",
            status === "confirmed" ? "bg-[#007679] dark:bg-[#00a3a7]" : "bg-[#d9d9d9] dark:bg-white/20",
            isFirst ? currentStyle.haloShadow : null

          )}
        />
      </div>

      {/* Bottom connector line */}
      {!isLast ? (
        <div
          className={cn(
            "absolute h-[85px] w-[3px]",
            status === "confirmed" ? "bg-[#007679] dark:bg-[#00a3a7]" : "bg-[#d9d9d9] dark:bg-white/20"
          )}
        />
      ) : null}
    </div>
  );
}

export default function FinalReviewStep({ onSuccess }: FinalReviewStepProps) {
  const [checklist, setChecklist] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allConfirmed, setAllConfirmed] = useState(false);

  useEffect(() => {
    const fetchChecklist = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await getFinalReviewChecklist();

        // Sort by order and map to ReviewItem format
        const mappedChecklist = response.checklist
          .sort((a, b) => a.order - b.order)
          .map((item) => formatChecklistItem(item));

        setChecklist(mappedChecklist);
        setAllConfirmed(response.summary.allConfirmed);
      } catch (err) {
        console.error('Error fetching final review checklist:', err);
        setError('Failed to load checklist. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchChecklist();
  }, []);

  const formatChecklistItem = (item: FinalReviewChecklistItem): ReviewItem => {
    const confirmedDate = item.confirmedAt ? new Date(item.confirmedAt) : null;

    return {
      id: item.id,
      title: item.title,
      date: confirmedDate ? formatDate(confirmedDate) : "Pending",
      time: confirmedDate ? formatTime(confirmedDate) : "",
      status: item.status,
    };
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (date: Date): string => {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const helperMessage = allConfirmed
    ? "Everything is accepted, You can move to stage 5"
    : "Once everything is accepted, You can move to stage 5";

  if (loading) {
    return (
      <section className="flex flex-col gap-6">
        <header className="space-y-2">
          <h4 className="max-w-[620px] text-lg font-semibold leading-[1.4] text-[#10141a] dark:text-[#f4f6f7]">
            Wait while all your documents and background checks are being reviewed. You will receive notifications as each checks are Confirmed or Rejected.
          </h4>
        </header>
        <div className="rounded-[12px] border border-[#e8edef] bg-white p-6 dark:border-white/10 dark:bg-[#1b232b]">
          <div className="flex items-center justify-center py-12">
            <div className="space-y-3 text-center">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-[#007679] border-r-transparent dark:border-[#7fe0e2] dark:border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]" />
              <p className="text-[14px] font-medium text-[#5d6b73] dark:text-[#9aa4a8]">Loading checklist...</p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="flex flex-col gap-6">
        <header className="space-y-2">
          <h4 className="max-w-[620px] text-lg font-semibold leading-[1.4] text-[#10141a] dark:text-[#f4f6f7]">
            Wait while all your documents and background checks are being reviewed. You will receive notifications as each checks are Confirmed or Rejected.
          </h4>
        </header>
        <div className="rounded-[12px] border border-red-200 bg-red-50 p-6 dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10">
          <div className="flex items-center gap-3">
            <svg className="w-5 h-5 text-red-500" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd" />
            </svg>
            <p className="text-[14px] font-medium text-red-800 dark:text-[#f3a08c]">{error}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="space-y-2">
        <h4 className="max-w-[620px] text-lg font-semibold leading-[1.4] text-[#10141a] dark:text-[#f4f6f7]">
          Wait while all your documents and background checks are being reviewed. You will receive notifications as each checks are Confirmed or Rejected.
        </h4>
      </header>

      <div className="rounded-[12px] border border-[#e8edef] bg-white p-6 dark:border-white/10 dark:bg-[#1b232b]">
        <ol className="space-y-0">
          {checklist.map((item, index) => {
            const isFirst = index === 0;
            const isLast = index === checklist.length - 1;
            const previousStatus = checklist[index - 1]?.status;

            return (
              <li
                key={item.id}
                className="flex items-center gap-6 py-5 first:pt-0 last:pb-0"
              >
                <StatusBadge status={item.status} />

                <TimelineIndicator
                  status={item.status}
                  previousStatus={previousStatus}
                  isFirst={isFirst}
                  isLast={isLast}
                />

                <div className="space-y-2">
                  <p className="text-[14px] font-semibold leading-[1.4] text-[#10141a] dark:text-[#f4f6f7]">{item.title}</p>
                  {item.date !== "Pending" ? (
                    <div className="flex items-center gap-[6px] text-[12px] font-medium leading-[1.4] text-[#5d6b73] dark:text-[#9aa4a8]">
                      <span>{item.date}</span>
                      <span className="inline-block size-[4px] rounded-full bg-[#cccccd]" />
                      <span>{item.time}</span>
                    </div>
                  ) : (
                    <p className="text-[12px] font-medium leading-[1.4] text-[#5d6b73] dark:text-[#9aa4a8]">Pending confirmation</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
        <p className="text-[14px] font-medium leading-[1.4] text-[#5d6b73] dark:text-[#9aa4a8]">{helperMessage}</p>
        <Button
          type="button"
          variant={allConfirmed ? "default" : "secondary"}
          disabled={!allConfirmed}
          className={cn(
            "h-10 gap-[10px] rounded-[6px] px-5 text-[14px]",
            allConfirmed
              ? "dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]"
              : "!bg-[#b2b2b3] text-white opacity-100 dark:!bg-white/15"
          )}
          onClick={onSuccess}
        >
          <span>Next</span>
          <svg className="w-5 h-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M4 10H16M16 10L10 4M16 10L10 16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Button>
      </div>
    </section>
  );
}

