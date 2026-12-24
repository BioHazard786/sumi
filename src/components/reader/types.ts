import type { ReactNode, RefObject } from "react";
import type { Gallery } from "@/lib/nh-schema";
import type { Prefs } from "@/lib/settings";
import type { Scans } from "./ahead";

/** What the hotkeys in the reader page can ask of whichever mode is mounted. */
export type Ctl = {
  next(): void;
  prev(): void;
  first(): void;
  last(): void;
  goTo(page: number): void;
  /**
   * Scroll by `px` (down when positive): Space, the up/down arrows and vertical autoplay. Paged
   * modes scroll a page taller than the screen first, then turn the page.
   */
  scrollBy(px: number, smooth?: boolean): void;
  /** Zooms by a factor; 0 goes back to the original size. */
  zoom(by: number): void;
};

export type ReaderProps = {
  g: Gallery;
  prefs: Prefs;
  /** Current page, 1-based. Only read once at mount; the mode then owns it. */
  page: number;
  onPage: (page: number) => void;
  ctl: RefObject<Ctl | null>;
  /** A tap that turns no page: show or hide the toolbar. */
  onTap: () => void;
  /** Nothing left to turn or scroll to. */
  onEnd: () => void;
  /** Paged only: the page was pulled down. */
  onExit: () => void;
  scans: Scans;
  /** Shown after the last page. */
  end: ReactNode;
};
