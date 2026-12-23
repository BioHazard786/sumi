import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useDeferredValue, useMemo, useState } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { topIds } from "@/lib/foryou";
import { entries, matcher, ORDERS, sortEntries, SOURCES, unsupported } from "@/lib/library";
import { resolveTags } from "@/lib/queries";
import { parse } from "@/lib/query";
import { EmptyState, GalleryList } from "@/components/app/gallery-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const STATUSES = ["unread", "reading", "finished"] as const;
const PAGE = 60;

export const Route = createFileRoute("/library")({
  // No defaults: filling them into the URL while the page hydrates makes React start over.
  validateSearch: z.object({
    q: z.string().optional().catch(undefined),
    in: z.enum(SOURCES).optional().catch(undefined),
    status: z.enum(STATUSES).optional().catch(undefined),
    sort: z.enum(ORDERS).optional().catch(undefined),
  }),
  component: Library,
});

const SOURCE_LABELS = {
  favorites: "Favorites",
  later: "Later",
  history: "History",
  shelves: "Shelves",
};
const STATUS_LABELS = { unread: "Unread", reading: "Reading", finished: "Finished" };
const ORDER_LABELS = {
  recent: "Recent",
  rating: "Top rated",
  shortest: "Shortest",
  title: "A to Z",
};

/** Everything you've kept or read, searched as you type and entirely on this device. */
function Library() {
  const s = Route.useSearch();
  const sort = s.sort ?? "recent";
  const navigate = Route.useNavigate();
  const [shown, setShown] = useState(PAGE);
  const set = (patch: Partial<typeof s>) => {
    setShown(PAGE);
    navigate({ search: (cur) => ({ ...cur, ...patch }), replace: true });
  };

  // The box owns its text: the URL follows, and arrives too late to type into.
  const [text, setText] = useState(s.q ?? "");
  const q = useDeferredValue(text);

  const all = useLiveQuery(async () => {
    const [favorites, later, progress, marks] = await Promise.all([
      db.favorites.toArray(),
      db.later.toArray(),
      db.progress.toArray(),
      db.marks.toArray(),
    ]);
    return entries({ favorites, later, progress, marks });
  }, []);

  // Saved items carry tag ids only. Names are fetched once, most used first, and then kept.
  const ids = useMemo(() => {
    const count = new Map<number, number>();
    for (const e of all ?? [])
      for (const t of e.item.tag_ids) count.set(t, (count.get(t) ?? 0) + 1);
    return topIds(count, Infinity);
  }, [all]);
  const naming = useQuery({
    queryKey: ["libraryTags", ids],
    queryFn: async () => (await resolveTags(ids)).length,
    enabled: ids.length > 0,
    staleTime: Infinity,
    retry: 1,
  });
  // Read live, so names count as soon as each batch lands.
  const names = useLiveQuery(async () => new Map((await db.tags.toArray()).map((t) => [t.id, t])));

  const hits = useMemo(() => {
    const ok = matcher(q, names ?? new Map());
    return sortEntries(
      (all ?? []).filter(
        (e) => (!s.in || e.in.has(s.in)) && (!s.status || e.status === s.status) && ok(e.item),
      ),
      sort,
    );
  }, [all, names, q, s.in, s.status, sort]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-6xl leading-none">Library</h1>
        <p role="status" className="font-meta text-sm text-muted-foreground">
          {!all
            ? "…"
            : hits.length === all.length
              ? `${all.length} galleries`
              : `${hits.length} of ${all.length} galleries`}
          {naming.isFetching && " · fetching tag names"}
          {naming.isError && " · some tag names are missing; titles still work"}
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <Input
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            set({ q: e.target.value || undefined });
          }}
          placeholder="Title, artist or tag; also a:name, -word, pages:>50"
          aria-label="Search your library"
          className="h-11 border-foreground"
        />
        {parse(q).some(unsupported) && (
          <p className="font-meta text-xs text-muted-foreground">
            Upload dates aren't stored with your galleries, so “uploaded:” is ignored here.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Pick
            label="Where"
            any="All"
            value={s.in}
            options={SOURCES}
            labels={SOURCE_LABELS}
            onPick={(v) => set({ in: v })}
          />
          <Pick
            label="Status"
            any="Any status"
            value={s.status}
            options={STATUSES}
            labels={STATUS_LABELS}
            onPick={(v) => set({ status: v })}
          />
          <Pick
            label="Sort"
            value={sort}
            options={ORDERS}
            labels={ORDER_LABELS}
            onPick={(v) => set({ sort: v })}
          />
        </div>
      </div>

      {!all ? null : hits.length ? (
        <>
          <GalleryList own items={hits.slice(0, shown).map((e) => e.item)} />
          {hits.length > shown && (
            <Button
              variant="outline"
              className="h-11 self-center"
              onClick={() => setShown((n) => n + PAGE)}
            >
              Show {Math.min(PAGE, hits.length - shown)} more
            </Button>
          )}
        </>
      ) : (
        <EmptyState title={all.length ? "No matches" : "Nothing here yet"}>
          {all.length
            ? "Try fewer words, or another filter."
            : "Favorite, save or read a gallery and it shows up here."}
        </EmptyState>
      )}
    </div>
  );
}

/** One row of exclusive toggles; `any`, when given, is the "no filter" choice. */
function Pick<T extends string>({
  label,
  any,
  value,
  options,
  labels,
  onPick,
}: {
  label: string;
  any?: string;
  value: T | undefined;
  options: readonly T[];
  labels: Record<T, string>;
  onPick: (v: T | undefined) => void;
}) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={0}
      aria-label={label}
      className="flex-wrap"
      value={[value ?? "any"]}
      onValueChange={([v]) => v && onPick(options.find((o) => o === v))}
    >
      {any && <ToggleGroupItem value="any">{any}</ToggleGroupItem>}
      {options.map((o) => (
        <ToggleGroupItem key={o} value={o}>
          {labels[o]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
