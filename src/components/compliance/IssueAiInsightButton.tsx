import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useInRouterContext } from "react-router";
import { BarChart2, Loader2, Sparkles } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  complianceIssueCacheKey,
  getCachedComplianceIssueInsight,
  getComplianceIssueInsight,
  type ComplianceIssueInsight,
  type ComplianceIssueInsightRequest,
} from "@/lib/api/compliance-insights";
import {
  parseInsightPageLinks,
  type InsightLinkContext,
} from "./insightPageLinks";
import { hasAppNavigate, navigateWithAppRouter } from "@/lib/appRouterNavigate";

const INSIGHT_LINK_CLASS =
  "font-medium text-[#007679] underline decoration-[#007679]/60 underline-offset-2 transition-colors hover:text-[#005c5e] hover:decoration-[#005c5e] focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#007679] dark:text-[#7fd3d3] dark:decoration-[#7fd3d3]/60 dark:hover:text-[#a6e5e5]";

function InsightPageLink({
  href,
  children,
  onNavigate,
}: {
  href: string;
  children: ReactNode;
  onNavigate?: () => void;
}) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <Link to={href} onClick={() => onNavigate?.()} className={INSIGHT_LINK_CLASS}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      onClick={(event) => {
        const isPlainLeftClick =
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey;
        if (isPlainLeftClick && hasAppNavigate()) {
          event.preventDefault();
          onNavigate?.();
          navigateWithAppRouter(href);
          return;
        }
        onNavigate?.();
      }}
      className={INSIGHT_LINK_CLASS}
    >
      {children}
    </a>
  );
}

function LinkedInsightText({
  text,
  linkContext,
  onNavigate,
}: {
  text: string;
  linkContext?: InsightLinkContext;
  onNavigate?: () => void;
}) {
  const segments = parseInsightPageLinks(text, linkContext);
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "link" ? (
          <InsightPageLink
            key={`${index}-${segment.href}`}
            href={segment.href}
            onNavigate={onNavigate}
          >
            {segment.text}
          </InsightPageLink>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

export interface IssueAiInsightButtonProps {
  issue: ComplianceIssueInsightRequest;
  linkContext?: InsightLinkContext;
  className?: string;
  ariaLabel?: string;
  portalContainer?: HTMLElement | null;
  onOpenChange?: (open: boolean) => void;
  onNavigate?: () => void;
}

/**
 * Compact inline sparkles button placed after a failed action error or blocking message.
 * Opens a viewport-safe Radix Popover matching the agency dashboard AIInsightsCard design
 * explaining why the action couldn't go through and how to resolve it in CareOnBoard.
 */
export function IssueAiInsightButton({
  issue,
  linkContext,
  className,
  ariaLabel = "AI insight: how to resolve",
  portalContainer,
  onOpenChange,
  onNavigate,
}: IssueAiInsightButtonProps) {
  const key = complianceIssueCacheKey(issue);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [data, setData] = useState<ComplianceIssueInsight | null>(
    () => getCachedComplianceIssueInsight(issue) ?? null,
  );
  const activeKeyRef = useRef(key);
  const prevKeyRef = useRef(key);
  const openRef = useRef(open);
  openRef.current = open;
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const keyChanged = prevKeyRef.current !== key;
    prevKeyRef.current = key;
    activeKeyRef.current = key;
    abortRef.current?.abort();
    abortRef.current = null;
    const cached = getCachedComplianceIssueInsight(issue);
    setData(cached ?? null);
    setLoading(false);
    setError(false);
    if (keyChanged && openRef.current) {
      setOpen(false);
      onOpenChangeRef.current?.(false);
    }
  }, [key]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadInsight = useCallback(async () => {
    const cached = getCachedComplianceIssueInsight(issue);
    if (cached) {
      setData(cached);
      setError(false);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestKey = key;
    setLoading(true);
    setError(false);

    try {
      const result = await getComplianceIssueInsight(issue, controller.signal);
      if (activeKeyRef.current !== requestKey || controller.signal.aborted) return;
      setData(result);
    } catch {
      if (activeKeyRef.current !== requestKey || controller.signal.aborted) return;
      setError(true);
    } finally {
      if (activeKeyRef.current === requestKey && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [issue, key]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    onOpenChange?.(nextOpen);
    if (nextOpen && !data && !loading) {
      void loadInsight();
    }
  };

  const handleLinkNavigate = () => {
    onNavigate?.();
    handleOpenChange(false);
  };

  if (!issue.message.trim()) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="issue-ai-insight-trigger"
          title={ariaLabel}
          aria-label={ariaLabel}
          onClick={(event) => event.stopPropagation()}
          className={cn(
            "inline-flex h-6 w-6 min-h-0 min-w-0 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#007679] transition-colors hover:bg-[#E6F5F5] hover:text-[#005c5e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:text-[#7fd3d3] dark:hover:bg-white/10",
            open && "bg-[#E6F5F5] text-[#005c5e] dark:bg-white/15",
            className,
          )}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        avoidCollisions
        portalContainer={portalContainer}
        onClick={(event) => event.stopPropagation()}
        className="pointer-events-auto z-[1000000000] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#E8ECEF] bg-white p-3 text-left shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-[#1b232b]"
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-4 text-[#12B5B0]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span className="text-[13px] font-medium">Generating insight…</span>
          </div>
        ) : error || (!data?.insight && !data?.recommendation) ? (
          <div role="status" className="space-y-2 p-2 text-[13px] text-[#4b535b] dark:text-[#c7d0d6]">
            <p>Insight unavailable. Try again.</p>
            <button
              type="button"
              onClick={() => void loadInsight()}
              className="cursor-pointer text-xs font-medium text-[#007679] underline underline-offset-2 hover:no-underline dark:text-[#7fd3d3]"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="rounded-xl bg-[#E6F5F5] p-3.5 dark:bg-[#0f7e7d]/15">
              <div className="mb-1.5 flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-[#12B5B0]" aria-hidden="true" />
                <span className="text-[13px] font-semibold text-[#12B5B0]">
                  AI insight
                </span>
              </div>
              <p className="text-[13px] leading-snug text-[#111827] dark:text-[#f4f6f7]">
                <LinkedInsightText
                  text={data.insight}
                  linkContext={linkContext}
                  onNavigate={handleLinkNavigate}
                />
              </p>
            </div>
            <div className="rounded-xl bg-[#EEEEF6] p-3.5 dark:bg-white/5">
              <div className="mb-1.5 flex items-center gap-2">
                <BarChart2 className="h-4 w-4 shrink-0 text-[#12B5B0]" aria-hidden="true" />
                <span className="text-[13px] font-semibold text-[#12B5B0]">
                  How to resolve
                </span>
              </div>
              <p className="text-[13px] leading-snug text-[#111827] dark:text-[#f4f6f7]">
                <LinkedInsightText
                  text={data.recommendation}
                  linkContext={linkContext}
                  onNavigate={handleLinkNavigate}
                />
              </p>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default IssueAiInsightButton;
