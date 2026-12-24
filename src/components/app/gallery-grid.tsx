import { useEffect, useMemo, useRef } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import type { searchQuery } from "@/lib/queries";
import type { ListItem } from "@/lib/nh-schema";
import { usePrefs } from "@/lib/settings";
import { groupWorks, workIndex } from "@/lib/works";
import { db, isFinished } from "@/lib/db";
import { blocked, useBlacklist } from "@/lib/filter";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { GalleryCard } from "./gallery-card";
import { MangaPanel } from "./manga-panel";
import { Mascot } from "./mascot";
import { Sfx } from "./sfx";

export const gridClass =
  "grid grid-cols-2 gap-3 sm:gap-5 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]";

export function CardSkeletons({ n = 10 }: { n?: number }) {
  return (
    <div className={gridClass} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="aspect-[2/3.4]" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="relative isolate mx-auto mt-16 mb-20 w-full max-w-md">
      <MangaPanel
        art="beats"
        shape="0 0,100 0,98 100,0 100"
        className="absolute -right-2 -bottom-14 left-[18%] -z-10 h-24 md:-right-14"
      />
      <MangaPanel shape="0 0,100 0,100 88,0 100" className="flex">
        <Mascot pose="sit" className="absolute bottom-[calc(100%-4px)] left-8 w-16" />
        <Empty className="pt-8 pb-14">
          <EmptyHeader>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{children}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </MangaPanel>
    </div>
  );
}

/** Every history row about a work, whichever version was read. */
export function useWorkProgress() {
  // shortcut: reads the whole history per list; index rows by work if it grows past ~10k.
  const rows = useLiveQuery(() => db.progress.toArray(), []);
  return useMemo(() => workIndex(rows ?? []), [rows]);
}

/**
 * A plain list of already-loaded items. Read progress and ratings are looked up once per list.
 * `own` lists (favorites, later, history, shelves) ignore the blacklist and keep every version
 * apart: you put those there. Elsewhere the versions of one work share a card.
 */
export function GalleryList({
  items,
  own,
  hideRead,
  fresh,
  reasons,
  onRemove,
  removeLabel,
}: {
  items: readonly ListItem[];
  own?: boolean;
  hideRead?: boolean;
  /** Ids to badge as NEW. */
  fresh?: ReadonlySet<number>;
  /** Why each one was picked, by id. */
  reasons?: ReadonlyMap<number, string>;
  onRemove?: (id: number) => void;
  removeLabel?: string;
}) {
  const bl = useBlacklist();
  const { preferLang } = usePrefs();
  const progressOf = useWorkProgress();
  const ids = items.map((i) => i.id);
  const key = ids.join();
  const marks = useLiveQuery(
    async () => {
      const m = await db.marks.bulkGet(ids);
      return new Map(ids.map((id, n) => [id, m[n]]));
    },
    // `key` stands in for `ids`, which is a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const allowed = own || bl.mode !== "hide" ? items : items.filter((i) => !blocked(i, bl.ids));
  const works = own
    ? allowed.map((item) => ({ item, versions: [item] }))
    : groupWorks(allowed, preferLang);
  return (
    <ul className={gridClass}>
      {works.map(({ item: i, versions }) => {
        const rows = progressOf(i);
        const done = rows.some(isFinished);
        if (hideRead && done) return null;
        const p = rows.find((r) => r.id === i.id);
        const rating = versions.map((v) => marks?.get(v.id)?.rating).find(Boolean);
        return (
          <li key={i.id} className="flex">
            <GalleryCard
              item={i}
              versions={versions}
              progress={done ? 1 : p && p.page / p.numPages}
              rating={rating}
              blurred={!own && bl.mode === "blur" && blocked(i, bl.ids)}
              fresh={versions.some((v) => fresh?.has(v.id))}
              reason={reasons?.get(i.id)}
              onRemove={onRemove && (() => onRemove(i.id))}
              removeLabel={removeLabel}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Loads more as the end of a list comes near, with a button as the keyboard/a11y fallback. */
export function LoadMore({
  more,
  loading,
  onMore,
  count,
}: {
  more: boolean;
  loading: boolean;
  onMore: () => void;
  /** Items loaded so far: a change looks again, in case the end is still in view. */
  count: number;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || loading) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onMore(), {
      rootMargin: "600px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loading, onMore, count]);
  return (
    <div ref={sentinel} className="flex justify-center py-8">
      {more && (
        <Button variant="outline" onClick={() => onMore()} disabled={loading}>
          {loading ? <Spinner /> : null} Load more
        </Button>
      )}
    </div>
  );
}

/** Cards grid that keeps loading as you scroll. */
export function InfiniteGalleries({
  options,
  hideRead,
  fresh,
}: {
  options: ReturnType<typeof searchQuery>;
  hideRead?: boolean;
  fresh?: ReadonlySet<number>;
}) {
  const q = useInfiniteQuery({ ...options, placeholderData: keepPreviousData });
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (q.data?.pages ?? [])
      .flatMap((p) => p.result)
      .filter((m) => !seen.has(m.id) && seen.add(m.id));
  }, [q.data]);

  if (q.isPending) return <CardSkeletons />;
  if (q.isError && !items.length)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <Sfx word="gigigi" className="text-6xl" />
          </EmptyMedia>
          <EmptyTitle>Couldn't reach nhentai</EmptyTitle>
          <EmptyDescription>{q.error.message}</EmptyDescription>
        </EmptyHeader>
        <Button variant="comic" onClick={() => q.refetch()}>
          Try again
        </Button>
      </Empty>
    );
  if (!items.length) return <EmptyState title="Nothing here">No galleries match.</EmptyState>;

  return (
    <>
      <GalleryList items={items} hideRead={hideRead} fresh={fresh} />
      <LoadMore
        more={q.hasNextPage}
        loading={q.isFetchingNextPage}
        onMore={q.fetchNextPage}
        count={items.length}
      />
    </>
  );
}
