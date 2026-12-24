import { useEffect, useRef, useState } from "react";
import { frame, panels, WHOLE } from "@/lib/scan";
import { tapSide } from "@/lib/spread";
import { cn } from "@/lib/utils";
import { PageImg } from "./page-img";
import type { ReaderProps } from "./types";
import { useSize } from "./use-size";

/** Panel by panel: the page glides so each one fills the screen, in reading order. */
export function Guided({ g, prefs, page, onPage, ctl, onTap, onEnd, end, scans }: ReaderProps) {
  const box = useRef<HTMLDivElement>(null);
  const view = useSize(box);
  // `i` is one past the last page on the end screen. A step of Infinity is the page's last panel.
  const [{ i, step }, setAt] = useState({ i: page - 1, step: 0 });
  const p = g.pages[i];
  const scan = p && scans[p.number];
  const whole = (prefs.trim && scan?.crop) || WHOLE;
  const cut = scan ? panels(scan.cuts, prefs.dir) : [];
  const steps = !cut.length ? [whole] : prefs.guidedWhole ? [whole, ...cut] : cut;
  const n = Math.min(step, steps.length - 1);
  const rect = steps[n]!;
  const onPanel = cut.includes(rect);

  useEffect(() => {
    if (i < g.pages.length) onPage(i + 1);
    else onEnd();
    // Only a new page is news; the callbacks change identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const next = () => {
    if (i >= g.pages.length) return;
    setAt(n < steps.length - 1 ? { i, step: n + 1 } : { i: i + 1, step: 0 });
  };
  const prev = () => {
    if (p && n > 0) setAt({ i, step: n - 1 });
    else if (i > 0) setAt({ i: i - 1, step: Infinity });
  };
  useEffect(() => {
    ctl.current = {
      next,
      prev,
      first: () => setAt({ i: 0, step: 0 }),
      last: () => setAt({ i: g.pages.length - 1, step: 0 }),
      goTo: (to) => setAt({ i: to - 1, step: 0 }),
      scrollBy: (px) => (px > 0 ? next() : prev()),
    };
  });

  const down = useRef({ x: 0, y: 0 });
  const swipe = (e: React.PointerEvent) => {
    const dx = e.clientX - down.current.x;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(e.clientY - down.current.y)) return;
    if (dx < 0 === (prefs.dir === "ltr")) next();
    else prev();
  };
  const tap = (e: React.MouseEvent) => {
    if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 8) return;
    const side = tapSide(e.clientX / window.innerWidth, prefs.dir, prefs.tapZones);
    if (side > 0) next();
    else if (side < 0) prev();
    else onTap();
  };

  const at = p && frame(rect, p, view);
  const pct = (v: number) => `${v * 100}%`;
  const glide = "duration-300 ease-out motion-reduce:transition-none";
  return (
    <div
      ref={box}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={swipe}
      onClick={tap}
      className="relative h-full touch-pan-y touch-pinch-zoom overflow-hidden select-none"
    >
      {!p && end}
      {p && at && view.width > 0 && (
        <div
          // Keyed: gliding is for panels, a new page is simply there.
          key={p.number}
          data-step={n}
          className={cn("absolute top-0 left-0 origin-top-left transition-transform", glide)}
          style={{
            width: p.width,
            height: p.height,
            transform: `translate(${at.x}px, ${at.y}px) scale(${at.scale})`,
          }}
        >
          <PageImg page={p} draggable={false} className="size-full max-w-none" />
          {/* A window over the panel; its huge shadow dims the rest. */}
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.7)] transition-all",
              glide,
              !onPanel && "opacity-0",
            )}
            style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
          />
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {p && (onPanel ? `Page ${p.number}, panel ${cut.indexOf(rect) + 1}` : `Page ${p.number}`)}
      </p>
    </div>
  );
}
