import { useEffect, useId, useRef, useState } from "react";
import { Building2, Check, ChevronDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { listOperationalAgencies } from "@/lib/api/super-admin-operations";
import type {
  OperationalAgencySummary,
  OperationalAgencyDiscoveryFeature,
} from "@/lib/operational-agency/types";

export interface OperationalAgencySelectorProps {
  feature: OperationalAgencyDiscoveryFeature;
  selectionMode: "single" | "multiple";
  selectedIds: string[];
  onSelectionChange: (selectedIds: string[]) => void;
  initialAgencies?: OperationalAgencySummary[];
  onAgenciesDiscovered?: (agencies: OperationalAgencySummary[]) => void;
  emptySelectionLabel?: string;
}

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;

function mergeKnownAgencies(
  current: Record<string, OperationalAgencySummary>,
  agencies: readonly OperationalAgencySummary[],
): Record<string, OperationalAgencySummary> {
  if (!agencies.length) return current;
  const next = { ...current };
  for (const agency of agencies) next[agency.id] = agency;
  return next;
}

function sortedAgencies(agencies: readonly OperationalAgencySummary[]): OperationalAgencySummary[] {
  return [...agencies].sort(
    (left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id),
  );
}

function isCancellation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; name?: string };
  return candidate.code === "ERR_CANCELED"
    || candidate.name === "CanceledError"
    || candidate.name === "AbortError";
}

