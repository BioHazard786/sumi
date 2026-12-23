import { Link } from "@tanstack/react-router";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpenIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { FavButton, LaterButton } from "@/components/app/action-buttons";
import { useCollections } from "@/components/app/collections";
import { useWorkProgress } from "@/components/app/gallery-grid";
import { Rating } from "@/components/app/gallery-marks";
import { Bubble } from "@/components/app/manga-panel";
import { Mascot } from "@/components/app/mascot";
import type { useRelatives } from "@/components/app/versions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { following } from "@/lib/collections";
import { db } from "@/lib/db";
import { rank } from "@/lib/foryou";
import { imgUrl, thumbUrl } from "@/lib/img";
import { byline, itemTitle, toListItem, type Gallery, type ListItem } from "@/lib/nh-schema";
import { galleryQuery, relatedQuery } from "@/lib/queries";
import { blurClass, usePrefs } from "@/lib/settings";
import { useTaste } from "@/lib/taste";
import { upNext, type Next } from "@/lib/upnext";
import { cn } from "@/lib/utils";

const useOnline = () =>
  useSyncExternalStore(
    (f) => onlineManager.subscribe(f),
    () => navigator.onLine,
    () => true,
  );

/** What to read after `g`. Idle until `near` the end, then the first one is loaded ahead. */
export function useUpNext(g: Gallery, kin: ReturnType<typeof useRelatives>, near: boolean) {
  const { preferLang } = usePrefs();
  const online = useOnline();
  const t = useTaste(near);
  const progressOf = useWorkProgress();
  const related = useQuery({ ...relatedQuery(g.id), retry: 1, enabled: near && online });
  const later = useLiveQuery(() => db.later.orderBy("addedAt").toArray(), []);
  const collections = useCollections();
  const ready = near && !!later && !!collections && (!online || (t.ready && !related.isPending));

  const list = useMemo(() => {
    if (!ready) return [];
    const picks = rank(
      [
        { items: related.data ?? [], reason: "Similar to this one" },
        { items: kin.more, reason: `More by ${kin.maker?.name}` },
      ],
      t.taste,
      t.skip,
      preferLang,
      4,
    );
    return upNext({
      self: toListItem(g),
      linked: collections!.flatMap((c) =>
        following(c, g.id).map((item) => ({ item, name: c.name })),
      ),
      series: kin.series,
      later: later!.map((l) => l.item),
      picks,
      progressOf,
      only: online ? undefined : new Set(later!.filter((l) => l.offline).map((l) => l.id)),
    });
  }, [ready, related.data, kin, t, preferLang, g, later, collections, progressOf, online]);

  const client = useQueryClient();
  const first = list[0]?.item.id;
  const page = list[0]?.page ?? 1;
  useEffect(() => {
    if (!first) return;
    client.fetchQuery(galleryQuery(first)).then(
      (n) => {
        for (const p of n.pages.slice(page - 1, page + 1)) new Image().src = imgUrl(p.path);
      },
      () => {}, // only a head start: opening it will show the error
    );
  }, [client, first, page]);

  return { list, ready };
}

/** The screen after the last page: rate what you finished, and one big button to the next. */
export function UpNext({
  item,
  title,
  list,
  ready,
}: {
  item: ListItem;
  title: string;
  list: readonly Next[];
  ready: boolean;
}) {
  const { titleLang, coverBlur } = usePrefs();
  const [first, ...others] = list;
  return (
    <section
      aria-label="Up next"
      data-scroller
      // Controls here are not taps on the page; empty space still is.
      onClick={(e) => {
        if ((e.target as Element).closest("a, button, [data-controls]")) e.stopPropagation();
      }}
      // Room for the toolbar and the page slider, which lie over the reader.
      className="flex h-full min-h-full w-full flex-col items-center overflow-y-auto bg-background px-4 pt-32 pb-20 text-foreground"
    >
      <div className="my-auto flex w-full max-w-md flex-col gap-6">
        <div data-controls className="flex flex-col gap-2">
          <div className="flex items-start gap-1 border-b-2 border-foreground">
            <Mascot
              pose="sit"
              className="-mb-1 ml-2 w-20 origin-bottom motion-safe:animate-[cheer_700ms_ease-in-out_infinite_alternate]"
            />
            <Bubble left className="mt-1 mb-6 rotate-2">
              The end! How was it?
            </Bubble>
          </div>
          <p className="line-clamp-1 font-meta text-xs text-muted-foreground">Finished: {title}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Rating item={item} />
            <div className="flex gap-2">
              <FavButton item={item} title={title} />
              <LaterButton item={item} title={title} />
            </div>
          </div>
        </div>

        {others.length > 0 && (
          <ul className="grid grid-cols-3 gap-3">
            {others.map((n) => (
              <li key={n.item.id}>
                <Link
                  to="/g/$id/read"
                  params={{ id: n.item.id }}
                  search={{ p: n.page }}
                  className="group flex flex-col gap-1"
                >
                  <Cover item={n.item} blur={blurClass(coverBlur)} />
                  <span className="line-clamp-2 font-display text-base leading-none">
                    {itemTitle(n.item, titleLang)}
                  </span>
                  <span className="line-clamp-2 font-meta text-[0.625rem] text-muted-foreground">
                    {n.reason}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {first ? (
          <div className="group flex flex-col gap-3 border-2 border-foreground p-3">
            <div className="flex gap-3">
              <div className="w-20 shrink-0">
                <Cover item={first.item} blur={blurClass(coverBlur)} />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="self-start bg-primary px-2 font-comic text-sm text-primary-foreground">
                  {first.reason}
                </p>
                <p className="line-clamp-3 font-display text-2xl leading-none">
                  {itemTitle(first.item, titleLang)}
                </p>
                <p className="truncate font-meta text-xs text-muted-foreground">
                  {byline(first.item)}
                </p>
              </div>
            </div>
            <Button
              variant="comic"
              className="h-14 w-full text-lg"
              nativeButton={false}
              render={
                <Link to="/g/$id/read" params={{ id: first.item.id }} search={{ p: first.page }} />
              }
            >
              <BookOpenIcon /> {first.page > 1 ? `Continue p.${first.page}` : "Read next"}
            </Button>
          </div>
        ) : ready ? (
          <p className="text-center font-meta text-sm text-muted-foreground">
            Nothing lined up. Save a few galleries to read later and they queue here.
          </p>
        ) : (
          <Spinner className="mx-auto size-8" />
        )}
      </div>
    </section>
  );
}

const Cover = ({ item, blur }: { item: ListItem; blur: string }) => (
  <span className="block overflow-hidden border-2 border-foreground bg-muted">
    <img
      src={thumbUrl(item.thumbnail)}
      alt=""
      className={cn("aspect-[250/353] w-full object-cover object-top", blur)}
    />
  </span>
);
