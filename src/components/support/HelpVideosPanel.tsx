import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ExternalLink, Play, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  HELP_VIDEOS,
  HELP_VIDEO_CATEGORIES,
  isYouTubeId,
  youTubeEmbedUrl,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
  type HelpVideo,
  type HelpVideoCategory,
} from "@/lib/helpVideos";
import { fieldClass, secondaryButton } from "./SupportTeamDrawer";

type Filter = "All" | HelpVideoCategory;

/** How many topics the grid shows at first, and how many more each "Load more" adds. */
export const HELP_VIDEOS_PAGE_SIZE = 10;

/** Room left above the player when scrolling to it, so the fixed top bar does not cover it. */
const PLAYER_SCROLL_OFFSET = 110;

/** Gap between each new card's fade-in after "Load more". */
const STAGGER_MS = 40;

const hasVideo = (video: HelpVideo) => isYouTubeId(video.youtubeId);

const meta = (video: HelpVideo) => [video.minutes ? `${video.minutes} min` : null, video.category].filter(Boolean).join(" · ");

/** What a screen reader says for a card, in place of its run-together text. */
const cardLabel = (video: HelpVideo, current: boolean) => [
  video.title,
  video.minutes ? `${video.minutes} ${video.minutes === 1 ? "minute" : "minutes"}` : null,
  video.category,
  hasVideo(video) ? null : "coming soon",
  current ? (hasVideo(video) ? "now playing" : "selected") : null,
].filter(Boolean).join(", ");

const matchesSearch = (video: HelpVideo, needle: string) =>
  !needle || [video.title, video.description, video.category].some((text) => text?.toLowerCase().includes(needle));

const prefersReducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Help videos: one video plays at a time in a player of a set size, with a search
 * box, category filters and a grid of the other topics under it. The open video
 * is in the page address (?video=payroll), so a topic can be linked to.
 */