export default function OperationalAgencySelector({
  feature,
  selectionMode,
  selectedIds,
  onSelectionChange,
  initialAgencies,
  onAgenciesDiscovered,
  emptySelectionLabel,
}: OperationalAgencySelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const initialSorted = sortedAgencies(initialAgencies ?? []);
  const initialKnown = Object.fromEntries(initialSorted.map((agency) => [agency.id, agency]));
  const initialKey = initialSorted.map((agency) => `${agency.id}:${agency.name}`).join("|");
  const [agencies, setAgencies] = useState<OperationalAgencySummary[]>(initialSorted);
  const [knownAgencies, setKnownAgencies] = useState<Record<string, OperationalAgencySummary>>(initialKnown);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialAgencies);
  const [error, setError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [activeOptionIndex, setActiveOptionIndex] = useState(0);
  const loadMoreController = useRef<AbortController | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId().replace(/:/g, "");
  const searchInputId = `operational-agency-${feature}-${generatedId}`;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!debouncedSearch && initialAgencies) {
      const seeded = sortedAgencies(initialAgencies);
      setAgencies(seeded);
      setKnownAgencies((current) => mergeKnownAgencies(current, seeded));
      setNextCursor(null);
      setError(null);
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    loadMoreController.current?.abort();
    setLoading(true);
    setError(null);

    void listOperationalAgencies(feature, {
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      limit: PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (!active || controller.signal.aborted) return;
      const nextAgencies = sortedAgencies(page.data);
      onAgenciesDiscovered?.(nextAgencies);
      setAgencies(nextAgencies);
      setKnownAgencies((current) => mergeKnownAgencies(current, nextAgencies));
      setNextCursor(page.nextCursor);
    }).catch((requestError: unknown) => {
      if (!active || controller.signal.aborted || isCancellation(requestError)) return;
      setAgencies([]);
      setNextCursor(null);
      setError("We couldn't load agencies. Try again.");
    }).finally(() => {
      if (active && !controller.signal.aborted) setLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedSearch, feature, initialKey, onAgenciesDiscovered, retryVersion]);

  const selectedKey = JSON.stringify(selectedIds);
  useEffect(() => {
    const seededIds = new Set((initialAgencies ?? []).map((agency) => agency.id));
    const ids = Array.from(new Set(selectedIds.filter((id) => id && !seededIds.has(id))));
    if (!ids.length) return undefined;
    const controller = new AbortController();
    let active = true;

    const hydrateSelectedAgencies = async () => {
      const hydratedAgencies: OperationalAgencySummary[] = [];
      for (let start = 0; start < ids.length; start += PAGE_SIZE) {
        if (!active || controller.signal.aborted) return;
        const pageIds = ids.slice(start, start + PAGE_SIZE);
        const page = await listOperationalAgencies(feature, {
          ids: pageIds,
          limit: pageIds.length,
          signal: controller.signal,
        });
        hydratedAgencies.push(...page.data);
      }
      if (!active || controller.signal.aborted) return;
      onAgenciesDiscovered?.(hydratedAgencies);
      setKnownAgencies((current) => mergeKnownAgencies(current, hydratedAgencies));
    };

    void hydrateSelectedAgencies().catch((requestError: unknown) => {
      if (!active || controller.signal.aborted || isCancellation(requestError)) return;
    });

    return () => {
      active = false;
      controller.abort();
    };
  // selectedKey intentionally makes equal controlled selections stable across parent renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feature, initialKey, onAgenciesDiscovered, selectedKey]);

  useEffect(() => () => loadMoreController.current?.abort(), []);

  useEffect(() => {
    optionRefs.current.length = agencies.length;
    setActiveOptionIndex((current) => Math.min(current, Math.max(agencies.length - 1, 0)));
  }, [agencies.length]);

  const selectedAgencies = selectedIds.map((id) => knownAgencies[id] || {
    id,
    name: id,
    status: "active",
    supportedClientTypes: [],
    timezone: "",
  });
  const selectedNames = selectedAgencies.map((agency) => agency.name);
  const emptyLabel = emptySelectionLabel || (selectionMode === "single" ? "Choose one agency" : "Choose agencies");
  const triggerLabel = selectionMode === "single"
    ? `Select an agency, ${selectedNames[0] ? `${selectedNames[0]} selected` : emptyLabel.toLowerCase()}`
    : `Select agencies, ${selectedNames.length
      ? selectedNames.length === 1
        ? `${selectedNames[0]} selected`
        : `${selectedNames.length} agencies selected`
      : "none selected"}`;

  const toggleAgency = (agencyId: string) => {
    if (selectionMode === "single") {
      onSelectionChange([agencyId]);
      setOpen(false);
      return;
    }
    onSelectionChange(selectedIds.includes(agencyId)
      ? selectedIds.filter((id) => id !== agencyId)
      : [...selectedIds, agencyId]);
  };

  const focusOption = (index: number) => {
    if (!agencies.length) return;
    const normalized = (index + agencies.length) % agencies.length;
    setActiveOptionIndex(normalized);
    optionRefs.current[normalized]?.focus();
  };

  const loadMore = async () => {
    if (!nextCursor || loading) return;
    loadMoreController.current?.abort();
    const controller = new AbortController();
    loadMoreController.current = controller;
    setLoading(true);
    setError(null);
    try {
      const page = await listOperationalAgencies(feature, {
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        cursor: nextCursor,
        limit: PAGE_SIZE,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      onAgenciesDiscovered?.(page.data);
      setKnownAgencies((known) => mergeKnownAgencies(known, page.data));
      setAgencies((current) => {
        const byId = new Map(current.map((agency) => [agency.id, agency]));
        for (const agency of page.data) byId.set(agency.id, agency);
        return sortedAgencies(Array.from(byId.values()));
      });
      setNextCursor(page.nextCursor);
    } catch (requestError) {
      if (!controller.signal.aborted && !isCancellation(requestError)) {
        setError("We couldn't load more agencies. Try again.");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={triggerLabel}
            className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b] px-3.5 text-left text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7] transition-colors hover:border-[#bfe3e2] dark:hover:border-[#0f7e7d]/40 hover:bg-white dark:hover:bg-[#1b232b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-offset-2"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-[#007679] dark:text-[#7fd3d3]" />
              <span className="truncate">
                {selectedNames.length === 0
                  ? emptyLabel
                  : selectedNames.length === 1 ? selectedNames[0] : `${selectedNames.length} agencies`}
              </span>
            </span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-[#4b535b] dark:text-[#9aa4a8]" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[min(420px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-[#e4e7ea] dark:border-white/10 bg-white dark:bg-[#1b232b] shadow-[0_18px_48px_rgba(21,54,55,0.18)]"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchInputRef.current?.focus();
          }}
        >
          <div className="border-b border-[#e4e7ea] dark:border-white/10 p-3">
            <label htmlFor={searchInputId} className="sr-only">Search agencies</label>
            <div className="relative">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b636b] dark:text-[#9aa4a8]" />
              <Input
                ref={searchInputRef}
                id={searchInputId}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && agencies.length) {
                    event.preventDefault();
                    focusOption(0);
                  }
                }}
                placeholder="Search by agency name"
                className="h-11 bg-[#f4f5f6] dark:bg-white/5 pl-9 text-[13px] focus-visible:ring-[#007679]/30"
              />
            </div>
            <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
              <span className="text-[11px] font-semibold text-[#4b535b] dark:text-[#9aa4a8]" aria-hidden="true">
                {selectedIds.length === 0
                  ? "No agencies selected"
                  : `${selectedIds.length} ${selectedIds.length === 1 ? "agency" : "agencies"} selected`}
              </span>
              <div className="flex items-center gap-1">
                {selectionMode === "multiple" && agencies.length > 0 && (
                  <button
                    type="button"
                    aria-label="Select all agencies"
                    onClick={() => onSelectionChange(Array.from(new Set([
                      ...selectedIds,
                      ...agencies.map((agency) => agency.id),
                    ])))}
                    className="min-h-11 rounded-lg px-2.5 text-[11px] font-semibold text-[#007679] dark:text-[#7fd3d3] hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679]"
                  >
                    Select all
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Clear agency selection"
                  disabled={selectedIds.length === 0}
                  onClick={() => onSelectionChange([])}
                  className="min-h-11 rounded-lg px-2.5 text-[11px] font-semibold text-[#4b535b] dark:text-[#9aa4a8] hover:bg-[#f4f6f7] dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>

          <div className="max-h-[min(320px,45vh)] touch-pan-y overflow-y-auto overscroll-contain p-2">
            <div
              role="listbox"
              aria-label="Agency options"
              aria-busy={loading}
              aria-multiselectable={selectionMode === "multiple" || undefined}
            >
              {agencies.map((agency, index) => {
                const selected = selectedIds.includes(agency.id);
                return (
                  <button
                    key={agency.id}
                    ref={(element) => { optionRefs.current[index] = element; }}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={activeOptionIndex === index ? 0 : -1}
                    onFocus={() => setActiveOptionIndex(index)}
                    onClick={() => toggleAgency(agency.id)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowDown") {
                        event.preventDefault();
                        focusOption(index + 1);
                      } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        focusOption(index - 1);
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        focusOption(0);
                      } else if (event.key === "End") {
                        event.preventDefault();
                        focusOption(agencies.length - 1);
                      }
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] focus-visible:ring-inset"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${selected
                        ? "border-[#007679] dark:border-[#7fd3d3] bg-[#003839] dark:bg-[#0f7e7d] text-white"
                        : "border-[#dcdfe2] dark:border-white/15 bg-white dark:bg-[#1b232b]"}`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                      {agency.name}
                    </span>
                  </button>
                );
              })}
            </div>
            {loading && (
              <div aria-label="Loading agencies" className="space-y-2 p-2">
                {[0, 1, 2].map((item) => <Skeleton key={item} className="h-10 w-full rounded-xl" />)}
              </div>
            )}
            {error && (
              <div role="alert" className="m-2 flex items-center justify-between gap-3 rounded-xl border border-[#f5c2c0] dark:border-[#ff6b5e]/30 bg-[#fdf2f1] dark:bg-[#ff6b5e]/10 p-3">
                <span className="text-[11px] font-medium text-[#b42318] dark:text-[#f8a1a1]">{error}</span>
                <button
                  type="button"
                  onClick={() => setRetryVersion((value) => value + 1)}
                  className="min-h-11 shrink-0 rounded-lg border border-[#e5484d] px-3 text-[11px] font-semibold text-[#b42318] dark:text-[#f8a1a1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5484d]"
                >
                  Retry
                </button>
              </div>
            )}
            {!loading && !error && agencies.length === 0 && (
              <p className="px-3 py-8 text-center text-[12px] text-[#4b535b] dark:text-[#9aa4a8]">No agencies found.</p>
            )}
            {nextCursor && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loading}
                className="mt-1 min-h-11 w-full rounded-xl text-[12px] font-semibold text-[#007679] dark:text-[#7fd3d3] hover:bg-[#e0f3f3] dark:hover:bg-[#0f7e7d]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007679] disabled:opacity-50"
              >
                Load more agencies
              </button>
            )}
          </div>
        </PopoverContent>
      </Popover>

      <span role="status" className="sr-only">
        {selectedIds.length === 0
          ? "No agencies selected"
          : `${selectedIds.length} ${selectedIds.length === 1 ? "agency" : "agencies"} selected`}
      </span>
    </div>
  );
}
