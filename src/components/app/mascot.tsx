import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const DROP =
  "M52 5C54 23 88 37 88 66C88 87 72 96 50 96C28 96 12 87 12 66C12 39 46 30 43 13C42 7 51 0 52 5Z";
const PUDDLE =
  "M52 38C56 48 98 50 98 78C98 92 80 98 50 98C20 98 2 92 2 78C2 54 44 54 42 44C41 37 50 32 52 38Z";
/** Ink with a paper rim, so it stays readable on top of black linework. */
const ink = {
  className: "fill-foreground stroke-background",
  strokeWidth: 5,
  strokeLinejoin: "round",
  paintOrder: "stroke",
} as const;
const line = { fill: "none", strokeWidth: 4, strokeLinecap: "round" } as const;

function Face({ mood = "awake" }: { mood?: "awake" | "asleep" | "ouch" }) {
  return (
    <>
      <path d="M24 57C26 50 30 45 35 41" className="stroke-background" {...line} strokeWidth={3} />
      {mood === "awake" ? (
        // --look: -1 to 1, set by the scroll mascot to glance where it hops.
        <g
          data-eyes
          className="[transform-box:fill-box] origin-center motion-safe:animate-[blink_5s_infinite]"
        >
          <ellipse cx="37" cy="63" rx="7" ry="9" className="fill-background" />
          <ellipse cx="63" cy="63" rx="7" ry="9" className="fill-background" />
          <g style={{ translate: "calc(var(--look, 0) * 3px) 0" }}>
            <circle cx="38" cy="64" r="4" />
            <circle cx="62" cy="64" r="4" />
          </g>
        </g>
      ) : (
        <path
          d={
            mood === "asleep"
              ? "M30 64Q37 70 44 64M56 64Q63 70 70 64"
              : "M31 57L42 63L31 69M69 57L58 63L69 69"
          }
          className="stroke-background"
          {...line}
          strokeLinejoin="round"
        />
      )}
      <ellipse cx="25" cy="76" rx="6" ry="4" className="fill-primary" />
      <ellipse cx="75" cy="76" rx="6" ry="4" className="fill-primary" />
      {mood === "ouch" ? (
        <ellipse cx="50" cy="80" rx="5" ry="6" className="fill-primary" />
      ) : (
        <path d="M45 76Q50 81 55 76" className="stroke-background" {...line} strokeWidth={3} />
      )}
    </>
  );
}

const POSES = {
  sit: {
    box: "0 -2 100 104",
    art: (
      <>
        <ellipse cx="34" cy="95" rx="11" ry="6" {...ink} />
        <ellipse cx="66" cy="95" rx="11" ry="6" {...ink} />
        <path d={DROP} {...ink} />
        <Face />
      </>
    ),
  },
  /** Looking over an edge: line its bottom up with the edge. */
  peek: {
    box: "0 -2 100 86",
    art: (
      <>
        <path d={DROP} {...ink} />
        <Face />
        <ellipse cx="18" cy="82" rx="11" ry="9" {...ink} />
        <ellipse cx="82" cy="82" rx="11" ry="9" {...ink} />
      </>
    ),
  },
  /** Holding a brush stroke that drips off an edge: line its top up with the edge. */
  hang: {
    box: "0 -92 100 196",
    art: (
      <>
        <path
          d="M50 -92C44 -70 57 -55 50 -36S47 -8 51 10"
          className="stroke-foreground"
          {...line}
          strokeWidth={6}
        />
        <path d={DROP} {...ink} />
        <Face />
        <path
          d="M17 60C6 36 24 6 48 -8M83 60C94 34 78 0 53 -16"
          className="stroke-background"
          {...line}
          strokeWidth={17}
        />
        <path
          d="M17 60C6 36 24 6 48 -8M83 60C94 34 78 0 53 -16"
          className="stroke-foreground"
          {...line}
          strokeWidth={12}
        />
        <ellipse cx="36" cy="96" rx="9" ry="6" {...ink} />
        <ellipse cx="64" cy="96" rx="9" ry="6" {...ink} />
      </>
    ),
  },
  sleep: {
    box: "0 28 124 72",
    art: (
      <>
        <path d={PUDDLE} {...ink} />
        <g transform="translate(0 6)">
          <Face mood="asleep" />
        </g>
        <path
          d="M98 50H108L98 62H108M112 32H120L112 42H120"
          className="stroke-foreground"
          {...line}
          strokeWidth={3}
          strokeLinejoin="round"
        />
      </>
    ),
  },
  /** Squat enough to show its face from a narrow margin. */
  thumb: {
    box: "0 32 100 68",
    art: (
      <>
        <path d={PUDDLE} {...ink} />
        <g transform="translate(0 8)">
          <Face />
        </g>
        <ellipse cx="12" cy="97" rx="10" ry="8" {...ink} />
        <ellipse cx="88" cy="97" rx="10" ry="8" {...ink} />
      </>
    ),
  },
  /** Head first into something. */
  crash: {
    box: "-12 -14 124 128",
    art: (
      <>
        <path
          d="M30 104L20 114M50 104V114M70 104L80 114M10 92L-4 98M90 92L104 98"
          className="stroke-foreground"
          {...line}
        />
        <g transform="rotate(168 50 50)">
          <path d={DROP} {...ink} />
          <Face mood="ouch" />
        </g>
      </>
    ),
  },
};

