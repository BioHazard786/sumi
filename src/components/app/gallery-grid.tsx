import { useEffect, useMemo, useRef } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { searchQuery } from "@/lib/queries";
import type { ListItem } from "@/lib/nh-schema";
import { db } from "@/lib/db";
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
import { Sfx } from "./sfx";

export const gridClass =
  "grid grid-cols-2 gap-5 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]";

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
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MagnifyingGlassIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/**
 * A plain list of already-loaded items. Read progress and ratings are looked up once per list.
 * `own` lists (favorites, later, history, shelves) ignore the blacklist: you put those there.
 */
export function GalleryList({
  items,
  own,
  hideRead,
  fresh,
  onRemove,
  removeLabel,
}: {
  items: readonly ListItem[];
  own?: boolean;
  hideRead?: boolean;
  /** Ids to badge as NEW. */
  fresh?: ReadonlySet<number>;
  onRemove?: (id: number) => void;
  removeLabel?: string;
}) {
  const bl = useBlacklist();
  const ids = items.map((i) => i.id);
  const key = ids.join();
  const marks = useLiveQuery(
    async () => {
      const [p, m] = await Promise.all([db.progress.bulkGet(ids), db.marks.bulkGet(ids)]);
      return new Map(ids.map((id, n) => [id, { p: p[n], m: m[n] }]));
    },
    // `key` stands in for `ids`, which is a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const shown = items.filter((i) => {
    if (!own && bl.mode === "hide" && blocked(i, bl.ids)) return false;
    const p = marks?.get(i.id)?.p;
    return !(hideRead && p && p.page >= p.numPages);
  });
  return (
    <ul className={gridClass}>
      {shown.map((i) => {
        const { p, m } = marks?.get(i.id) ?? {};
        return (
          <li key={i.id} className="flex">
            <GalleryCard
              item={i}
              progress={p && p.page / p.numPages}
              rating={m?.rating}
              blurred={!own && bl.mode === "blur" && blocked(i, bl.ids)}
              fresh={fresh?.has(i.id)}
              onRemove={onRemove && (() => onRemove(i.id))}
              removeLabel={removeLabel}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Cards grid + IntersectionObserver sentinel + "Load more" button (keyboard/a11y fallback). */
export function InfiniteGalleries({
  options,
  hideRead,
}: {
  options: ReturnType<typeof searchQuery>;
  hideRead?: boolean;
}) {
  const q = useInfiniteQuery({ ...options, placeholderData: keepPreviousData });
  const items = useMemo(() => {
    const seen = new Set<number>();
    return (q.data?.pages ?? [])
      .flatMap((p) => p.result)
      .filter((m) => !seen.has(m.id) && seen.add(m.id));
  }, [q.data]);

  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      ([e]) => e.isIntersecting && !isFetchingNextPage && fetchNextPage(),
      {
        rootMargin: "600px",
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length]);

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
      <GalleryList items={items} hideRead={hideRead} />
      <div ref={sentinel} className="flex justify-center py-8">
        {hasNextPage && (
          <Button variant="outline" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? <Spinner /> : null} Load more
          </Button>
        )}
      </div>
    </>
  );
}
