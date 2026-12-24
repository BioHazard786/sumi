import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpenIcon } from "@phosphor-icons/react";
import { z } from "zod";
import { db } from "@/lib/db";
import { imgUrl, thumbUrl } from "@/lib/img";
import { toggleFav, toggleLater } from "@/lib/lists";
import { blocked, useBlacklist } from "@/lib/filter";
import { cn } from "@/lib/utils";
import {
  byline,
  galleryTitle,
  itemLanguage,
  itemPart,
  TAG_TYPES,
  titleInfo,
  toListItem,
  type Gallery,
} from "@/lib/nh-schema";
import { galleryQuery, relatedQuery } from "@/lib/queries";
import { blurClass, usePrefs } from "@/lib/settings";
import {
  DownloadMenu,
  FavButton,
  LaterButton,
  useIsOffline,
} from "@/components/app/action-buttons";
import { MangaPanel } from "@/components/app/manga-panel";
import { saveOffline } from "@/lib/offline";
import { CollectButton, InCollections, useCollections } from "@/components/app/collections";
import { GalleryList } from "@/components/app/gallery-grid";
import { Series, useRelatives, Versions } from "@/components/app/versions";
import { JobProgress, Rating, ShelvesMenu, TagBadge } from "@/components/app/gallery-marks";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/g/$id")({
  // A non-numeric id is a 404, not a request to nhentai.
  params: {
    parse: (p) => ({ id: z.coerce.number().int().positive().parse(p.id) }),
    stringify: (p) => ({ id: String(p.id) }),
  },
  component: GalleryPage,
});

function GalleryPage() {
  const { id } = Route.useParams();
  const q = useQuery(galleryQuery(id));
  if (q.isPending) return <Skeleton className="h-96 w-full" />;
  if (q.isError)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Couldn't open #{id}</EmptyTitle>
          <EmptyDescription>{q.error.message}</EmptyDescription>
        </EmptyHeader>
        <Button variant="comic" onClick={() => q.refetch()}>
          Try again
        </Button>
      </Empty>
    );
  return <Detail g={q.data} />;
}

