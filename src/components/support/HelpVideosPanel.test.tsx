import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/api/support", () => ({}));

import type { HelpVideo } from "@/lib/helpVideos";
import { HELP_VIDEOS, isYouTubeId, youTubeEmbedUrl } from "@/lib/helpVideos";
import { HELP_VIDEOS_PAGE_SIZE, HelpVideosPanel } from "./HelpVideosPanel";

const videos: HelpVideo[] = [
  { slug: "payroll", title: "Payroll", category: "Money", youtubeId: "dQw4w9WgXcQ", minutes: 2 },
  { slug: "timesheet", title: "Timesheet", category: "Money", youtubeId: "" },
  { slug: "incidents", title: "Incidents", category: "Care", youtubeId: "abcDEF12345" },
];

const renderPanel = (entry = "/agency/support?view=videos") =>
  render(<MemoryRouter initialEntries={[entry]}><HelpVideosPanel videos={videos} /></MemoryRouter>);

describe("HelpVideosPanel", () => {
  it("plays the first topic that has a video, in the privacy-friendly embed", () => {
    renderPanel();
    const frame = screen.getByTitle("Payroll");
    expect(frame).toHaveAttribute("src", youTubeEmbedUrl("dQw4w9WgXcQ"));
    expect(screen.getByRole("link", { name: /open on youtube/i })).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("opens the topic named in the address", () => {
    renderPanel("/agency/support?view=videos&video=incidents");
    expect(screen.getByTitle("Incidents")).toBeInTheDocument();
  });

  it("switches video when a topic is picked", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Incidents/ }));
    expect(screen.getByTitle("Incidents")).toBeInTheDocument();
  });

  it("shows coming soon, with no player or YouTube link, for a topic without an id", () => {
    renderPanel("/agency/support?view=videos&video=timesheet");
    expect(screen.getByText("This video is coming soon.")).toBeInTheDocument();
    expect(screen.queryByTitle("Timesheet")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /open on youtube/i })).not.toBeInTheDocument();
  });

  it("filters by search and by category", () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "inc" } });
    const list = screen.getByRole("region", { name: "All videos" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "zzz" } });
    expect(screen.getByText("No videos match that search.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Care, 1 video" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  });

  it("counts each category for the current search, and searches categories and descriptions", () => {
    render(<MemoryRouter initialEntries={["/agency/support?view=videos"]}>
      <HelpVideosPanel videos={[...videos, { slug: "w2", title: "Year-end forms", category: "Money", youtubeId: "", description: "Send W-2s to staff" }]} />
    </MemoryRouter>);
    expect(screen.getByRole("button", { name: "All, 4 videos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Money, 3 videos" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "w-2" } });
    expect(screen.getByRole("button", { name: "Money, 1 video" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Care, 0 videos" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search help videos"), { target: { value: "care" } });
    expect(screen.getByRole("button", { name: "All, 1 video" })).toBeInTheDocument();
  });

  it("offers to clear the search, or ask CareOnboard, when nothing matches", () => {
    render(<MemoryRouter initialEntries={["/agency/support?view=videos"]}><HelpVideosPanel videos={videos} askHref="/agency/support?view=careonboard" /></MemoryRouter>);
    const box = screen.getByLabelText("Search help videos");
    fireEvent.click(screen.getByRole("button", { name: "Care, 1 video" }));
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByRole("link", { name: "Ask CareOnboard" })).toHaveAttribute("href", "/agency/support?view=careonboard");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.getByRole("button", { name: "All, 3 videos" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("region", { name: "All videos" })).getAllByRole("listitem")).toHaveLength(3);
  });

  it("names each card clearly and marks the one playing", () => {
    renderPanel();
    expect(screen.getByRole("button", { name: "Payroll, 2 minutes, Money, now playing" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Timesheet, Money, coming soon" })).toBeInTheDocument();
    expect(screen.getByText("Now playing")).toBeInTheDocument();
  });

  it("scrolls back to the player when a topic is picked below it", () => {
    renderPanel();
    const player = screen.getByRole("region", { name: "Video player" });
    const scrollIntoView = vi.fn();
    Object.assign(player, { scrollIntoView, getBoundingClientRect: () => ({ top: -400 }) });
    fireEvent.click(screen.getByRole("button", { name: /^Incidents/ }));
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "start" }));

    scrollIntoView.mockClear();
    Object.assign(player, { getBoundingClientRect: () => ({ top: 200 }) });
    fireEvent.click(screen.getByRole("button", { name: /^Payroll/ }));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("shows the first page of topics and loads more on request", () => {
    const many: HelpVideo[] = Array.from({ length: HELP_VIDEOS_PAGE_SIZE * 2 + 3 }, (_, i) => ({
      slug: `topic-${i}`, title: `Topic ${i}`, category: i % 2 ? "Care" : "Money", youtubeId: "",
    }));
    render(<MemoryRouter initialEntries={["/agency/support?view=videos"]}><HelpVideosPanel videos={many} /></MemoryRouter>);
    const list = screen.getByRole("region", { name: "All videos" });
    const items = () => within(list).getAllByRole("listitem");

    expect(items()).toHaveLength(HELP_VIDEOS_PAGE_SIZE);
    expect(screen.getByText(`Showing ${HELP_VIDEOS_PAGE_SIZE} of ${many.length} videos`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Load more videos \(10 more\)/ }));
    expect(items()).toHaveLength(HELP_VIDEOS_PAGE_SIZE * 2);
    // Keyboard focus lands on the first newly shown topic.
    expect(screen.getByRole("button", { name: new RegExp(`Topic ${HELP_VIDEOS_PAGE_SIZE}(?!\\d)`) })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: /Load more videos \(3 more\)/ }));
    expect(items()).toHaveLength(many.length);
    expect(screen.queryByRole("button", { name: /Load more videos/ })).not.toBeInTheDocument();

    // A new category starts again from the first page.
    fireEvent.click(screen.getByRole("button", { name: "Care, 11 videos" }));
    expect(items()).toHaveLength(HELP_VIDEOS_PAGE_SIZE);
    expect(screen.getByRole("button", { name: /Load more videos \(1 more\)/ })).toBeInTheDocument();
  });

  it("gives every topic its own address and a usable video id, or none", () => {
    const ids = HELP_VIDEOS.map((video) => video.youtubeId).filter(Boolean);
    expect(ids.every(isYouTubeId)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(HELP_VIDEOS.map((video) => video.slug)).size).toBe(HELP_VIDEOS.length);
  });

  it("accepts only well-formed YouTube ids", () => {
    expect(isYouTubeId("dQw4w9WgXcQ")).toBe(true);
    expect(isYouTubeId("")).toBe(false);
    expect(isYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe(false);
    expect(isYouTubeId("abc\"onload=")).toBe(false);
  });
});
