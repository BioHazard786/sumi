import { createFileRoute } from "@tanstack/react-router";
import { ArrowClockwiseIcon, ChecksIcon, PencilSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import type { Follow } from "@/lib/db";
import { MAX_FOLLOWS, useFeed } from "@/lib/feed";
import { toggleFollow } from "@/lib/lists";
import type { ListItem } from "@/lib/nh-schema";
import { searchQuery, tagSearch } from "@/lib/queries";
import { setPref, usePrefsState } from "@/lib/settings";
import { useTaste } from "@/lib/taste";
import { cn } from "@/lib/utils";
import { groupWorks } from "@/lib/works";
import { Choice } from "@/components/app/choice";
import {
  CardSkeletons,
  GalleryList,
  InfiniteGalleries,
  LoadMore,
} from "@/components/app/gallery-grid";
import { Burst } from "@/components/app/sfx";
import { tagLabel, TagPicker } from "@/components/app/tag-picker";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/new")({
  // `f`: everything from one follow.
  validateSearch: z.object({ f: z.number().int().optional().catch(undefined) }),
  component: New,
});

const LANG_NAMES = { english: "English ", japanese: "Japanese ", chinese: "Chinese ", "": "" };

/** Uploads from what you follow. One stays new until it's opened, or until "Mark all seen". */
function New() {
  const { f } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { prefs, ready } = usePrefsState();
  const { feedLang, feedSeenId, hideRead } = prefs;
  // Pages loaded per follow. Another language is another timeline, so it starts over.
  const [depth, setDepth] = useState({ lang: feedLang, pages: new Map<number, number>() });
  const feed = useFeed(depth.lang === feedLang ? depth.pages : undefined);
  const next = feed.next.join();
  const more = useCallback(
    () =>
      setDepth((d) => {
        const pages = new Map(d.lang === feedLang ? d.pages : []);
        for (const id of next.split(",").map(Number)) pages.set(id, (pages.get(id) ?? 1) + 1);
        return { lang: feedLang, pages };
      }),
    [next, feedLang],
  );
  const [editing, setEditing] = useState(false);

  // The first visit draws the line: what's already there is the past, uploads from now on are new.
  useEffect(() => {
    if (ready && feed.done && !feedSeenId && feed.maxId) setPref("feedSeenId", feed.maxId);
  }, [ready, feed.done, feedSeenId, feed.maxId]);

  if (!feed.follows || !ready) return null;
  const follows = feed.follows;
  const only = follows.find((x) => x.id === f);
  const pick = (next?: number) => navigate({ search: { f: next }, replace: true });
  const count = (items: readonly ListItem[]) => groupWorks(items, "").length;
  const fresh = count(feed.fresh);
  const newFrom = (x: Follow) =>
    count(feed.fresh.filter((i) => feed.from.get(i.id)?.some((y) => y.id === x.id)));
  // Only what's above the line: an upload loaded later must never land above where you're reading.
  const shown = feed.fresh.filter((i) => i.id >= feed.line);
  const earlier =
    shown.length < feed.fresh.length ? [] : feed.earlier.filter((i) => i.id >= feed.line);
  const reasons = new Map(
    [...feed.from].map(([id, by]) => [id, by.map((x) => tagLabel(x.tag)).join(", ")]),
  );

  const markSeen = async () => {
    await setPref("feedSeenId", Math.max(feedSeenId, feed.maxId));
    toast.add({
      title: "All marked as seen",
      actionProps: { children: "Undo", onClick: () => void setPref("feedSeenId", feedSeenId) },
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-6xl leading-none">New</h1>
        <p className="max-w-prose font-meta text-sm text-muted-foreground">
          The latest uploads from artists, groups and tags you follow. They stay new until you open
          them in the reader or mark them seen.
        </p>
      </header>

      {!follows.length ? (
        <>
          <h2 className="font-display text-4xl leading-none">Follow someone to start</h2>
          <FollowEditor follows={follows} />
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Choice
              k="feedLang"
              value={feedLang}
              options={[
                ["", "All"],
                ["english", "English"],
                ["japanese", "Japanese"],
                ["chinese", "Chinese"],
              ]}
            />
            <Toggle
              variant="outline"
              pressed={hideRead}
              onPressedChange={(v) => setPref("hideRead", v)}
            >
              Hide read
            </Toggle>
            <Toggle variant="outline" pressed={editing} onPressedChange={setEditing}>
              <PencilSimpleIcon /> Edit follows
            </Toggle>
          </div>

          {editing && <FollowEditor follows={follows} />}

          {/* One row that scrolls sideways: fifty follows would otherwise fill a phone screen. */}
          <nav aria-label="Filter by follow" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <ul className="flex w-max gap-2 pb-2">
              <li>
                <Chip on={!only} onClick={() => pick()}>
                  Everyone
                </Chip>
              </li>
              {follows
                .map((x) => ({ x, n: newFrom(x) }))
                .sort((a, b) => b.n - a.n)
                .map(({ x, n }) => (
                  <li key={x.id}>
                    <Chip on={only === x} onClick={() => pick(only === x ? undefined : x.id)}>
                      {tagLabel(x.tag)}
                      {n > 0 && (
                        <span className="bg-primary px-1 font-bold text-primary-foreground">
                          {n} new
                        </span>
                      )}
                    </Chip>
                  </li>
                ))}
            </ul>
          </nav>

          {follows.length > MAX_FOLLOWS && (
            <p className="font-meta text-xs text-muted-foreground">
              Only your {MAX_FOLLOWS} newest follows are checked for new uploads.
            </p>
          )}
          {feed.errors > 0 && (
            <div className="flex flex-wrap items-center gap-3 font-meta text-xs text-destructive">
              {feed.errors} of your follows couldn't be checked; nhentai may be busy.
              <Button variant="outline" size="sm" onClick={feed.retry}>
                <ArrowClockwiseIcon /> Try again
              </Button>
            </div>
          )}

          {only ? (
            <section className="flex flex-col gap-4">
              <h2 className="font-display text-4xl leading-none">
                All {LANG_NAMES[feedLang]}uploads from {only.tag.name}
              </h2>
              <InfiniteGalleries
                options={searchQuery({ q: tagSearch(only.tag, feedLang), sort: "date" })}
                hideRead={hideRead}
                fresh={new Set(feed.fresh.map((i) => i.id))}
              />
            </section>
          ) : !feed.done ? (
            <CardSkeletons />
          ) : (
            <>
              <section className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-3 font-display text-4xl leading-none">
                    New for you {fresh > 0 && <Burst className="text-sm">{fresh}</Burst>}
                  </h2>
                  {fresh > 0 && (
                    <Button variant="outline" className="h-11" onClick={markSeen}>
                      <ChecksIcon /> Mark all seen
                    </Button>
                  )}
                </div>
                {fresh > 0 ? (
                  <GalleryList
                    items={shown}
                    fresh={new Set(feed.fresh.map((i) => i.id))}
                    reasons={reasons}
                  />
                ) : (
                  <p className="font-meta text-sm text-muted-foreground">
                    You're all caught up. New {LANG_NAMES[feedLang]}uploads will show here.
                  </p>
                )}
              </section>
              {earlier.length > 0 && (
                <section className="flex flex-col gap-4">
                  <h2 className="font-display text-4xl leading-none">Earlier</h2>
                  <GalleryList items={earlier} hideRead={hideRead} reasons={reasons} />
                </section>
              )}
              {/* A failed follow stops the scroll (Try again is above): going on would leave a gap. */}
              <LoadMore
                more={feed.next.length > 0 && !feed.errors}
                loading={feed.loading}
                onMore={more}
                count={shown.length + earlier.length}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Find someone to follow, take a suggestion from your taste, or unfollow. */
function FollowEditor({ follows }: { follows: readonly Follow[] }) {
  const have = new Set(follows.map((x) => x.id));
  const { picks } = useTaste();
  const ideas = [...picks.makers, ...picks.tags].filter((t) => !have.has(t.id));
  return (
    <div className="flex max-w-2xl flex-col gap-3 border-2 border-foreground p-4">
      <TagPicker label="Find an artist, group or tag to follow" have={have} onPick={toggleFollow} />
      {ideas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-meta text-xs text-muted-foreground">You seem to like</span>
          {ideas.map((t) => (
            <Button key={t.id} variant="outline" size="sm" onClick={() => toggleFollow(t)}>
              + {tagLabel(t)}
            </Button>
          ))}
        </div>
      )}
      {follows.length > 0 && (
        <ul aria-label="Your follows" className="flex flex-wrap gap-2">
          {follows.map((x) => (
            <li key={x.id}>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Unfollow ${x.tag.name}`}
                title="Unfollow"
                onClick={() => toggleFollow(x.tag)}
              >
                {tagLabel(x.tag)} <XIcon />
              </Button>
            </li>
          ))}
        </ul>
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
        "inline-flex h-11 items-center gap-1.5 border-2 border-foreground px-3 font-meta text-xs whitespace-nowrap md:h-9",
        on ? "bg-foreground text-background" : "bg-background hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
