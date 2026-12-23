import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { isFinished } from "@/lib/db";
import { blocked, useBlacklist } from "@/lib/filter";
import { thumbUrl } from "@/lib/img";
import {
  itemLanguage,
  itemTitle,
  titleInfo,
  toListItem,
  type Gallery,
  type ListItem,
} from "@/lib/nh-schema";
import { uploadsQuery } from "@/lib/queries";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { relatives } from "@/lib/works";
import { Badge } from "@/components/ui/badge";
import { useWorkProgress } from "./gallery-grid";
import { Stamp } from "./sfx";

/** nhentai links none of this: a gallery's other versions, its series, and more by its maker. */
export function useRelatives(g: Gallery) {
  const maker = g.tags.find((t) => t.type === "artist") ?? g.tags.find((t) => t.type === "group");
  const { preferLang } = usePrefs();
  const bl = useBlacklist();
  const { data } = useQuery({ ...uploadsQuery(maker?.id ?? 0), enabled: !!maker });
  return useMemo(() => {
    const uploads = (data ?? []).filter((i) => bl.mode !== "hide" || !blocked(i, bl.ids));
    return { maker, ...relatives(toListItem(g), uploads, preferLang) };
  }, [g, maker, data, bl.mode, bl.ids, preferLang]);
}

/** The same work in other languages or uploads. While `reading`, switching keeps your page. */
export function Versions({
  items,
  reading,
}: {
  items: readonly ListItem[];
  reading?: { page: number; total: number };
}) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="font-comic text-base tracking-wide">Also available</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((i) => {
          const body = (
            <>
              {itemLanguage(i)?.name ?? "Other language"}
              <span className="text-muted-foreground">
                {i.num_pages}p · ♥ {i.num_favorites.toLocaleString()}
              </span>
            </>
          );
          const look =
            "inline-flex min-h-11 items-center gap-2 border-2 border-foreground px-3 font-meta text-xs hover:bg-muted";
          return (
            <li key={i.id}>
              {reading ? (
                <Link
                  to="/g/$id/read"
                  params={{ id: i.id }}
                  // Page numbers only line up between versions of the same length.
                  search={{ p: i.num_pages === reading.total ? reading.page : 1 }}
                  className={look}
                >
                  {body}
                </Link>
              ) : (
                <Link to="/g/$id" params={{ id: i.id }} className={look}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** One gallery as a line in a reading list: what it is, its title, and how far you got. */
export function GalleryRow({
  item: i,
  label,
  current,
}: {
  item: ListItem;
  label: string;
  /** The gallery whose page this is on. */
  current?: boolean;
}) {
  const { titleLang, coverBlur } = usePrefs();
  const rows = useWorkProgress()(i);
  const p = rows.find((r) => r.id === i.id) ?? rows[0];
  return (
    <Link
      to="/g/$id"
      params={{ id: i.id }}
      aria-current={current ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 border-2 border-foreground p-2 hover:bg-muted",
        current && "bg-muted ring-2 ring-primary",
      )}
    >
      <span className="h-16 w-12 shrink-0 overflow-hidden border border-foreground">
        <img
          src={thumbUrl(i.thumbnail)}
          alt=""
          loading="lazy"
          className={cn("size-full object-cover", blurClass(coverBlur))}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <Badge variant="outline">{label}</Badge>
        <span className="line-clamp-2 font-display text-lg leading-none">
          {itemTitle(i, titleLang)}
        </span>
      </span>
      {rows.some(isFinished) ? (
        <Stamp className="shrink-0 text-sm" />
      ) : (
        <span className="shrink-0 font-meta text-xs text-muted-foreground">
          {p ? `p.${p.page} / ${p.numPages}` : `${i.num_pages}p`}
        </span>
      )}
    </Link>
  );
}

/** Every part found, in reading order, with how far you got in each. */
export function Series({ self, items }: { self: number; items: readonly ListItem[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-4 font-display text-4xl leading-none">Series</h2>
      <ol className="flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.id}>
            <GalleryRow
              item={i}
              label={titleInfo(i).part?.label ?? "Part 1"}
              current={i.id === self}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
