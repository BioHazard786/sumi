import { Link } from "@tanstack/react-router";
import { DownloadSimpleIcon, HeartIcon, StarIcon, XIcon } from "@phosphor-icons/react";
import { thumbUrl } from "@/lib/img";
import { byline, itemLanguage, itemPart, itemTitle, type ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn, formatCount } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FavButton, LaterButton, useIsOffline } from "./action-buttons";
import { Burst, Sfx, Stamp } from "./sfx";

export type CardMarks = {
  /** Share of pages read, 0 to 1: a bar while reading, the 読了 stamp once finished. */
  progress?: number;
  rating?: number;
  /** Every version sharing this card, for the language seals. */
  versions?: readonly ListItem[];
  /** Blacklisted (blur mode): the cover stays blurred until hovered. */
  blurred?: boolean;
  /** Unseen on the follow feed. */
  fresh?: boolean;
  /** Why it was recommended. */
  reason?: string;
  /** Shows a remove button on the cover, e.g. "Remove from history". */
  onRemove?: () => void;
  removeLabel?: string;
};

export function GalleryCard({
  item,
  progress,
  rating,
  versions = [item],
  blurred,
  fresh,
  reason,
  onRemove,
  removeLabel = "Remove from history",
}: { item: ListItem } & CardMarks) {
  const { titleLang, coverBlur } = usePrefs();
  const title = itemTitle(item, titleLang);
  const offline = useIsOffline(item.id);
  const done = progress !== undefined && progress >= 1;
  // This card's own language first, then the others it also comes in.
  const langs = [...new Set([item, ...versions].map(itemLanguage))].filter((l) => l !== undefined);
  const by = byline(item);
  const part = itemPart(item, title);

  return (
    <Card variant="panel" size="sm" className="group relative w-full gap-0 py-0">
      <Link
        to="/g/$id"
        params={{ id: item.id }}
        className="relative block bg-muted"
        aria-label={title}
      >
        <img
          src={thumbUrl(item.thumbnail)}
          alt=""
          loading="lazy"
          width={item.thumbnail_width ?? 250}
          height={item.thumbnail_height ?? 353}
          // One ratio for every card (nhentai's 250x353), so rows line up whatever the cover's shape.
          className={cn(
            "aspect-[250/353] w-full object-cover object-top",
            // A blacklisted cover (blur mode) always reveals on hover; the privacy mode decides itself.
            blurClass(coverBlur === "off" && blurred ? "hover" : coverBlur),
          )}
        />
        {fresh && (
          <Burst className="absolute -top-2 -right-2 min-w-[4.5em] rotate-12 text-sm">
            <span className="flex items-center">
              <Sfx word="pon" className="mr-0.5 text-[0.9em]" />
              NEW
            </span>
          </Burst>
        )}
        {done && <Stamp className="absolute right-2 bottom-2 text-lg" />}
        <div className="absolute top-2 left-2 flex gap-1">
          {langs.map((l) => (
            <Stamp key={l.name} label={l.name} className="size-7 text-sm">
              {l.seal}
            </Stamp>
          ))}
          {offline && (
            <Badge variant="comic">
              <DownloadSimpleIcon /> offline
            </Badge>
          )}
        </div>
        {progress !== undefined && !done && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-foreground/60">
            <div
              className="h-full bg-primary"
              style={{ width: `${Math.min(100, progress * 100)}%` }}
            />
          </div>
        )}
      </Link>
      {/* Outside the cover link: a button can't sit inside an anchor. */}
      {onRemove && (
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={`${removeLabel}: ${title}`}
          title={removeLabel}
          onClick={onRemove}
          className="absolute top-2 right-2 z-10 bg-background"
        >
          <XIcon />
        </Button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 border-t-2 border-foreground p-3">
        <Link
          to="/g/$id"
          params={{ id: item.id }}
          tabIndex={-1}
          title={title}
          className="line-clamp-2 font-display text-lg leading-[0.95] tracking-wide wrap-anywhere hover:underline"
        >
          {title}
        </Link>
        {(by || part) && (
          <p className="flex items-center gap-1.5 font-meta text-xs text-muted-foreground">
            {part && <Badge variant="outline">{part}</Badge>}
            <span className="truncate">{by}</span>
          </p>
        )}
        {reason && <p className="line-clamp-2 font-meta text-xs">{reason}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 font-meta text-xs text-muted-foreground">
          <span>{item.num_pages}p</span>
          {item.num_favorites > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <HeartIcon className="size-3" /> {formatCount(item.num_favorites)}
            </span>
          )}
          {!!rating && (
            <span
              className="inline-flex items-center gap-0.5 text-primary"
              title={`Rated ${rating}/5`}
            >
              <StarIcon weight="fill" className="size-3" /> {rating}
            </span>
          )}
          {/* Phones: a row of their own, as wide as the card. */}
          <div className="ml-auto flex gap-1 max-sm:w-full max-sm:gap-2 max-sm:[&_sakuga-button]:flex-1 max-sm:[&_sakuga-button::part(button)]:h-9 max-sm:[&_sakuga-button::part(button)]:w-full">
            <FavButton item={item} title={title} />
            <LaterButton item={item} title={title} />
          </div>
        </div>
      </div>
    </Card>
  );
}