function Detail({ g }: { g: Gallery }) {
  const { titleLang, coverBlur } = usePrefs();
  const bl = useBlacklist();
  const item = toListItem(g);
  const title = galleryTitle(g, titleLang);
  const by = byline(item);
  const part = itemPart(item, title);
  const info = titleInfo(item);
  const progress = useLiveQuery(() => db.progress.get(g.id), [g.id]);
  const related = useQuery(relatedQuery(g.id));
  const offline = useIsOffline(g.id);
  const kin = useRelatives(g);
  // A collection that already holds every part found says it better, in your own order.
  const covered = (useCollections() ?? []).some((c) => {
    const ids = new Set(c.entries.map((e) => e.item.id));
    return kin.series.every((i) => ids.has(i.id));
  });
  const resume = progress && progress.page > 1 && progress.page < g.num_pages ? progress.page : 1;

  useHotkey("F", () => toggleFav(item, title));
  useHotkey("L", () => toggleLater(item, title));
  useHotkey("D", () => {
    toast.add({ title: "Saving for offline…", description: title });
    saveOffline(g.id).then(
      () => toast.add({ type: "success", title: "Ready offline", description: title }),
      (e) =>
        toast.add({
          type: "error",
          title: "Saving offline failed",
          description: String(e.message ?? e),
        }),
    );
  });

  const grouped = TAG_TYPES.map((t) => [t, g.tags.filter((x) => x.type === t)] as const).filter(
    ([, v]) => v.length,
  );

  return (
    <div className="flex flex-col gap-10">
      {blocked(item, bl.ids) && (
        <p className="border-2 border-destructive px-3 py-2 font-meta text-sm text-destructive">
          This gallery has a blacklisted tag:{" "}
          {g.tags
            .filter((t) => bl.ids.has(t.id))
            .map((t) => t.name)
            .join(", ")}
          .
        </p>
      )}
      <div className="group grid gap-6 lg:grid-cols-[21rem_1fr]">
        <div className="relative isolate w-full max-w-[17rem] self-start max-lg:mb-6">
          {/* Two of its own pages, behind the cover and sticking out to the side and below. */}
          <MangaPanel
            pictures={[
              g.pages[Math.floor(g.pages.length / 3)],
              g.pages[Math.floor(g.pages.length / 2)],
            ]
              .filter((p) => p !== undefined && p !== g.pages[0])
              .map((p) => (offline ? imgUrl(p!.path) : thumbUrl(p!.thumbnail)))}
            stacked
            shape="0 6,100 0,100 100,0 100"
            className="absolute top-[12%] -right-20 -bottom-6 left-[62%] -z-10 md:-right-16"
          />
          <div className="overflow-hidden border-2 border-foreground bg-muted">
            <img
              src={thumbUrl(g.cover.path)}
              alt={`Cover of ${title}`}
              width={g.cover.width}
              height={g.cover.height}
              className={cn("w-full", blurClass(coverBlur))}
            />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <h1 className="font-display text-5xl leading-[0.95] wrap-anywhere md:text-6xl">
            {title}
          </h1>
          {(by || part) && (
            <p className="font-meta text-sm">{[part, by].filter(Boolean).join(" · ")}</p>
          )}
          <div className="flex flex-col gap-1 font-meta text-xs text-muted-foreground">
            {[...new Set([g.title.english, g.title.japanese])].map(
              (t) => t && t !== title && <p key={t}>{t}</p>,
            )}
          </div>
          <p className="font-meta text-xs text-muted-foreground">
            #{g.id} · {itemLanguage(item)?.name ?? "Unknown language"} · {g.num_pages} pages ·{" "}
            {g.num_favorites.toLocaleString()} favorites ·{" "}
            {g.upload_date ? new Date(g.upload_date * 1000).toLocaleDateString() : ""}
            {info.event && ` · ${info.event}`}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="comic"
              className="h-11 px-5"
              nativeButton={false}
              render={<Link to="/g/$id/read" params={{ id: g.id }} search={{ p: resume }} />}
            >
              <BookOpenIcon /> {resume > 1 ? `Continue p.${resume}` : "Read"}
            </Button>
            <FavButton item={item} title={title} cta />
            <LaterButton item={item} title={title} cta />
            <ShelvesMenu item={item} />
            <CollectButton item={item} series={kin.series} versions={kin.versions} />
            <DownloadMenu g={g} item={item} title={title} />
          </div>
          <Versions items={kin.versions} />
          <Rating item={item} />
          <JobProgress jobKey={`offline:${g.id}`} label="Saving for offline" />
          <JobProgress jobKey={`pdf:${g.id}`} label="Building PDF" />

          <dl className="flex flex-col gap-2">
            {grouped.map(([type, tags]) => (
              <div key={type} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <dt className="w-20 shrink-0 font-comic text-sm tracking-wide">{type}</dt>
                <dd className="flex flex-wrap gap-1">
                  {tags.map((t) => (
                    <TagBadge key={t.id} tag={t} />
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <InCollections id={g.id} />
      {!covered && <Series self={g.id} items={kin.series} />}

      <section>
        <h2 className="mb-4 font-display text-4xl leading-none">Pages</h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]">
          {g.pages.map((p) => (
            <li key={p.number}>
              <Link
                to="/g/$id/read"
                params={{ id: g.id }}
                search={{ p: p.number }}
                className="group relative block"
              >
                <img
                  // Offline copies skip page thumbnails; the saved pages stand in for them.
                  src={offline ? imgUrl(p.path) : thumbUrl(p.thumbnail)}
                  alt={`Page ${p.number}`}
                  loading="lazy"
                  width={p.width}
                  height={p.height}
                  style={{ aspectRatio: `${p.width} / ${p.height}` }}
                  className={cn(
                    "w-full border border-foreground bg-muted object-cover group-hover:ring-2 group-hover:ring-primary",
                    blurClass(coverBlur),
                  )}
                />
                <span className="absolute right-1 bottom-1 bg-background px-1 font-meta text-[0.625rem]">
                  {p.number}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {kin.maker && kin.more.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-4xl leading-none">More by {kin.maker.name}</h2>
          <GalleryList items={kin.more.slice(0, 10)} />
        </section>
      )}

      {related.data && related.data.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-4xl leading-none">Related</h2>
          <GalleryList items={related.data.slice(0, 10)} />
        </section>
      )}
    </div>
  );
}
