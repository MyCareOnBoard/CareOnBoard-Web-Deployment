import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Page header for admin detail pages: a round back button where list pages show their icon. */
export function AdminBackHeader({ title, description, backLabel, onBack, actions, className }: {
  title: ReactNode;
  description?: ReactNode;
  /** Accessible name of the back button, e.g. "Back to agency directory". */
  backLabel: string;
  onBack: () => void;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 border-b border-[#eceef0] pb-6 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between", className)}>
      <div className="flex min-w-0 items-center gap-4">
        <button
          type="button"
          aria-label={backLabel}
          onClick={onBack}
          className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-full border border-[#dcdfe2] text-[#10141a] transition-colors hover:bg-[#f4f6f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5"
        >
          <ArrowLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[28px] font-medium leading-tight text-[#10141a] dark:text-[#f4f6f7]">{title}</h1>
          {description && <p className="mt-0.5 truncate text-sm text-[#5b636b] dark:text-[#9aa4a8]">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
