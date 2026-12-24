import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useIsOffline } from "@/components/app/action-buttons";
import { imgUrl, thumbUrl } from "@/lib/img";
import {
  ArrowLeftIcon,
  ArrowsLeftRightIcon,
  BookOpenIcon,
  BookmarkSimpleIcon,
  CornersOutIcon,
  EyeSlashIcon,
  LightbulbIcon,
  MoonIcon,
  SwapIcon,
  FileIcon,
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
import type { Gallery, ListItem } from "@/lib/nh-schema";
import { cn } from "@/lib/utils";

/** Changes how this gallery is read. */
export type SetLayout = <K extends keyof Layout>(key: K, value: Layout[K]) => void;

// iPhones have no fullscreen for pages.
const canFullscreen = () => typeof document !== "undefined" && document.fullscreenEnabled;
export const toggleFullscreen = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (canFullscreen()) document.documentElement.requestFullscreen();
};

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
    "absolute inset-x-0 z-10 bg-black/85 px-[max(0.75rem,env(safe-area-inset-left))] text-white transition-opacity max-md:[&_[data-slot=button]]:size-11",
    !visible && "pointer-events-none opacity-0",
  );

export function Toolbar({
  visible,
  lightsOff,
  onLights,
  id,
  title,
  item,
  prefs,
  page,
  pages,
  playing,
  running,
  onSeek,
  onPlay,
  onPanel,
  bookmarked,
  onBookmark,
  onLayout,
}: {
  visible: boolean;
  /** No controls but the button that ends it; the page count and progress line stay. */
  lightsOff: boolean;
  onLights: () => void;
  id: number;
  title: string;
  item: ListItem;
  prefs: Prefs;
  page: number;
  pages: Gallery["pages"];
  playing: boolean;
  /** Playing, and not held up by an open panel. */
  running: boolean;
  onSeek: (p: number) => void;
  onPlay: () => void;
  onPanel: (p: Panel) => void;
  bookmarked: boolean;
  onBookmark: (el: Element) => void;
  onLayout: SetLayout;
}) {
  const offline = useIsOffline(id);
  // While the slider is dragged: the page under the thumb. Letting go is what turns to it.
  const [drag, setDrag] = useState<number | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // React's onChange is the browser's `input`; the browser's `change` comes on release.
    const el = slider.current!;
    const drop = () => {
      onSeek(Number(el.value));
      setDrag(null);
    };
    el.addEventListener("change", drop);
    return () => el.removeEventListener("change", drop);
  });
  const total = pages.length;
  const along = (p: number) => (total > 1 ? ((p - 1) / (total - 1)) * 100 : 0);
  // RTL books read right to left, so the slider and the lines run that way too.
  const dir = prefs.mode !== "vertical" ? prefs.dir : "ltr";
  const playButton = (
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
  );
  const pagesButton = (
    <Tip label="All pages (O)">
      <Button variant="ghost" size="icon" aria-label="All pages" onClick={() => onPanel("pages")}>
        <SquaresFourIcon />
      </Button>
    </Tip>
  );
  const settingsButton = (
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
  );
  const saveButton = (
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
  );
  const lightsButton = (
    <Tip label="Lights off (L)">
      <Button variant="ghost" size="icon" aria-label="Lights off" onClick={onLights}>
        <MoonIcon />
      </Button>
    </Tip>
  );
  const panicButton = (
    <Tip label="Hide Sumi now (Shift+Esc)">
      <Button variant="ghost" size="icon" aria-label="Hide Sumi now" onClick={panic}>
        <EyeSlashIcon />
      </Button>
    </Tip>
  );
  return (
    <>
      <div
        className={cn(
          bar(visible),
          "top-0 flex flex-col gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 max-md:pb-1",
        )}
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
          <div className="flex md:hidden">
            <FavButtonPlain item={item} title={title} />
            {settingsButton}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-md:hidden">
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
          </ToggleGroup>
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
            {playButton}
            {pagesButton}
            {lightsButton}
            {settingsButton}
            {saveButton}
            <FavButtonPlain item={item} title={title} />
            {canFullscreen() && (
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
            )}
            {panicButton}
          </div>
        </div>
      </div>

      <div
        className={cn(
          bar(visible),
          "bottom-0 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:pt-0",
        )}
        onClick={(e) => e.stopPropagation()}
        onPointerUp={release}
      >
        {drag !== null && (
          <figure
            className="absolute bottom-full mb-2 w-24 border-2 border-white bg-black text-center font-meta text-xs"
            style={{
              left: `clamp(0.5rem, calc(${dir === "rtl" ? 100 - along(drag) : along(drag)}% - 3rem), calc(100% - 6.5rem))`,
            }}
          >
            <img
              src={offline ? imgUrl(pages[drag - 1]!.path) : thumbUrl(pages[drag - 1]!.thumbnail)}
              alt=""
              className="aspect-[5/7] w-full object-contain"
            />
            <figcaption className="py-1 tabular-nums">{drag}</figcaption>
          </figure>
        )}
        <input
          ref={slider}
          type="range"
          min={1}
          max={total}
          value={drag ?? page}
          aria-label="Page"
          dir={dir}
          onChange={(e) => setDrag(Number(e.target.value))}
          className="block w-full accent-[#ff69b4] max-md:h-11"
        />
        <div className="flex justify-around md:hidden">
          {playButton}
          {pagesButton}
          {lightsButton}
          {saveButton}
          {panicButton}
        </div>
      </div>

      {lightsOff && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Turn the lights on"
          onClick={onLights}
          className="absolute right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 size-11 rounded-full bg-black/50 text-white/60 hover:bg-black/80 hover:text-white"
        >
          <LightbulbIcon />
        </Button>
      )}

      {/* What stays while the bars are away: where you are, and whether pages turn themselves. */}
      {!visible && (
        <div
          dir={dir}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)]"
        >
          <p
            dir="ltr"
            className="mx-auto mb-1 w-fit rounded-sm bg-black/60 px-1.5 font-meta text-[0.625rem] text-white tabular-nums"
          >
            {page} / {total}
          </p>
          {playing && !lightsOff && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Pause autoplay"
              onClick={onPlay}
              className="pointer-events-auto absolute right-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] size-11 bg-black/60 text-white"
            >
              <PauseIcon weight="fill" />
            </Button>
          )}
          {running && !lightsOff && prefs.mode !== "vertical" && (
            <div
              key={`${page}-${prefs.autoSeconds}`}
              className="h-0.5 origin-left animate-[countdown_linear_both] bg-white rtl:origin-right"
              style={{ animationDuration: `${prefs.autoSeconds}s` }}
            />
          )}
          <div className="h-0.5 bg-white/25">
            <div className="h-full bg-[#ff69b4]" style={{ width: `${(page / total) * 100}%` }} />
          </div>
        </div>
      )}
    </>
  );
}
