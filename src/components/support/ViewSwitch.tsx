import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

/** Fades the edge that has more tabs past it, so a cut-off tab reads as "scroll for more". */
const EDGE_FADE = {
  none: undefined,
  start: "linear-gradient(to right, transparent, #000 24px)",
  end: "linear-gradient(to left, transparent, #000 24px)",
  both: "linear-gradient(to right, transparent, #000 24px, #000 calc(100% - 24px), transparent)",
} as const;

/**
 * A segmented switch between views of one page, as links so each view has a URL.
 * On a narrow screen it stays inside the page and scrolls sideways, with the
 * current view scrolled into sight.
 */
export function ViewSwitch<T extends string>({ value, options, label, className }: {
  value: T;
  options: { value: T; label: string; to: string; badge?: number }[];
  label: string;
  className?: string;
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const [edge, setEdge] = useState<keyof typeof EDGE_FADE>("none");

  const updateEdge = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const before = nav.scrollLeft > 1;
    const after = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1;
    setEdge(before && after ? "both" : before ? "start" : after ? "end" : "none");
  }, []);

  // Keep the current view in sight; scrolls only the switch, never the page.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active) {
      const left = active.offsetLeft - nav.offsetLeft;
      if (left < nav.scrollLeft || left + active.offsetWidth > nav.scrollLeft + nav.clientWidth) {
        nav.scrollLeft = left - (nav.clientWidth - active.offsetWidth) / 2;
      }
    }
    updateEdge();
  }, [value, updateEdge]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateEdge);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [updateEdge]);

  const mask = EDGE_FADE[edge];

  return (
    <nav
      ref={navRef}
      aria-label={label}
      onScroll={updateEdge}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className={cn("scrollbar-hide inline-flex min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-full bg-[#eef2f3] p-1 dark:bg-white/10", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Link
            key={option.value}
            to={option.to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#007679]",
              active ? "bg-white text-[#10141a] shadow-[0_1px_2px_rgba(16,40,44,0.12)] dark:bg-[#2a3138] dark:text-[#f4f6f7]" : "text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-[#f4f6f7]",
            )}
          >
            {option.label}
            {!!option.badge && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#b42318] px-1.5 text-[11px] font-semibold text-white">{option.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