export function HelpVideosPanel({ videos = HELP_VIDEOS, askHref }: {
  videos?: HelpVideo[];
  /** Where "Ask CareOnboard" goes when a search finds nothing. Left out, the link is hidden. */
  askHref?: string;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [shownCount, setShownCount] = useState(HELP_VIDEOS_PAGE_SIZE);
  const [loadedSlug, setLoadedSlug] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const playerRef = useRef<HTMLElement | null>(null);
  // After "Load more", focus moves to the first new topic so keyboard users carry on from there.
  const listRef = useRef<HTMLUListElement | null>(null);
  const [firstNewIndex, setFirstNewIndex] = useState<number | null>(null);

  useEffect(() => {
    if (firstNewIndex === null) return;
    listRef.current?.querySelectorAll<HTMLButtonElement>(":scope > li > button")[firstNewIndex]?.focus();
  }, [firstNewIndex]);

  const selected = useMemo(
    () => videos.find((video) => video.slug === searchParams.get("video")) ?? videos.find(hasVideo) ?? videos[0],
    [videos, searchParams],
  );

  const needle = search.trim().toLowerCase();
  const searched = useMemo(() => videos.filter((video) => matchesSearch(video, needle)), [videos, needle]);
  const visible = useMemo(() => searched.filter((video) => filter === "All" || video.category === filter), [searched, filter]);
  const countFor = (value: Filter) => value === "All" ? searched.length : searched.filter((video) => video.category === value).length;

  const shown = visible.slice(0, shownCount);
  const remaining = visible.length - shown.length;

  // A new search or category starts again from the first page.
  const resetPaging = () => {
    setShownCount(HELP_VIDEOS_PAGE_SIZE);
    setFirstNewIndex(null);
  };

  const loadMore = () => {
    setFirstNewIndex(shownCount);
    setShownCount((count) => count + HELP_VIDEOS_PAGE_SIZE);
  };

  const clearSearch = () => {
    setSearch("");
    setFilter("All");
    resetPaging();
    searchRef.current?.focus();
  };

  const choose = (video: HelpVideo) => {
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      next.set("video", video.slug);
      return next;
    }, { replace: true });
    // The player is above the grid: bring it back into view when it is scrolled away.
    const player = playerRef.current;
    if (player && typeof player.scrollIntoView === "function" && player.getBoundingClientRect().top < PLAYER_SCROLL_OFFSET) {
      player.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    }
  };

  if (!selected) return <p className="text-[14px] text-[#5d6b73] dark:text-[#9aa4a8]">Help videos will show up here.</p>;

  const playing = hasVideo(selected);
  const playerLoaded = loadedSlug === selected.slug;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <label className="sr-only" htmlFor="help-video-search">Search help videos</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6b73] dark:text-[#9aa4a8]" />
          <input
            ref={searchRef}
            id="help-video-search"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetPaging();
            }}
            placeholder={`Search ${videos.length} topics`}
            className={cn(fieldClass, "h-10 pl-9")}
          />
        </div>
        <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
          {(["All", ...HELP_VIDEO_CATEGORIES] as Filter[]).map((value) => {
            const active = filter === value;
            const count = countFor(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                aria-label={`${value}, ${count} ${count === 1 ? "video" : "videos"}`}
                onClick={() => {
                  setFilter(value);
                  resetPaging();
                }}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-[background-color,border-color,color,transform] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] motion-safe:active:scale-95 motion-reduce:transition-none",
                  active
                    ? "border-[#003839] bg-[#003839] text-white dark:border-[#00a3a7] dark:bg-[#00a3a7] dark:text-[#06292a]"
                    : "border-[#e3e8ea] text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5",
                )}
              >
                {value}
                <span aria-hidden="true" className={cn(
                  "min-w-[18px] rounded-full px-1.5 text-center text-[11px] tabular-nums transition-colors duration-200 motion-reduce:transition-none",
                  active ? "bg-white/20 dark:bg-[#06292a]/15" : "bg-[#f3f5f6] text-[#5d6b73] dark:bg-white/10 dark:text-[#9aa4a8]",
                )}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section
        ref={playerRef}
        aria-label="Video player"
        className="scroll-mt-[110px] rounded-[16px] border border-[#e4e7ea] bg-white p-4 dark:border-white/10 dark:bg-[#1b232b]"
      >
        <div className="mx-auto w-full max-w-[800px]">
          <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-[#10141a]">
            {playing ? (
              <>
                {/* Shown until YouTube's player has loaded, so the switch never flashes white. */}
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 grid place-items-center transition-opacity duration-300 motion-reduce:transition-none",
                    playerLoaded ? "pointer-events-none opacity-0" : "opacity-100",
                  )}
                >
                  <img src={youTubeThumbnailUrl(selected.youtubeId)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
                  <span className="relative grid h-14 w-14 place-items-center rounded-full bg-black/50 text-white motion-safe:animate-pulse">
                    <Play className="h-6 w-6" />
                  </span>
                </div>
                <iframe
                  key={selected.slug}
                  src={youTubeEmbedUrl(selected.youtubeId)}
                  title={selected.title}
                  onLoad={() => setLoadedSlug(selected.slug)}
                  className={cn(
                    "absolute inset-0 h-full w-full border-0 transition-opacity duration-300 motion-reduce:transition-none",
                    playerLoaded ? "opacity-100" : "opacity-0",
                  )}
                  allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </>
            ) : (
              <div key={selected.slug} className="absolute inset-0 grid place-items-center p-6 text-center text-[14px] text-[#cbd3d6] animate-help-fade-in">
                This video is coming soon.
              </div>
            )}
          </div>
          <div key={selected.slug} className="mt-3 flex flex-wrap items-center justify-between gap-3 animate-help-fade-in">
            <div className="min-w-0">
              <h2 className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{selected.title}</h2>
              <p className="text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]">{meta(selected)}</p>
              {selected.description && <p className="mt-1 text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">{selected.description}</p>}
            </div>
            {playing && (
              <a href={youTubeWatchUrl(selected.youtubeId)} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
                Open on YouTube
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
        <p className="sr-only" aria-live="polite">{playing ? `Now playing: ${selected.title}` : `${selected.title}: coming soon`}</p>
      </section>

      <section aria-label="All videos">
        <p className="mb-2 text-[12px] text-[#5d6b73] dark:text-[#9aa4a8]" aria-live="polite">
          {remaining > 0
            ? `Showing ${shown.length} of ${visible.length} videos`
            : `${visible.length} ${visible.length === 1 ? "video" : "videos"}`}
        </p>
        {visible.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-[12px] bg-[#f4f6f7] p-4 dark:bg-white/5">
            <p className="text-[13px] text-[#5d6b73] dark:text-[#9aa4a8]">No videos match that search.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={clearSearch} className={secondaryButton}>Clear search</button>
              {askHref && <Link to={askHref} className={secondaryButton}>Ask CareOnboard</Link>}
            </div>
          </div>
        ) : (
          <ul ref={listRef} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {shown.map((video, index) => {
              const current = video.slug === selected.slug;
              const ready = hasVideo(video);
              const isNew = firstNewIndex !== null && index >= firstNewIndex;
              return (
                <li
                  key={video.slug}
                  className={cn(isNew && "animate-help-rise-in")}
                  style={isNew ? { animationDelay: `${(index - firstNewIndex) * STAGGER_MS}ms` } : undefined}
                >
                  <button
                    type="button"
                    aria-current={current ? "true" : undefined}
                    aria-label={cardLabel(video, current)}
                    onClick={() => choose(video)}
                    className="group block w-full cursor-pointer rounded-[12px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679]"
                  >
                    <span className={cn(
                      "relative grid aspect-video w-full place-items-center overflow-hidden rounded-[10px] bg-[#2a3138] text-white ring-offset-2 ring-offset-white transition-shadow duration-200 motion-reduce:transition-none dark:ring-offset-[#14181c]",
                      current ? "ring-2 ring-[#007679]" : "group-hover:ring-2 group-hover:ring-[#007679]/40 group-focus-visible:ring-2 group-focus-visible:ring-[#007679]/40",
                    )}>
                      {ready
                        ? <img src={youTubeThumbnailUrl(video.youtubeId)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.05] motion-safe:group-focus-visible:scale-[1.05]" />
                        : <span className="text-[11px] text-white/70">Coming soon</span>}
                      {ready && (
                        <span aria-hidden="true" className="relative grid h-9 w-9 place-items-center rounded-full bg-black/45 transition-[transform,background-color] duration-200 ease-out group-hover:bg-[#007679] group-focus-visible:bg-[#007679] motion-safe:group-hover:scale-110 motion-safe:group-focus-visible:scale-110 motion-reduce:transition-none">
                          <Play className="h-4 w-4 drop-shadow" />
                        </span>
                      )}
                      {current && (
                        <span aria-hidden="true" className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-[#003839]/90 px-2 py-0.5 text-[10px] font-semibold text-white animate-help-fade-in">
                          <span className={cn("h-1.5 w-1.5 rounded-full bg-[#7fe0e2]", ready && "motion-safe:animate-pulse")} />
                          {ready ? "Now playing" : "Selected"}
                        </span>
                      )}
                    </span>
                    <span aria-hidden="true" className="mt-1.5 block text-[13px] font-medium text-[#10141a] dark:text-[#f4f6f7]">{video.title}</span>
                    <span aria-hidden="true" className="block text-[11px] text-[#5d6b73] dark:text-[#9aa4a8]">{meta(video)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {remaining > 0 && (
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={loadMore} className={cn(secondaryButton, "motion-safe:active:scale-95 transition-[background-color,transform]")}>
              Load more videos{" "}
              <span className="text-[#5d6b73] dark:text-[#9aa4a8]">({Math.min(remaining, HELP_VIDEOS_PAGE_SIZE)} more)</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
