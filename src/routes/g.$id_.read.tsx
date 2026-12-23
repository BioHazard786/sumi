import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Paged } from "@/components/reader/paged";
import { PagesPanel, SettingsPanel, type Panel } from "@/components/reader/panels";
import { toggleFullscreen, Toolbar } from "@/components/reader/toolbar";
import type { Ctl } from "@/components/reader/types";
import { UpNext, useUpNext } from "@/components/reader/up-next";
import { Vertical } from "@/components/reader/vertical";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Stamp } from "@/components/app/sfx";
import { pop } from "@/components/app/sfx";
import { db, isFinished } from "@/lib/db";
import { toggleBookmark, toggleFav, saveProgress } from "@/lib/lists";
import { galleryTitle, toListItem, type Gallery } from "@/lib/nh-schema";
import { galleryQuery } from "@/lib/queries";
import { setPref, usePrefsState } from "@/lib/settings";
import { useRelatives } from "@/components/app/versions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/g/$id_/read")({
  params: {
    parse: (p) => ({ id: z.coerce.number().int().positive().parse(p.id) }),
    stringify: (p) => ({ id: String(p.id) }),
  },
  validateSearch: z.object({ p: z.number().int().min(1).catch(1).default(1) }),
  component: ReaderPage,
});

// Covers the app shell: the reader owns the whole screen.
const Frame = ({ children }: { children?: React.ReactNode }) => (
  <div className="fixed inset-0 z-50 bg-black text-white">{children}</div>
);

function ReaderPage() {
  const { id } = Route.useParams();
  const { p } = Route.useSearch();
  const q = useQuery(galleryQuery(id));
  const { prefs, ready } = usePrefsState();
  if (q.isError)
    return (
      <Frame>
        <div className="flex h-full flex-col items-center justify-center gap-4">
          <p>
            Couldn't open #{id}: {q.error.message}
          </p>
          <Button variant="comic" onClick={() => q.refetch()}>
            Try again
          </Button>
        </div>
      </Frame>
    );
  if (!q.data || !ready)
    return (
      <Frame>
        <Spinner className="absolute top-1/2 left-1/2 size-8 -translate-x-1/2 -translate-y-1/2" />
      </Frame>
    );
  return (
    <Frame>
      {/* Keyed: page and progress belong to one gallery, and "read next" stays on this route. */}
      <Reader key={id} g={q.data} startPage={Math.min(p, q.data.num_pages)} prefs={prefs} />
    </Frame>
  );
}

const MODES = ["vertical", "single", "double"] as const;
const FITS = ["height", "width", "original"] as const;
const after = <T,>(list: readonly T[], cur: T) => list[(list.indexOf(cur) + 1) % list.length];
const BG = { black: "bg-black", gray: "bg-neutral-700", white: "bg-white" } as const;

