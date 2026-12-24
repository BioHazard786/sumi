import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { TrashIcon } from "@phosphor-icons/react";
import { db } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { itemTitle } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/app/gallery-grid";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/saved")({ component: Saved });

/** Single pages saved from the reader (Shift+B), newest first. */
function Saved() {
  const { titleLang, coverBlur } = usePrefs();
  const rows = useLiveQuery(() => db.bookmarks.orderBy("addedAt").reverse().toArray(), []);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-6xl leading-none">Saved pages</h1>
      {!rows ? null : rows.length ? (
        <ul className="columns-2 gap-4 sm:columns-3 lg:columns-4">
          {rows.map((b) => (
            <li key={`${b.id}-${b.page}`} className="group relative mb-4 break-inside-avoid">
              <Link to="/g/$id/read" params={{ id: b.id }} search={{ p: b.page }} className="block">
                <img
                  src={imgUrl(b.path)}
                  alt={`Page ${b.page} of ${itemTitle(b.item, titleLang)}`}
                  loading="lazy"
                  width={b.width}
                  height={b.height}
                  style={{ aspectRatio: `${b.width} / ${b.height}` }}
                  className={cn(
                    "w-full border-2 border-foreground bg-muted group-hover:ring-2 group-hover:ring-primary",
                    blurClass(coverBlur),
                  )}
                />
                <span className="absolute inset-x-0 bottom-0 truncate bg-background/90 px-2 py-1 font-meta text-xs">
                  p.{b.page} · {itemTitle(b.item, titleLang)}
                </span>
              </Link>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={`Remove saved page ${b.page}`}
                onClick={() => db.bookmarks.delete([b.id, b.page])}
                className="absolute top-2 right-2 bg-background opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
              >
                <TrashIcon />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No saved pages">
          In the reader, press Shift+B or tap the bookmark to keep a page here.
        </EmptyState>
      )}
    </div>
  );
}
