import { useEffect, useRef, useState } from "react";
import { preload } from "@/lib/img";
import type { Gallery } from "@/lib/nh-schema";
import type { Scan } from "@/lib/scan";
import { scanAside } from "@/lib/scan-aside";

/** Scans by page number: missing while on its way, null when the page couldn't be read. */
export type Scans = Readonly<Record<number, Scan | null>>;

/** Loads the pages ahead of the reader, and with `scanning` finds the margins and panels around it. */
export function useAhead(g: Gallery, page: number, scanning: boolean): Scans {
  const [scans, setScans] = useState<Scans>({});
  const asked = useRef({ images: new Set<number>(), scans: new Set<number>() });
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    const n = connection?.saveData ? 2 : 6;
    for (const p of g.pages.slice(page, page + n)) {
      if (asked.current.images.has(p.number)) continue;
      asked.current.images.add(p.number);
      preload(p.path);
    }
    if (!scanning) return;
    for (const p of g.pages.slice(Math.max(0, page - 3), page + n)) {
      if (asked.current.scans.has(p.number)) continue;
      asked.current.scans.add(p.number);
      scanAside(p).then((s) => setScans((all) => ({ ...all, [p.number]: s })));
    }
  }, [g, page, scanning]);
  return scans;
}
