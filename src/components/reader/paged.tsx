import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Page } from "@/lib/nh-schema";
import { slideOf, spreads, spreadSize, tapSide } from "@/lib/spread";
import { cn } from "@/lib/utils";
import type { Scans } from "./ahead";
import { PageImg } from "./page-img";
import type { ReaderProps } from "./types";
import { useSize } from "./use-size";
import { useSwipe } from "./use-swipe";
import { clampZoom, usePinch, useTaps } from "./use-zoom";

/** `by` is a factor, 0 for the original size; without it, in or out of 2x at a point on screen. */
type Zoomer = { by(by: number): void; toggle(x: number, y: number): void };

/** One page or a spread per slide. Swipe, momentum and snap come from Embla; RTL is Embla's own direction. */
export function Paged({
  g,
  prefs,
  page,
  onPage,
  ctl,
  onTap,
  onEnd,
  onExit,
  end,
  scans,
}: ReaderProps) {
  const slides = useMemo(
    () => spreads(g.pages, prefs.mode === "double", prefs.coverAlone),
    [g.pages, prefs.mode, prefs.coverAlone],
  );
  // Stays put: Embla starts over when an option changes, which would cut every page turn short.
  const [start] = useState(() => slideOf(slides, page));
  const [sel, setSel] = useState(start);
  const [ref, embla] = useEmblaCarousel({
    direction: prefs.dir,
    startIndex: start,
    duration: 20,
    // A page wider than the screen pans instead of swiping; past its edge useSwipe turns it.
    watchDrag: (api) => {
      const el = api.slideNodes()[api.selectedScrollSnap()]?.querySelector("[data-scroller]");
      return !el || el.scrollWidth <= el.clientWidth + 1;
    },
  });
  const scroller = () =>
    embla?.slideNodes()[embla.selectedScrollSnap()]?.querySelector<HTMLElement>("[data-scroller]");

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => {
      const i = embla.selectedScrollSnap();
      setSel(i);
      if (i >= slides.length) return onEnd(); // the end screen is not a page
      // The last spread reports its last page, so finishing a double-page book counts as finished.
      onPage((i === slides.length - 1 ? slides[i].at(-1)! : slides[i][0]).number);
    };
    embla.on("select", onSelect);
    return () => {
      embla.off("select", onSelect);
    };
  }, [embla, slides, onPage, onEnd]);

  const zoomer = useRef<Zoomer>(null);
  useEffect(() => {
    if (!embla) return;
    // Gliding is for the next page; the ones between a far one aren't mounted.
    const to = (i: number) => embla.scrollTo(i, Math.abs(i - embla.selectedScrollSnap()) > 1);
    ctl.current = {
      next: () => (embla.canScrollNext() ? embla.scrollNext() : onEnd()),
      prev: () => embla.scrollPrev(),
      first: () => to(0),
      last: () => to(slides.length - 1),
      goTo: (n) => to(slideOf(slides, n)),
      scrollBy: (px, smooth = true) => {
        const el = scroller();
        const room = !el
          ? 0
          : px > 0
            ? el.scrollHeight - el.clientHeight - el.scrollTop
            : el.scrollTop;
        if (el && room > 1) el.scrollBy({ top: px, behavior: smooth ? "smooth" : "instant" });
        else if (px > 0) embla.scrollNext();
        else embla.scrollPrev();
      },
      zoom: (by) => zoomer.current?.by(by),
    };
  });

  const outer = useRef<HTMLDivElement>(null);
  useSwipe(outer, {
    scroller,
    selected: () => embla?.selectedScrollSnap(),
    swipe: (side) =>
      side > 0 === (prefs.dir === "ltr") ? embla?.scrollNext() : embla?.scrollPrev(),
    pull: onExit,
  });

  // Embla 8 has no click guard, so a click only counts as a tap if the pointer barely moved.
  const down = useRef({ x: 0, y: 0 });
  const taps = useTaps(
    (x) => {
      const el = scroller();
      const wide = el && el.scrollWidth > el.clientWidth + 1;
      const side = wide ? 0 : tapSide(x / window.innerWidth, prefs.dir, prefs.tapZones);
      if (side < 0) embla?.scrollPrev();
      else if (side > 0) embla?.scrollNext();
      else onTap();
    },
    (x, y) => zoomer.current?.toggle(x, y),
  );

  return (
    <div ref={outer} className="h-full">
      <div
        ref={ref}
        dir={prefs.dir}
        onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
        onClick={(e) => {
          if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) <= 8) taps(e);
        }}
        className="h-full overflow-hidden"
      >
        <div className="flex h-full">
          {slides.map((s, i) => (
            <div key={s[0].number} className="h-full min-w-0 flex-[0_0_100%]">
              {/* Only the neighbours are mounted, which is also the preload window. */}
              {Math.abs(i - sel) <= 2 && (
                <Slide
                  pages={s}
                  scans={prefs.trim ? scans : undefined}
                  fit={prefs.fit}
                  dir={prefs.dir}
                  active={i === sel}
                  zoomer={zoomer}
                />
              )}
            </div>
          ))}
          <div className="h-full min-w-0 flex-[0_0_100%]" dir="ltr">
            {slides.length - sel <= 2 && end}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Sized from the pages' own width and height; zoom makes it larger, and the browser scrolls it. */