/** Pota, the ink drop: Sumi's mascot. Decoration only. */
export function Mascot({ pose, className }: { pose: keyof typeof POSES; className?: string }) {
  const { box, art } = POSES[pose];
  return (
    <svg
      aria-hidden
      viewBox={box}
      className={cn("pointer-events-none overflow-visible", className)}
    >
      {art}
    </svg>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How far a hop reaches, px. */
const HOP = 50;
const PEEK_IN = "cubic-bezier(.165,.84,.82,.78)";

/**
 * Pota peeks in from the right edge at your place on the page, like a scrollbar thumb: drag to
 * scroll, tap for the top. It doesn't track the scroll but hops after it, a wind-up and a jump at
 * a time (timings from capy.ai's yuzu). Hidden in the reader and on pages with little to scroll.
 */
export function ScrollMascot() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ref = useRef<HTMLButtonElement>(null);
  const peek = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ y: number; moved: boolean }>(null);
  /** Slip out of sight, then come back wherever the page is by then. */
  const duck = useRef<(ms: number, hold: number) => void>(() => {});
  const blink = () =>
    body.current
      ?.querySelector("[data-eyes]")
      ?.animate({ scale: ["1 1", "1 0.1", "1 1"] }, { duration: 160 });

  useEffect(() => {
    const [el, side, blob] = [ref.current!, peek.current!, body.current!];
    const root = document.documentElement;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let live = true;
    let at = 0;
    let target = 0;
    let hopping = false;
    let away = false;

    const place = (y: number) => {
      at = y;
      el.style.translate = `0 ${y}px`;
    };
    const measure = () => {
      const room = root.scrollHeight - innerHeight;
      // Hidden, not left out: the prebuilt shell always has it, and hydration needs a match.
      el.hidden = path.endsWith("/read") || room < innerHeight / 2;
      const track = el.parentElement!.clientHeight - el.offsetHeight;
      target = Math.min(1, Math.max(0, scrollY / Math.max(1, room))) * track;
    };
    const chase = async () => {
      if (hopping || away) return;
      hopping = true;
      while (live && !away && !drag.current?.moved && !el.hidden && Math.abs(target - at) >= 2) {
        const from = at;
        const by = Math.max(-HOP, Math.min(HOP, target - at));
        body.current?.style.setProperty("--look", String(-Math.sign(by)));
        blob.animate(
          [
            { scale: "1 1", easing: "ease-in-out" },
            { scale: "0.87 1.19", offset: 7 / 18, easing: "ease-in-out" },
            { scale: "1.08 1", offset: 14 / 18, easing: "ease-in-out" },
            { scale: "1 1" },
          ],
          750,
        );
        place(from + by);
        await el
          .animate(
            [
              { translate: `0 ${from}px`, easing: "cubic-bezier(.45,0,.55,1)" },
              {
                translate: `0 ${from + 0.95 * by}px`,
                offset: 25 / 33,
                easing: "cubic-bezier(.5,1,.89,1)",
              },
              { translate: `0 ${from + by}px` },
            ],
            { delay: 360, duration: 330, fill: "backwards" },
          )
          .finished.catch(() => {}); // cancelled by a drag
      }
      hopping = false;
    };
    const follow = () => {
      measure();
      if (still.matches || drag.current?.moved) place(target);
      else chase();
    };
    duck.current = async (ms, hold) => {
      if (away) return;
      if (still.matches) return follow();
      away = true;
      const out = side.animate(
        { translate: ["0 0", "120% 0"] },
        { duration: ms, easing: "ease-out", fill: "forwards" },
      );
      await sleep(ms + hold);
      if (!live) return;
      el.getAnimations().forEach((a) => a.cancel());
      measure();
      place(target);
      out.cancel();
      await side
        .animate({ translate: ["120% 0", "0 0"] }, { duration: 1400, easing: PEEK_IN })
        .finished.catch(() => {});
      side.animate({ scale: ["1 1", "1.15 1", "0.95 1", "1 1"] }, 370);
      away = false;
      if (live) follow();
    };

    // Every page gets its own entrance.
    measure();
    duck.current(0, 300);
    let next = 0;
    const blinks = () => {
      if (!still.matches) blink();
      next = window.setTimeout(blinks, 3000 + Math.random() * 4000);
    };
    next = window.setTimeout(blinks, 3000);
    addEventListener("scroll", follow, { passive: true });
    addEventListener("resize", follow);
    // Lists grow as they load.
    const ro = new ResizeObserver(follow);
    ro.observe(document.body);
    return () => {
      live = false;
      removeEventListener("scroll", follow);
      removeEventListener("resize", follow);
      ro.disconnect();
      clearTimeout(next);
      for (const x of [el, side, blob]) x.getAnimations().forEach((a) => a.cancel());
    };
  }, [path]);

  return (
    <div className="pointer-events-none fixed top-22 right-0 bottom-4 z-[15] w-8">
      <button
        ref={ref}
        type="button"
        hidden
        aria-label="Back to top"
        title="Drag to scroll, tap for the top"
        className="group/pota pointer-events-auto absolute top-0 right-0 h-11 w-8 touch-none select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        onPointerEnter={blink}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || (!d.moved && Math.abs(e.clientY - d.y) < 5)) return;
          const el = e.currentTarget;
          // In hand it follows at once, no hopping.
          if (!d.moved) el.getAnimations().forEach((a) => a.cancel());
          d.moved = true;
          const track = el.parentElement!.getBoundingClientRect();
          const at =
            (e.clientY - track.top - el.offsetHeight / 2) / (track.height - el.offsetHeight);
          scrollTo({
            top: at * (document.documentElement.scrollHeight - innerHeight),
            behavior: "instant",
          });
        }}
        onPointerCancel={() => (drag.current = null)}
        onClick={() => {
          const dragged = drag.current?.moved;
          drag.current = null;
          if (dragged) return;
          const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
          scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
          duck.current(300, 800);
        }}
      >
        <span
          ref={peek}
          className="absolute inset-0 origin-right transition-[translate,scale] delay-300 duration-400 ease-out group-hover/pota:translate-x-[12%] group-hover/pota:delay-0 group-hover/pota:duration-300 group-active/pota:scale-x-[0.87] group-active/pota:scale-y-[1.08] group-active/pota:delay-0 group-active/pota:duration-150"
        >
          <span
            ref={body}
            className="grid size-full origin-right place-items-center [&_[data-eyes]]:animate-none"
          >
            <Mascot pose="thumb" className="w-11 shrink-0 -rotate-90" />
          </span>
        </span>
      </button>
    </div>
  );
}
