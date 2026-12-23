import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import { rowInView } from "@/lib/spread";
import { cn } from "@/lib/utils";
import { PageImg } from "./page-img";
import type { ReaderProps } from "./types";

const GAP = 16;

/** Continuous strip. Rows are sized from each page's own width/height, so nothing shifts while images load. */
export function Vertical({ g, prefs, page, onPage, ctl, onTap, end }: ReaderProps) {
  const parent = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({
    count: g.pages.length,
    getScrollElement: () => parent.current,
    estimateSize: (i) => (768 * g.pages[i].height) / g.pages[i].width + (prefs.gap ? GAP : 0),
    overscan: 3,
  });

  useEffect(() => {
    v.scrollToIndex(page - 1, { align: "start" });
    // Focused, the strip also answers the browser's own scrolling keys.
    parent.current?.focus({ preventScroll: true });
    // Mount only: later page changes come from scrolling, which must not scroll again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items = v.getVirtualItems();
  const offset = v.scrollOffset ?? 0;
  const cur = rowInView(items, offset, v.scrollRect?.height ?? 0, v.getTotalSize());
  useEffect(() => onPage(cur + 1), [cur, onPage]);

  useEffect(() => {
    ctl.current = {
      next: () =>
        cur < g.pages.length - 1
          ? v.scrollToIndex(cur + 1, { align: "start", behavior: "smooth" })
          : parent.current?.scrollTo({ top: parent.current.scrollHeight, behavior: "smooth" }),
      prev: () => v.scrollToIndex(Math.max(0, cur - 1), { align: "start", behavior: "smooth" }),
      first: () => v.scrollToIndex(0),
      last: () => v.scrollToIndex(g.pages.length - 1, { align: "end" }),
      scrollBy: (px, smooth = false) =>
        parent.current?.scrollBy({ top: px, behavior: smooth ? "smooth" : "instant" }),
      goTo: (n) => v.scrollToIndex(n - 1, { align: "start" }),
    };
  });

  return (
    <div
      ref={parent}
      tabIndex={-1}
      onClick={onTap}
      className="h-full overflow-y-auto overscroll-contain outline-none"
    >
      <div
        className={cn(
          "relative mx-auto w-full",
          prefs.fit === "width" && "max-w-3xl",
          prefs.fit === "height" && "max-w-xl",
        )}
        style={{ height: v.getTotalSize() }}
      >
        {items.map((it) => {
          const p = g.pages[it.index];
          return (
            <div
              key={it.key}
              data-index={it.index}
              ref={v.measureElement}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${it.start}px)`, paddingBottom: prefs.gap ? GAP : 0 }}
            >
              <PageImg
                page={p}
                style={{ aspectRatio: `${p.width} / ${p.height}` }}
                className="block w-full bg-white/5"
              />
            </div>
          );
        })}
      </div>
      {end}
    </div>
  );
}
