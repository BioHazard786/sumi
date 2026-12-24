import { useEffect, useRef, type RefObject } from "react";

const PULL = 110;

/**
 * What the carousel leaves out: swipes that start a little slanted, swipes past the edge of a
 * zoomed page, and pulling a page down to leave. `ref` has to be outside the carousel, so that
 * its own answer to a touch comes first.
 */
export function useSwipe(
  ref: RefObject<HTMLElement | null>,
  on: {
    scroller: () => HTMLElement | null | undefined;
    /** Which slide is selected; a swipe that changed it has been dealt with. */
    selected: () => number | undefined;
    /** 1 for a swipe to the left, -1 to the right. */
    swipe: (side: 1 | -1) => void;
    pull: () => void;
  },
) {
  const latest = useRef(on);
  useEffect(() => {
    latest.current = on;
  });
  useEffect(() => {
    const el = ref.current!;
    let t: {
      x: number;
      y: number;
      selected: number | undefined;
      /** The page can't scroll any further this way. */
      left: boolean;
      right: boolean;
      top: boolean;
      axis?: "pull" | "other";
    } | null = null;
    const settle = () => {
      if (t?.axis === "pull") {
        el.style.transition = "transform 200ms, opacity 200ms";
        el.style.transform = el.style.opacity = "";
      }
      t = null;
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1) return settle();
      const s = latest.current.scroller();
      const { clientX: x, clientY: y } = e.touches[0]!;
      t = {
        x,
        y,
        selected: latest.current.selected(),
        left: !s || s.scrollLeft <= 1,
        right: !s || s.scrollLeft + s.clientWidth >= s.scrollWidth - 1,
        top: !s || s.scrollTop <= 1,
      };
    };
    const move = (e: TouchEvent) => {
      if (!t) return;
      const dx = e.touches[0]!.clientX - t.x;
      const dy = e.touches[0]!.clientY - t.y;
      const down = dy > 0 && dy > 1.5 * Math.abs(dx) && t.top && t.left && t.right;
      const past = Math.abs(dx) > Math.abs(dy) && (dx < 0 ? t.right : t.left);
      // Kept from the browser, which would otherwise scroll, and on Android cancel the touch.
      if ((t.axis === "pull" || (!t.axis && (down || past))) && e.cancelable) e.preventDefault();
      if (!t.axis && Math.hypot(dx, dy) > 10) t.axis = down ? "pull" : "other";
      if (t.axis !== "pull") return;
      const by = Math.max(0, dy);
      el.style.transition = "none";
      el.style.transform = `translateY(${by * 0.6}px)`;
      el.style.opacity = String(Math.max(0.4, 1 - by / 400));
    };
    const end = (e: TouchEvent) => {
      if (!t) return;
      const was = t;
      const dx = e.changedTouches[0]!.clientX - t.x;
      const dy = e.changedTouches[0]!.clientY - t.y;
      settle();
      if (was.axis === "pull") {
        if (dy > PULL) latest.current.pull();
      } else if (
        Math.abs(dx) > 50 &&
        Math.abs(dx) > 1.2 * Math.abs(dy) &&
        (dx < 0 ? was.right : was.left) &&
        latest.current.selected() === was.selected
      )
        latest.current.swipe(dx < 0 ? 1 : -1);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", settle);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", settle);
    };
  }, [ref]);
}
