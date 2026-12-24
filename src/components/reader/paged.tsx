import useEmblaCarousel from "embla-carousel-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import type { Page } from "@/lib/nh-schema";
import { slideOf, spreads, tapSide } from "@/lib/spread";
import { cn } from "@/lib/utils";
import type { Scans } from "./ahead";
import { PageImg } from "./page-img";
import type { ReaderProps } from "./types";

/** One page or a spread per slide. Swipe, momentum and snap come from Embla; RTL is Embla's own direction. */
export function Paged({ g, prefs, page, onPage, ctl, onTap, end, scans }: ReaderProps) {
  const slides = useMemo(
    () => spreads(g.pages, prefs.mode === "double", prefs.coverAlone),
    [g.pages, prefs.mode, prefs.coverAlone],
  );
  const zoomed = useRef(false);
  const [sel, setSel] = useState(() => slideOf(slides, page));
  const [ref, embla] = useEmblaCarousel({
    direction: prefs.dir,
    startIndex: sel,
    duration: 20,
    // A zoomed page pans instead of swiping.
    watchDrag: () => !zoomed.current,
  });

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => {
      const i = embla.selectedScrollSnap();
      setSel(i);
      zoomed.current = false;
      if (i >= slides.length) return; // the end screen is not a page
      // The last spread reports its last page, so finishing a double-page book counts as finished.
      onPage((i === slides.length - 1 ? slides[i].at(-1)! : slides[i][0]).number);
    };
    embla.on("select", onSelect);
    return () => {
      embla.off("select", onSelect);
    };
  }, [embla, slides, onPage]);

  useEffect(() => {
    if (!embla) return;
    const last = slides.length - 1;
    ctl.current = {
      next: () => embla.scrollNext(),
      prev: () => embla.scrollPrev(),
      first: () => embla.scrollTo(0),
      last: () => embla.scrollTo(last),
      goTo: (n) => embla.scrollTo(slideOf(slides, n)),
      scrollBy: (px, smooth = true) => {
        const el = embla
          .slideNodes()
          [embla.selectedScrollSnap()]?.querySelector<HTMLElement>("[data-scroller]");
        const room = !el
          ? 0
          : px > 0
            ? el.scrollHeight - el.clientHeight - el.scrollTop
            : el.scrollTop;
        if (el && room > 1) el.scrollBy({ top: px, behavior: smooth ? "smooth" : "instant" });
        else if (px > 0) embla.scrollNext();
        else embla.scrollPrev();
      },
    };
  });

  // Embla 8 has no click guard, so a click only counts as a tap if the pointer barely moved.
  const down = useRef({ x: 0, y: 0 });
  const tap = (e: React.MouseEvent) => {
    const moved = Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y);
    if (!embla || moved > 8 || zoomed.current) return;
    const side = tapSide(e.clientX / window.innerWidth, prefs.dir, prefs.tapZones);
    if (side < 0) embla.scrollPrev();
    else if (side > 0) embla.scrollNext();
    else onTap();
  };

  return (
    <div
      ref={ref}
      dir={prefs.dir}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onClick={tap}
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
                zoomed={zoomed}
              />
            )}
          </div>
        ))}
        <div className="h-full min-w-0 flex-[0_0_100%]" dir="ltr">
          {slides.length - sel <= 2 && end}
        </div>
      </div>
    </div>
  );
}

function Slide({
  pages,
  scans,
  fit,
  dir,
  zoomed,
}: {
  pages: Page[];
  /** Given only when trimming. */
  scans?: Scans;
  fit: "width" | "height" | "original";
  dir: "ltr" | "rtl";
  zoomed: { current: boolean };
}) {
  const imgs = pages.map((p) => (
    <PageImg
      key={p.number}
      page={p}
      crop={scans && (scans[p.number]?.crop ?? null)}
      draggable={false}
      style={fit === "height" ? { maxWidth: `${100 / pages.length}%` } : undefined}
      className={cn(
        "select-none",
        fit === "height" && "max-h-full object-contain",
        fit === "width" && "h-auto min-w-0 flex-1",
        fit === "original" && "max-w-none",
      )}
    />
  ));

  if (fit !== "height") {
    return (
      <div
        data-scroller
        className={cn("h-full", fit === "width" ? "overflow-y-auto" : "overflow-auto")}
      >
        <div
          dir={dir}
          className={cn("flex min-h-full", fit === "width" ? "items-start" : "w-max items-center")}
        >
          {imgs}
        </div>
      </div>
    );
  }
  return (
    <TransformWrapper
      minScale={1}
      maxScale={4}
      doubleClick={{ disabled: true }}
      wheel={{ activationKeys: ["Control", "Meta"] }}
      onTransformed={(r) => {
        zoomed.current = r.state.scale > 1.02;
      }}
    >
      <TransformComponent wrapperClass="!h-full !w-full" contentClass="!h-full !w-full">
        <div dir={dir} className="flex h-full w-full items-center justify-center">
          {imgs}
        </div>
      </TransformComponent>
    </TransformWrapper>
  );
}
