import { Link } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  ArrowsLeftRightIcon,
  BookOpenIcon,
  BookmarkSimpleIcon,
  CornersOutIcon,
  EyeSlashIcon,
  SwapIcon,
  FileIcon,
  FrameCornersIcon,
  PauseIcon,
  PlayIcon,
  RowsIcon,
  SlidersHorizontalIcon,
  SquaresFourIcon,
} from "@phosphor-icons/react";
import { FavButtonPlain } from "./fav";
import { Tip } from "./tip";
import type { Panel } from "./panels";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { panic, type Layout, type Prefs } from "@/lib/settings";
import type { ListItem } from "@/lib/nh-schema";
import { cn } from "@/lib/utils";

/** Changes how this gallery is read. */
export type SetLayout = <K extends keyof Layout>(key: K, value: Layout[K]) => void;

export const toggleFullscreen = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();

// The chrome is dark, and the light theme's pressed toggle is black: pressed goes white here.
const onDark =
  "border-white/40 text-white hover:bg-white/15 hover:text-white aria-pressed:bg-white aria-pressed:text-black aria-pressed:hover:bg-white/85 aria-pressed:hover:text-black";

// A clicked control keeps focus, and a focused toggle, button or slider claims the arrow keys
// and Space for itself, so they stop turning pages. Hand them back to the reader.
const release = (e: React.PointerEvent<HTMLElement>) => {
  const el = document.activeElement;
  if (el instanceof HTMLElement && e.currentTarget.contains(el)) el.blur();
};

const bar = (visible: boolean) =>
  cn(
    "absolute inset-x-0 z-10 bg-black/85 text-white transition-opacity",
    !visible && "pointer-events-none opacity-0",
  );

