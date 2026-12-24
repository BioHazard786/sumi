import { useEffect, useRef, type RefObject } from "react";

const MAX_ZOOM = 4;
export const clampZoom = (to: number) => Math.min(MAX_ZOOM, Math.max(1, to));

/** Pinch and Ctrl+wheel on `ref`. `zoomTo` gets the new zoom and the point on screen to hold still. */
export function usePinch(
  ref: RefObject<HTMLElement | null>,
  zoom: number,
  zoomTo: (to: number, x: number, y: number) => void,
) {
  const latest = useRef({ zoomTo, zoom });
  useEffect(() => {
    latest.current = { zoomTo, zoom };
  });
  // These have to stop the browser's own zoom, which React's passive listeners can't.
  useEffect(() => {
    const el = ref.current!;
    let from: { gap: number; zoom: number } | null = null;
    let mid = { x: 0, y: 0 };
    const gap = ([a, b]: TouchList) => Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
    const start = (e: TouchEvent) => {
      from = e.touches.length === 2 ? { gap: gap(e.touches), zoom: latest.current.zoom } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from || e.touches.length !== 2 || !e.cancelable) return;
      e.preventDefault();
      const [a, b] = e.touches;
      mid = { x: (a!.clientX + b!.clientX) / 2, y: (a!.clientY + b!.clientY) / 2 };
      latest.current.zoomTo((from.zoom * gap(e.touches)) / from.gap, mid.x, mid.y);
    };
    // A hair of zoom left over from a pinch would only get in the way of swiping.
    const end = () => {
      if (from && latest.current.zoom > 1 && latest.current.zoom < 1.1)
        latest.current.zoomTo(1, mid.x, mid.y);
      from = null;
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      // A mouse notch is 100 or so, a trackpad pinch a few at a time.
      const by = Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100);
      latest.current.zoomTo(latest.current.zoom * by, e.clientX, e.clientY);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [ref]);
}

type Tap = (x: number, y: number) => void;

/** A click handler that tells one tap from two, so the first waits to see if another follows. */
export function useTaps(once: Tap, twice: Tap) {
  const latest = useRef({ once, twice });
  useEffect(() => {
    latest.current = { once, twice };
  });
  const first = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> }>(undefined);
  useEffect(() => () => clearTimeout(first.current?.timer), []);
  return (e: React.MouseEvent) => {
    const { clientX: x, clientY: y } = e;
    const was = first.current;
    clearTimeout(was?.timer);
    first.current = undefined;
    if (was) {
      if (Math.hypot(x - was.x, y - was.y) < 60) return latest.current.twice(x, y);
      latest.current.once(was.x, was.y); // far apart: two single taps
    }
    const timer = setTimeout(() => {
      first.current = undefined;
      latest.current.once(x, y);
    }, 250);
    first.current = { x, y, timer };
  };
}
