import { useEffect } from "react";

const LIMIT = 10 * 60_000;

/** Keeps the screen on while reading. After ten minutes on one page it may sleep, unless `playing`. */
export function useWakeLock(page: number, playing: boolean) {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const ask = async () => {
      if (over || document.hidden) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) got.release();
        else lock = got;
      } catch {} // unsupported, not HTTPS, or low battery: the screen just sleeps as usual
    };
    const stop = () => {
      over = true;
      lock?.release();
    };
    ask();
    // The browser drops the lock whenever the tab is hidden.
    document.addEventListener("visibilitychange", ask);
    const t = playing ? undefined : setTimeout(stop, LIMIT);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      clearTimeout(t);
      stop();
    };
  }, [page, playing]);
}