export function Toolbar({
  visible,
  id,
  title,
  item,
  prefs,
  page,
  total,
  playing,
  onSeek,
  onPlay,
  onPanel,
  bookmarked,
  onBookmark,
  onLayout,
}: {
  visible: boolean;
  id: number;
  title: string;
  item: ListItem;
  prefs: Prefs;
  page: number;
  total: number;
  playing: boolean;
  onSeek: (p: number) => void;
  onPlay: () => void;
  onPanel: (p: Panel) => void;
  bookmarked: boolean;
  onBookmark: (el: Element) => void;
  onLayout: SetLayout;
}) {
  return (
    <>
      <div
        className={cn(bar(visible), "top-0 flex flex-col gap-2 px-3 py-2")}
        onClick={(e) => e.stopPropagation()}
        onPointerUp={release}
      >
        <div className="flex items-center gap-2">
          <Tip label="Back to gallery (Esc)">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Back to gallery"
              nativeButton={false}
              render={<Link to="/g/$id" params={{ id }} />}
            >
              <ArrowLeftIcon />
            </Button>
          </Tip>
          <h1 className="min-w-0 flex-1 truncate font-display text-xl tracking-wide">{title}</h1>
          <span className="font-meta text-xs tabular-nums">
            {page} / {total}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            variant="outline"
            spacing={0}
            aria-label="Reading mode"
            value={[prefs.mode]}
            onValueChange={([m]) => m && onLayout("mode", m as Prefs["mode"])}
          >
            <Tip label="Vertical scroll (M)">
              <ToggleGroupItem className={onDark} value="vertical" aria-label="Vertical scroll">
                <RowsIcon />
              </ToggleGroupItem>
            </Tip>
            <Tip label="Single page (M)">
              <ToggleGroupItem className={onDark} value="single" aria-label="Single page">
                <FileIcon />
              </ToggleGroupItem>
            </Tip>
            <Tip label="Double-page spread (M)">
              <ToggleGroupItem className={onDark} value="double" aria-label="Double-page spread">
                <BookOpenIcon />
              </ToggleGroupItem>
            </Tip>
            <Tip label="Guided panels (M)">
              <ToggleGroupItem className={onDark} value="guided" aria-label="Guided panels">
                <FrameCornersIcon />
              </ToggleGroupItem>
            </Tip>
          </ToggleGroup>
          {prefs.mode !== "guided" && (
            <ToggleGroup
              variant="outline"
              spacing={0}
              aria-label="Fit"
              value={[prefs.fit]}
              onValueChange={([f]) => f && onLayout("fit", f as Prefs["fit"])}
            >
              <Tip label="Fit to screen (Z)">
                <ToggleGroupItem className={onDark} value="height">
                  Fit
                </ToggleGroupItem>
              </Tip>
              <Tip label="Fit width (Z)">
                <ToggleGroupItem className={onDark} value="width">
                  Width
                </ToggleGroupItem>
              </Tip>
              <Tip label="Original size (Z)">
                <ToggleGroupItem className={onDark} value="original">
                  1:1
                </ToggleGroupItem>
              </Tip>
            </ToggleGroup>
          )}
          {prefs.mode !== "vertical" && (
            <Tip label="Reading direction (T)">
              <Button
                variant="ghost"
                size="sm"
                aria-pressed={prefs.dir === "rtl"}
                onClick={() => onLayout("dir", prefs.dir === "ltr" ? "rtl" : "ltr")}
              >
                <ArrowsLeftRightIcon /> {prefs.dir.toUpperCase()}
              </Button>
            </Tip>
          )}
          {prefs.mode === "double" && (
            <Tip label="Shift spreads by one page (X)">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onLayout("coverAlone", !prefs.coverAlone)}
              >
                <SwapIcon /> Shift
              </Button>
            </Tip>
          )}
          <div className="ml-auto flex items-center gap-1">
            <Tip label={playing ? "Pause autoplay (P)" : "Autoplay (P)"}>
              <Button
                variant="ghost"
                size="icon"
                aria-label={playing ? "Pause autoplay" : "Autoplay"}
                aria-pressed={playing}
                onClick={onPlay}
                className={cn(playing && "text-primary")}
              >
                {playing ? <PauseIcon weight="fill" /> : <PlayIcon />}
              </Button>
            </Tip>
            <Tip label="All pages (O)">
              <Button
                variant="ghost"
                size="icon"
                aria-label="All pages"
                onClick={() => onPanel("pages")}
              >
                <SquaresFourIcon />
              </Button>
            </Tip>
            <Tip label="Reader settings (S)">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Reader settings"
                onClick={() => onPanel("settings")}
              >
                <SlidersHorizontalIcon />
              </Button>
            </Tip>
            <Tip label={bookmarked ? "Unsave this page (Shift+B)" : "Save this page (Shift+B)"}>
              <Button
                data-bookmark
                variant="ghost"
                size="icon"
                aria-label={bookmarked ? `Unsave page ${page}` : `Save page ${page}`}
                aria-pressed={bookmarked}
                onClick={(e) => onBookmark(e.currentTarget)}
                className={cn(bookmarked && "text-primary")}
              >
                <BookmarkSimpleIcon weight={bookmarked ? "fill" : "regular"} />
              </Button>
            </Tip>
            <FavButtonPlain item={item} title={title} />
            <Tip label="Fullscreen (F)">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Fullscreen"
                onClick={toggleFullscreen}
              >
                <CornersOutIcon />
              </Button>
            </Tip>
            <Tip label="Hide Sumi now (Shift+Esc)">
              <Button variant="ghost" size="icon" aria-label="Hide Sumi now" onClick={panic}>
                <EyeSlashIcon />
              </Button>
            </Tip>
          </div>
        </div>
      </div>

      <div
        className={cn(bar(visible), "bottom-0 px-4 py-3")}
        onClick={(e) => e.stopPropagation()}
        onPointerUp={release}
      >
        <input
          type="range"
          min={1}
          max={total}
          value={page}
          aria-label="Page"
          // RTL books read right to left, so the scrubber runs that way too.
          dir={prefs.mode !== "vertical" ? prefs.dir : "ltr"}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="block w-full accent-[#ff69b4]"
        />
      </div>
    </>
  );
}
