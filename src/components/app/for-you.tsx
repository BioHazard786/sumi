import { useQueries } from "@tanstack/react-query";
import { SparkleIcon } from "@phosphor-icons/react";
import { rank } from "@/lib/foryou";
import { dismiss } from "@/lib/lists";
import { itemTitle, type Sort, type Tag } from "@/lib/nh-schema";
import { limited, relatedQuery } from "@/lib/queries";
import { getApiKey, usePrefs } from "@/lib/settings";
import { useTaste } from "@/lib/taste";
import { searchFn } from "@/server/nh";
import { CardSkeletons, EmptyState, GalleryList } from "./gallery-grid";

const SHOWN = 10;

const term = (t: Tag) => `${t.type}:"${t.name}"`;

/**
 * Candidates from artists you like, your top tags together and on their own, and nhentai's related
 * lists for what you liked last. Your own taste then ranks them, see `rank`.
 */
export function ForYou() {
  const { titleLang, preferLang } = usePrefs();
  const { ready, taste, picks, seeds, skip } = useTaste();
  const [a, b, c] = picks.tags;
  const searches: { query: string; sort: Sort; reason: string }[] = [
    ...picks.makers.map((t) => ({
      query: term(t),
      sort: "popular" as const,
      reason: `By ${t.name}`,
    })),
    ...[
      [a, b],
      [a, c],
      [b, c],
    ].flatMap(([x, y]) =>
      x && y
        ? {
            query: `${term(x)} ${term(y)}`,
            sort: "popular" as const,
            reason: `${x.name} + ${y.name}`,
          }
        : [],
    ),
    ...picks.tags.map((t) => ({
      query: term(t),
      sort: "popular-week" as const,
      reason: `Popular in ${t.name}`,
    })),
  ];
  const lang = preferLang && ` language:"${preferLang}"`;
  const found = useQueries({
    queries: searches.map((s) => ({
      queryKey: ["foryou", s.query + lang, s.sort],
      queryFn: () =>
        limited(async () =>
          searchFn({
            data: { query: s.query + lang, sort: s.sort, page: 1, key: await getApiKey() },
          }),
        ),
      staleTime: 30 * 60_000,
      retry: 1,
      enabled: ready,
    })),
  });
  const related = useQueries({
    queries: seeds.map((s) => ({ ...relatedQuery(s.id), retry: 1, enabled: ready })),
  });

  const heading = (
    <h2 className="mb-4 flex items-center gap-2 font-display text-4xl leading-none">
      <SparkleIcon weight="fill" className="size-7 text-primary" /> For you
    </h2>
  );
  if (ready && !seeds.length)
    return (
      <section>
        {heading}
        <EmptyState title="Nothing to go on yet">
          Favorite, rate or finish a gallery or two and this fills with picks like them.
        </EmptyState>
      </section>
    );

  // All lists first: ranking half of them would shuffle the cards under your finger.
  const loading = !ready || [...found, ...related].some((r) => r.isPending);
  const items = loading
    ? []
    : rank(
        [
          ...found.map((r, i) => ({
            items: r.data?.result ?? [],
            reason: searches[i]!.reason,
          })),
          ...related.map((r, i) => ({
            items: r.data ?? [],
            reason: `Like ${itemTitle(seeds[i]!, titleLang)}`,
          })),
        ],
        taste,
        skip,
        preferLang,
        SHOWN,
      );

  return (
    <section>
      {heading}
      {loading ? (
        <CardSkeletons n={SHOWN} />
      ) : items.length ? (
        <GalleryList
          items={items.map((p) => p.item)}
          reasons={new Map(items.map((p) => [p.item.id, p.reason]))}
          onRemove={(id) => {
            const p = items.find((x) => x.item.id === id);
            if (p) dismiss(p.item, itemTitle(p.item, titleLang));
          }}
          removeLabel="Not interested"
        />
      ) : (
        <EmptyState title="No picks right now">
          nhentai didn't answer, or you've seen it all; try again in a bit.
        </EmptyState>
      )}
    </section>
  );
}
