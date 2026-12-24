import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { anchorAt, anchorY, rowInView, stripRows } from "@/lib/spread";
import { PageImg } from "./page-img";
import type { ReaderProps } from "./types";
import { useSize } from "./use-size";

const GAP = 16;
const MAX_ZOOM = 4;
/** How wide the strip gets before zoom, per fit. */
const WIDEST = { width: 768, height: 576, original: Infinity };

/**
 * Continuous strip. Rows are sized from each page's own width/height, so nothing shifts while
 * images load. Zoom makes the strip itself wider, so the browser still does all the scrolling.
 */
export function Vertical({ g, prefs, page, onPage, ctl, onTap, end, scans }: ReaderProps) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useSize(parent);
  const [zoom, setZoom] = useState(1);
  const [scrolled, setTop] = useState<number>();
  const width = Math.min(view.width, WIDEST[prefs.fit]) * zoom;
  const crops = useMemo(
    () => g.pages.map((p) => (prefs.trim ? (scans[p.number]?.crop ?? null) : undefined)),
    [g.pages, prefs.trim, scans],
  );
  const rows = useMemo(
    () =>
      stripRows(
        g.pages.map((p, i) => (p.height * (crops[i]?.h ?? 1)) / (p.width * (crops[i]?.w ?? 1))),
        width,
        prefs.gap ? GAP : 0,
      ),
    [g.pages, crops, width, prefs.gap],
  );
  const total = rows.at(-1)?.end ?? 0;
  // Until the first scroll into place, the page asked for is the one being read.
  const top = scrolled ?? rows[page - 1]!.start;
  const cur = scrolled === undefined ? page - 1 : rowInView(rows, top, view.height, total);

  // The spot to hold still when rows change size: a point on the strip, and where on screen it is.
  const hold = useRef({ at: { row: page - 1, part: 0 }, across: 0.5, x: 0, y: 0 });
  const measured = view.width > 0;
  useLayoutEffect(() => {
    const el = parent.current!;
    if (!measured) return;
    const h = hold.current;
    const y = anchorY(rows, h.at) - h.y;
    // Only when it really moved: writing scrollTop stops a phone's momentum.
    if (Math.abs(el.scrollTop - y) > 1) el.scrollTop = y;
    el.scrollLeft = h.across * width - h.x;
    setTop(el.scrollTop);
  }, [rows, width, measured]);
  /** Remembers the point of the strip under (x, y), in px from the top left of the screen. */
  const grab = (x: number, y: number) => {
    const el = parent.current!;
    const left = Math.max(0, (el.clientWidth - width) / 2);
    hold.current = {
      at: anchorAt(rows, el.scrollTop + y),
      across: (el.scrollLeft + x - left) / width,
      x: x - left,
      y,
    };
  };

  const zoomTo = (to: number, x = view.width / 2, y = view.height / 2) => {
    grab(x, y);
    const next = Math.min(MAX_ZOOM, Math.max(1, to));
    // The strip is centred until it fills the screen, so the held point's offset changes with it.
    const wide = (width / zoom) * next;
    hold.current.x = x - Math.max(0, (view.width - wide) / 2);
    setZoom(next);
  };

  // Pinch and Ctrl+wheel have to stop the browser's own zoom, which React's passive listeners can't.
  const gesture = useRef({ zoomTo, zoom });
  useEffect(() => {
    gesture.current = { zoomTo, zoom };
  });
  useEffect(() => {
    const el = parent.current!;
    let from: { gap: number; zoom: number } | null = null;
    const gap = ([a, b]: TouchList) => Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
    const start = (e: TouchEvent) => {
      from = e.touches.length === 2 ? { gap: gap(e.touches), zoom: gesture.current.zoom } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from || e.touches.length !== 2 || !e.cancelable) return;
      e.preventDefault();
      const [a, b] = e.touches;
      gesture.current.zoomTo(
        (from.zoom * gap(e.touches)) / from.gap,
        (a!.clientX + b!.clientX) / 2,
        (a!.clientY + b!.clientY) / 2,
      );
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      // A mouse notch is 100 or so, a trackpad pinch a few at a time.
      const by = Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100);
      gesture.current.zoomTo(gesture.current.zoom * by, e.clientX, e.clientY);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("wheel", wheel, { passive: false });
    // Focused, the strip also answers the browser's own scrolling keys.
    el.focus({ preventScroll: true });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  // One tap is the toolbar, two are zoom, so the first waits to see if another follows.
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(waiting.current), []);
  const tap = (e: React.MouseEvent) => {
    clearTimeout(waiting.current);
    if (waiting.current) {
      waiting.current = undefined;
      return zoomTo(zoom > 1 ? 1 : 2, e.clientX, e.clientY);
    }
    waiting.current = setTimeout(() => {
      waiting.current = undefined;
      onTap();
    }, 250);
  };

  useEffect(() => {
    if (measured) onPage(cur + 1);
  }, [cur, measured, onPage]);

  useEffect(() => {
    const to = (y: number, behavior: ScrollBehavior = "instant") =>
      parent.current?.scrollTo({ top: y, behavior });
    ctl.current = {
      next: () => to(rows[cur + 1]?.start ?? parent.current!.scrollHeight, "smooth"),
      prev: () => to(rows[Math.max(0, cur - 1)]!.start, "smooth"),
      first: () => to(0),
      last: () => to(total - view.height),
      scrollBy: (px, smooth = false) =>
        parent.current?.scrollBy({ top: px, behavior: smooth ? "smooth" : "instant" }),
      goTo: (n) => to(rows[n - 1]!.start),
      zoom: (by) => zoomTo(by ? zoom * by : 1),
    };
  });

  return (
    <div
      ref={parent}
      tabIndex={-1}
      onScroll={(e) => {
        grab(0, 0);
        setTop(e.currentTarget.scrollTop);
      }}
      className="h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain outline-none"
    >
      <div
        onClick={tap}
        className="relative mx-auto"
        style={{ height: total, width: measured ? width : undefined }}
      >
        {measured &&
          rows
            .filter((r) => r.end > top - 2 * view.height && r.start < top + 3 * view.height)
            .map((r) => {
              const p = g.pages[r.index]!;
              return (
                <div
                  key={p.number}
                  data-index={r.index}
                  className="absolute left-0 w-full"
                  style={{
                    top: r.start,
                    height: r.end - r.start,
                    paddingBottom: prefs.gap ? GAP : 0,
                  }}
                >
                  <PageImg
                    page={p}
                    crop={crops[r.index]}
                    className="block size-full max-w-none bg-white/5"
                  />
                </div>
              );
            })}
      </div>
      {/* Stays on screen when a zoomed strip is scrolled sideways. */}
      <div onClick={onTap} className="sticky left-0 h-full" style={{ width: view.width || "100%" }}>
        {end}
      </div>
    </div>
  );
}
