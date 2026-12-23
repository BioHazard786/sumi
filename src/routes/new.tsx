import { createFileRoute } from "@tanstack/react-router";
import { RssIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useFeed, MAX_FOLLOWS } from "@/lib/feed";
import { toggleFollow } from "@/lib/lists";
import { setPref, usePrefsState } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { CardSkeletons, EmptyState, GalleryList } from "@/components/app/gallery-grid";
import { Burst } from "@/components/app/sfx";

export const Route = createFileRoute("/new")({
  // `f`: one followed tag's uploads only.
  validateSearch: z.object({ f: z.number().int().optional().catch(undefined) }),
  component: New,
});

const label = (t: { type: string; name: string }) =>
  t.type === "tag" ? t.name : `${t.type}: ${t.name}`;

/** Uploads from followed artists, groups and tags. Opening it marks everything seen. */
function New() {
  const { f } = Route.useSearch();
  const navigate = Route.useNavigate();
  const feed = useFeed();
  const { prefs, ready } = usePrefsState();
  // NEW badges use the mark from when the page opened; the stored mark moves on at once.
  const [seen, setSeen] = useState<number | null>(null);
  useEffect(() => {
    if (seen !== null || !ready || !feed.done) return;
    setSeen(prefs.feedSeenId);
    if (feed.maxId > prefs.feedSeenId) setPref("feedSeenId", feed.maxId);
  }, [seen, ready, feed.done, feed.maxId, prefs.feedSeenId]);

  const isFresh = (id: number) => seen !== null && id > seen;
  const only = f !== undefined ? new Set(feed.from.get(f) ?? []) : undefined;
  const items = only ? feed.items.filter((i) => only.has(i.id)) : feed.items;
  const fresh = items.filter((i) => isFresh(i.id));
  const earlier = items.filter((i) => !isFresh(i.id));
  const freshCount = (tagId: number) => (feed.from.get(tagId) ?? []).filter(isFresh).length;
  const n = feed.follows?.length ?? 0;
  const follows = `${n} ${n === 1 ? "follow" : "follows"}`;
  const pick = (next?: number) => navigate({ search: { f: next }, replace: true });

  if (!feed.follows) return null;
  if (!feed.follows.length)
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-display text-6xl leading-none">New</h1>
        <EmptyState title="Not following anyone">
          On a gallery, click an artist, group or tag and pick "Follow new uploads". Their newest
          uploads land here.
        </EmptyState>
      </div>
    );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-6xl leading-none">New</h1>
        <p className="font-meta text-sm text-muted-foreground">
          {!feed.done
            ? "Checking your follows…"
            : fresh.length
              ? `${fresh.length} new since your last visit, from ${follows}.`
              : `Nothing new since your last visit. Following ${follows}.`}
        </p>
      </header>

      <nav aria-label="Filter by follow" className="flex flex-wrap gap-2">
        <Chip on={f === undefined} onClick={() => pick()}>
          <RssIcon /> All
        </Chip>
        {feed.follows.map((x) => {
          const n = freshCount(x.id);
          return (
            <span key={x.id} className="relative inline-flex">
              <Chip on={f === x.id} onClick={() => pick(f === x.id ? undefined : x.id)}>
                {label(x.tag)}
                {n > 0 && <span className="font-bold text-primary">+{n}</span>}
              </Chip>
              <button
                type="button"
                aria-label={`Unfollow ${x.tag.name}`}
                title="Unfollow"
                onClick={() => {
                  if (f === x.id) pick();
                  toggleFollow(x.tag);
                }}
                className="-ml-0.5 grid w-7 place-items-center border-2 border-l-0 border-foreground hover:bg-muted"
              >
                <XIcon className="size-3" />
              </button>
            </span>
          );
        })}
      </nav>

      {feed.follows.length > MAX_FOLLOWS && (
        <p className="font-meta text-xs text-muted-foreground">
          Showing your {MAX_FOLLOWS} newest follows; older ones aren't checked.
        </p>
      )}
      {feed.errors > 0 && (
        <p className="font-meta text-xs text-destructive">
          {feed.errors} follow{feed.errors > 1 ? "s" : ""} couldn't be checked (nhentai may be rate
          limiting). They'll retry later.
        </p>
      )}

      {!feed.done && !items.length ? (
        <CardSkeletons />
      ) : !items.length ? (
        <EmptyState title="No uploads">Nothing from this follow yet.</EmptyState>
      ) : (
        <>
          {fresh.length > 0 && (
            <section>
              <h2 className="mb-4 flex items-center gap-3 font-display text-4xl leading-none">
                Since your last visit <Burst className="text-sm">{fresh.length}</Burst>
              </h2>
              <GalleryList items={fresh} fresh={new Set(fresh.map((i) => i.id))} />
            </section>
          )}
          {earlier.length > 0 && (
            <section>
              <h2 className="mb-4 font-display text-4xl leading-none">
                {fresh.length ? "Earlier" : "Latest from your follows"}
              </h2>
              <GalleryList items={earlier} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 border-2 border-foreground px-3 font-meta text-xs [&_svg]:size-3.5",
        on ? "bg-foreground text-background" : "bg-background hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