function Slide({
  pages,
  scans,
  fit,
  dir,
  active,
  zoomer,
}: {
  pages: Page[];
  /** Given only when trimming. */
  scans?: Scans;
  fit: "width" | "height" | "original";
  dir: "ltr" | "rtl";
  active: boolean;
  /** Filled in by the slide on screen. */
  zoomer: RefObject<Zoomer | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const view = useSize(box);
  const [zoom, setZoom] = useState(1);
  const crops = pages.map((p) => scans && (scans[p.number] ?? null));
  const sizes = pages.map((p, i) => ({
    width: p.width * (crops[i]?.w ?? 1),
    height: p.height * (crops[i]?.h ?? 1),
  }));
  const base = spreadSize(sizes, view, fit);
  const [width, height] = [base.width * zoom, base.height * zoom];
  const wide = width > view.width + 1;
  const tall = height > view.height + 1;

  // The point of the page to hold still while it changes size, and where on screen it is.
  const hold = useRef<{ x: number; y: number; across: number; along: number }>(null);
  const zoomTo = (to: number, x = view.width / 2, y = view.height / 2) => {
    const el = box.current!;
    hold.current = {
      x,
      y,
      across: (el.scrollLeft + x - Math.max(0, (view.width - width) / 2)) / width,
      along: (el.scrollTop + y - Math.max(0, (view.height - height) / 2)) / height,
    };
    setZoom(clampZoom(to));
  };
  useLayoutEffect(() => {
    const h = hold.current;
    if (!h) return;
    const el = box.current!;
    el.scrollLeft = h.across * width + Math.max(0, (view.width - width) / 2) - h.x;
    el.scrollTop = h.along * height + Math.max(0, (view.height - height) / 2) - h.y;
    hold.current = null;
  }, [width, height, view]);
  usePinch(box, zoom, zoomTo);

  // A page wider than the screen opens where reading starts.
  const measured = view.width > 0;
  useLayoutEffect(() => {
    if (measured && dir === "rtl") box.current!.scrollLeft = box.current!.scrollWidth;
  }, [measured, dir]);

  useEffect(() => {
    if (!active) return setZoom(1);
    zoomer.current = {
      by: (by) => zoomTo(by ? zoom * by : 1),
      toggle: (x, y) => zoomTo(zoom > 1 ? 1 : 2, x, y),
    };
  });

  return (
    <div
      ref={box}
      data-scroller
      dir="ltr"
      className={cn(
        "h-full overscroll-none",
        wide || tall ? "overflow-auto" : "overflow-hidden",
        // Only what can scroll is left to the browser, so no swipe is lost to it.
        wide ? "touch-pan-x touch-pan-y" : tall ? "touch-pan-y" : "touch-none",
      )}
    >
      <div className="flex min-h-full w-max min-w-full items-center justify-center">
        {measured && (
          <div dir={dir} className="flex shrink-0" style={{ width, height }}>
            {pages.map((p, i) => (
              <PageImg
                key={p.number}
                page={p}
                crop={crops[i]}
                draggable={false}
                style={{ width: (sizes[i]!.width / sizes[i]!.height) * height }}
                className="h-full max-w-none shrink-0 select-none"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
