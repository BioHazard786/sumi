import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useAhead } from "@/components/reader/ahead";
import { Paged } from "@/components/reader/paged";
import { PagesPanel, SettingsPanel, type Panel } from "@/components/reader/panels";
import { toggleFullscreen, Toolbar, type SetLayout } from "@/components/reader/toolbar";
import type { Ctl } from "@/components/reader/types";
import { UpNext, useUpNext } from "@/components/reader/up-next";
import { Vertical } from "@/components/reader/vertical";
import { useWakeLock } from "@/components/reader/wake-lock";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Stamp } from "@/components/app/sfx";
import { pop } from "@/components/app/sfx";
import { db, isFinished } from "@/lib/db";
import { toggleBookmark, toggleFav, saveProgress } from "@/lib/lists";
import { galleryTitle, toListItem, type Gallery } from "@/lib/nh-schema";
import { galleryQuery } from "@/lib/queries";
import { known, setPref, usePrefsState, type Layout } from "@/lib/settings";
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
  // Carries its id: after "read next" the last gallery's row is still here for a moment.
  const saved = useLiveQuery(
    () =>
      db.progress
        .get(id)
        .then((row) => ({ id, layout: row?.layout && known(Object.entries(row.layout)) })),
    [id],
  );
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
  if (!q.data || !ready || saved?.id !== id)
    return (
      <Frame>
        <Spinner className="absolute top-1/2 left-1/2 size-8 -translate-x-1/2 -translate-y-1/2" />
      </Frame>
    );
  return (
    <Frame>
      {/* Keyed: page and progress belong to one gallery, and "read next" stays on this route. */}
      <Reader
        key={id}
        g={q.data}
        startPage={Math.min(p, q.data.num_pages)}
        defaults={prefs}
        layout={saved.layout}
      />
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
  defaults,
  layout,
}: {
  g: Gallery;
  startPage: number;
  defaults: ReturnType<typeof usePrefsState>["prefs"];
  /** What was changed for this gallery before. */
  layout?: Partial<Layout>;
}) {
  const [own, setOwn] = useState(layout);
  const prefs = { ...defaults, ...own };
  const setLayout: SetLayout = (key, value) => setOwn((o) => ({ ...o, [key]: value }));
  const differs = (Object.keys(own ?? {}) as (keyof Layout)[]).filter(
    (k) => prefs[k] !== defaults[k],
  );
  const navigate = useNavigate({ from: Route.fullPath });
  const [page, setPage] = useState(startPage);
  const [chrome, setChrome] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const ctl = useRef<Ctl | null>(null);
  const scans = useAhead(g, page, prefs.trim);
  useWakeLock(page, playing);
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
    if (page >= g.num_pages) saveProgress(item, page, own);
    const t = setTimeout(() => {
      saveProgress(item, page, own);
      navigate({ search: { p: page }, replace: true });
    }, 500);
    return () => clearTimeout(t);
    // `item` is derived from the stable gallery; only the page and layout should retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, own]);

  // A mouse brings the toolbar back by moving, for a moment. A finger has to tap, and then it stays.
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

  const hide = () => {
    clearTimeout(idle.current);
    setChrome(false);
  };
  const touch = useRef({ x: 0, y: 0 });
  const { lightsOff } = prefs;
  const toggleLights = () => {
    setPref("lightsOff", !lightsOff);
    if (lightsOff) wake(); // the controls are what it was turned off for
  };

  const play = () => {
    setPlaying((p) => !p);
    if (!playing) hide();
  };
  // Autoplay: a page every few seconds when paged, a steady scroll when vertical.
  const paged = prefs.mode !== "vertical";
  const running = playing && !panel;
  useEffect(() => {
    if (!running || !paged) return;
    // By `page`, so one turned by hand gets its full time too.
    const t = setTimeout(() => ctl.current?.next(), prefs.autoSeconds * 1000);
    return () => clearTimeout(t);
  }, [running, paged, page, prefs.autoSeconds]);
  useEffect(() => {
    if (!running || paged) return;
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
  }, [running, paged, prefs.autoSpeed]);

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
  useHotkey("M", () => setLayout("mode", after(MODES, prefs.mode)), opts);
  useHotkey("T", () => setLayout("dir", prefs.dir === "ltr" ? "rtl" : "ltr"), opts);
  useHotkey("Z", () => setLayout("fit", after(FITS, prefs.fit)), opts);
  useHotkey("=", () => ctl.current?.zoom?.(1.25), opts);
  useHotkey("-", () => ctl.current?.zoom?.(0.8), opts);
  useHotkey("0", () => ctl.current?.zoom?.(0), opts);
  useHotkey("P", play, opts);
  useHotkey("L", toggleLights, opts);
  useHotkey("O", () => setPanel("pages"), opts);
  useHotkey("S", () => setPanel("settings"), opts);
  useHotkey("B", () => toggleFav(item, title), opts);
  useHotkey("Shift+B", () => bookmark(document.querySelector("[data-bookmark]")), opts);
  // Spread shift: flipping "cover alone" re-pairs every spread, which fixes off-by-one books.
  useHotkey("X", () => prefs.mode === "double" && setLayout("coverAlone", !prefs.coverAlone), opts);
  useHotkey("F", () => toggleFullscreen(), opts);
  const first = next.list[0];
  useHotkey(
    "N",
    () => first && navigate({ params: { id: first.item.id }, search: { p: first.page } }),
    { enabled: !panel && page >= g.num_pages },
  );
  const exit = () => navigate({ to: "/g/$id", params: { id: g.id } });
  useHotkey("Escape", exit, opts);

  const props = {
    g,
    prefs,
    page: startPage,
    onPage: setPage,
    ctl,
    onTap: () => {
      clearTimeout(idle.current);
      setChrome((c) => !c);
    },
    onEnd: () => setPlaying(false),
    onExit: exit,
    scans,
    end: <UpNext item={item} title={title} {...next} />,
  };
  return (
    <div
      className={cn("relative h-full", BG[lightsOff ? "black" : prefs.bg])}
      onPointerMove={(e) => e.pointerType === "mouse" && wake()}
      // Whatever is being pressed shouldn't vanish from under the finger.
      onPointerDown={() => clearTimeout(idle.current)}
    >
      {/* Dim and sepia filter the pages only, never the toolbar. */}
      <div
        className="h-full"
        onPointerDown={(e) => (touch.current = { x: e.clientX, y: e.clientY })}
        onPointerMove={(e) => {
          const { x, y } = touch.current;
          if (e.pointerType !== "mouse" && Math.hypot(e.clientX - x, e.clientY - y) > 10) hide();
        }}
        // The browser took the touch over to scroll.
        onPointerCancel={hide}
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
      {stamp && !lightsOff && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
          <Stamp slam className="text-7xl" />
        </div>
      )}
      <Toolbar
        visible={chrome && !lightsOff}
        lightsOff={lightsOff}
        onLights={toggleLights}
        id={g.id}
        title={title}
        item={item}
        prefs={prefs}
        page={page}
        pages={g.pages}
        playing={playing}
        running={running}
        onSeek={(n) => ctl.current?.goTo(n)}
        onPlay={play}
        onPanel={setPanel}
        bookmarked={bookmarked}
        onBookmark={bookmark}
        onLayout={setLayout}
      />
      <SettingsPanel
        prefs={prefs}
        versions={kin.versions}
        page={page}
        total={g.num_pages}
        open={panel === "settings"}
        onClose={() => setPanel(null)}
        onLayout={setLayout}
        onUseForAll={
          differs.length ? () => Promise.all(differs.map((k) => setPref(k, prefs[k]))) : undefined
        }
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
