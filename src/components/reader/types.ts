import type { ReactNode, RefObject } from "react";
import type { Gallery } from "@/lib/nh-schema";
import type { Prefs } from "@/lib/settings";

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
};

export type ReaderProps = {
  g: Gallery;
  prefs: Prefs;
  /** Current page, 1-based. Only read once at mount; the mode then owns it. */
  page: number;
  onPage: (page: number) => void;
  ctl: RefObject<Ctl | null>;
  /** Centre tap: show or hide the toolbar. */
  onTap: () => void;
  /** Shown after the last page. */
  end: ReactNode;
};
