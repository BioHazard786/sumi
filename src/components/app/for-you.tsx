import { useQueries, useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { SparkleIcon } from "@phosphor-icons/react";
import { useMemo } from "react";
import { db } from "@/lib/db";
import { useBlacklist } from "@/lib/filter";
import { pickTags, rank, tagCounts, topIds } from "@/lib/foryou";
import { itemTitle } from "@/lib/nh-schema";
import { limited, relatedQuery, tagsByIdsQuery } from "@/lib/queries";
import { getApiKey, usePrefs } from "@/lib/settings";
import { searchFn } from "@/server/nh";
import { CardSkeletons, EmptyState, GalleryList } from "./gallery-grid";

const SEED_FAVS = 4;
const SEED_READ = 2;
const SHOWN = 10;

/**
 * Picks from two signals: nhentai's related galleries for what you favorited or read last,
 * and this week's popular in the artists and tags you keep coming back to. See `rank`.
 */
export function ForYou() {
  const { titleLang } = usePrefs();
  const favs = useLiveQuery(() => db.favorites.orderBy("addedAt").reverse().toArray(), []);
  const read = useLiveQuery(() => db.progress.orderBy("updatedAt").reverse().toArray(), []);
  const bl = useBlacklist();
  const counts = useMemo(
    () =>
      favs &&
      read &&
      tagCounts(
        favs.map((f) => f.item),
        read.map((r) => r.item),
      ),
    [favs, read],
  );
  const seeds = useMemo(() => {
    const out = new Map(
      [...(favs ?? []).slice(0, SEED_FAVS), ...(read ?? []).slice(0, SEED_READ)].map((x) => [
        x.id,
        x.item,
      ]),
    );
    return [...out.values()];
  }, [favs, read]);
  const tags = useQuery(tagsByIdsQuery(counts ? topIds(counts) : []));
  const picks = counts && tags.data ? pickTags(counts, tags.data, bl.ids) : [];
  const related = useQueries({
    queries: seeds.map((s) => relatedQuery(s.id)),
  });
  const searches = useQueries({
    queries: picks.map((t) => ({
      queryKey: ["foryou", t.id],
      queryFn: () =>
        limited(async () =>
          searchFn({
            data: {
              query: `${t.type}:"${t.name}"`,
              sort: "popular-week",
              page: 1,
              key: await getApiKey(),
            },
          }),
        ),
      staleTime: 30 * 60_000,
    })),
  });

  if (!favs || !read) return null;
  const heading = (
    <h2 className="mb-4 flex items-center gap-2 font-display text-4xl leading-none">
      <SparkleIcon weight="fill" className="size-7 text-primary" /> For you
    </h2>
  );
  if (!seeds.length)
    return (
      <section>
        {heading}
        <EmptyState title="Nothing to go on yet">
          Favorite or read a gallery or two and this fills with picks like them.
        </EmptyState>
      </section>
    );

  const seen = new Set([...favs.map((f) => f.id), ...read.map((r) => r.id)]);
  const items = rank(
    [...related.map((r) => r.data ?? []), ...searches.map((r) => r.data?.result ?? [])],
    counts ?? new Map(),
    tags.data ?? [],
    seen,
    SHOWN,
  );
  const loading = related.some((r) => r.isPending) || tags.isPending;
  const because = [itemTitle(seeds[0]!, titleLang), ...picks.slice(0, 3).map((t) => t.name)];

  return (
    <section>
      {heading}
      <p className="-mt-2 mb-4 line-clamp-1 font-meta text-xs text-muted-foreground">
        Because of {because.join(" · ")}
      </p>
      {loading && !items.length ? (
        <CardSkeletons n={5} />
      ) : items.length ? (
        <GalleryList items={items} />
      ) : (
        <EmptyState title="No picks right now">
          nhentai didn't answer; try again in a bit.
        </EmptyState>
      )}
    </section>
  );
}