function Reader({
  g,
  startPage,
  prefs,
}: {
  g: Gallery;
  startPage: number;
  prefs: ReturnType<typeof usePrefsState>["prefs"];
}) {
  const navigate = useNavigate({ from: Route.fullPath });
  const [page, setPage] = useState(startPage);
  const [chrome, setChrome] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const ctl = useRef<Ctl | null>(null);
  const item = toListItem(g);
  const title = galleryTitle(g, prefs.titleLang);
  const kin = useRelatives(g);
  const next = useUpNext(g, kin, page >= g.num_pages - 3);
  const bookmarked = useLiveQuery(
    () => db.bookmarks.get([g.id, page]).then(Boolean),
    [g.id, page],
    false,
  );
  const bookmark = (el?: Element | null) =>
    toggleBookmark(item, g.pages[page - 1]).then((on) => on && el && pop("kachi", el, true));

  // 読了: stamped once, the first time this gallery is read to its last page.
  const wasDone = useRef<boolean | null>(null);
  const [stamp, setStamp] = useState(false);
  useEffect(() => {
    db.progress.get(g.id).then((p) => (wasDone.current = isFinished(p)));
  }, [g.id]);
  useEffect(() => {
    if (page < g.num_pages || wasDone.current !== false) return;
    wasDone.current = true;
    setStamp(true);
    const t = setTimeout(() => setStamp(false), 1800);
    return () => clearTimeout(t);
  }, [page, g.num_pages]);

  // Progress and the URL follow the page, debounced so a fast scroll writes once. The last page is
  // saved at once: leaving for the next gallery right away must not lose "finished".
  useEffect(() => {
    if (page >= g.num_pages) saveProgress(item, page);
    const t = setTimeout(() => {
      saveProgress(item, page);
      navigate({ search: { p: page }, replace: true });
    }, 500);
    return () => clearTimeout(t);
    // `item` is derived from the stable gallery; only the page should retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // The toolbar hides itself while reading and returns on any pointer movement.
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wake = useCallback(() => {
    setChrome(true);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => setChrome(false), 3000);
  }, []);
  useEffect(() => {
    wake();
    return () => clearTimeout(idle.current);
  }, [wake]);

  // Autoplay: a page every few seconds when paged, a steady scroll when vertical.
  const paged = prefs.mode !== "vertical";
  useEffect(() => {
    if (!playing) return;
    if (paged) {
      const t = setInterval(() => ctl.current?.next(), prefs.autoSeconds * 1000);
      return () => clearInterval(t);
    }
    // Whole pixels only: at low speeds a frame's share rounds to 0 and the strip would stall.
    let last = performance.now();
    let carry = 0;
    let raf = requestAnimationFrame(function step(now) {
      carry += ((now - last) / 1000) * prefs.autoSpeed;
      last = now;
      const px = Math.floor(carry);
      carry -= px;
      if (px) ctl.current?.scrollBy(px);
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, paged, prefs.autoSeconds, prefs.autoSpeed]);
  useEffect(() => {
    if (paged && page >= g.num_pages) setPlaying(false);
  }, [paged, page, g.num_pages]);

  // While a panel is open its own controls own the keyboard.
  const opts = { enabled: !panel };
  const screen = (f: number) => window.innerHeight * f;
  const flip = prefs.dir === "rtl" && paged;
  useHotkey("ArrowRight", () => (flip ? ctl.current?.prev() : ctl.current?.next()), opts);
  useHotkey("ArrowLeft", () => (flip ? ctl.current?.next() : ctl.current?.prev()), opts);
  useHotkey("ArrowDown", () => ctl.current?.scrollBy(screen(0.25), true), opts);
  useHotkey("ArrowUp", () => ctl.current?.scrollBy(-screen(0.25), true), opts);
  useHotkey("PageDown", () => ctl.current?.scrollBy(screen(0.9), true), opts);
  useHotkey("PageUp", () => ctl.current?.scrollBy(-screen(0.9), true), opts);
  useHotkey("Space", () => ctl.current?.scrollBy(screen(0.9), true), opts);
  useHotkey("Shift+Space", () => ctl.current?.scrollBy(-screen(0.9), true), opts);
  useHotkey("Home", () => ctl.current?.first(), opts);
  useHotkey("End", () => ctl.current?.last(), opts);
  useHotkey("M", () => setPref("mode", after(MODES, prefs.mode)), opts);
  useHotkey("T", () => setPref("dir", prefs.dir === "ltr" ? "rtl" : "ltr"), opts);
  useHotkey("Z", () => setPref("fit", after(FITS, prefs.fit)), opts);
  useHotkey("P", () => setPlaying((p) => !p), opts);
  useHotkey("O", () => setPanel("pages"), opts);
  useHotkey("S", () => setPanel("settings"), opts);
  useHotkey("B", () => toggleFav(item, title), opts);
  useHotkey("Shift+B", () => bookmark(document.querySelector("[data-bookmark]")), opts);
  // Spread shift: flipping "cover alone" re-pairs every spread, which fixes off-by-one books.
  useHotkey("X", () => paged && setPref("coverAlone", !prefs.coverAlone), opts);
  useHotkey("F", () => toggleFullscreen(), opts);
  const first = next.list[0];
  useHotkey(
    "N",
    () => first && navigate({ params: { id: first.item.id }, search: { p: first.page } }),
    { enabled: !panel && page >= g.num_pages },
  );
  useHotkey("Escape", () => navigate({ to: "/g/$id", params: { id: g.id } }), opts);

  const props = {
    g,
    prefs,
    page: startPage,
    onPage: setPage,
    ctl,
    onTap: () => setChrome((c) => !c),
    end: <UpNext item={item} title={title} {...next} />,
  };
  return (
    <div className={cn("relative h-full", BG[prefs.bg])} onPointerMove={wake}>
      {/* Dim and sepia filter the pages only, never the toolbar. */}
      <div
        className="h-full"
        style={
          prefs.dim || prefs.sepia
            ? { filter: `brightness(${1 - prefs.dim}) sepia(${prefs.sepia ? 0.6 : 0})` }
            : undefined
        }
      >
        {/* Remounting on layout settings keeps each mode simple; `page` carries the position across. */}
        {prefs.mode === "vertical" ? (
          <Vertical key={`v-${prefs.fit}`} {...props} page={page} />
        ) : (
          <Paged
            key={`${prefs.mode}-${prefs.dir}-${prefs.coverAlone}-${prefs.fit}`}
            {...props}
            page={page}
          />
        )}
      </div>
      {stamp && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
          <Stamp slam className="text-7xl" />
        </div>
      )}
      <Toolbar
        visible={chrome}
        id={g.id}
        title={title}
        item={item}
        prefs={prefs}
        page={page}
        total={g.num_pages}
        playing={playing}
        onSeek={(n) => ctl.current?.goTo(n)}
        onPlay={() => setPlaying((p) => !p)}
        onPanel={setPanel}
        bookmarked={bookmarked}
        onBookmark={bookmark}
      />
      <SettingsPanel
        prefs={prefs}
        versions={kin.versions}
        page={page}
        total={g.num_pages}
        open={panel === "settings"}
        onClose={() => setPanel(null)}
      />
      <PagesPanel
        g={g}
        page={page}
        open={panel === "pages"}
        onClose={() => setPanel(null)}
        onGo={(n) => ctl.current?.goTo(n)}
      />
    </div>
  );
}
