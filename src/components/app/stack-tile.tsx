import { thumbUrl } from "@/lib/img";
import type { ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { Mascot } from "./mascot";

/** The grid around StackTiles: gridClass with headroom for the covers rising out of each card. */
export const stackGridClass =
  "grid grid-cols-2 gap-x-5 gap-y-14 pt-9 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]";

/** For the link around a StackTile. */
export const tileClass =
  "group flex flex-col gap-3 border-2 border-foreground bg-background p-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

// Back to front.
const FAN = [
  "-rotate-6 -translate-x-[9%] motion-safe:group-hover:-rotate-[9deg]",
  "rotate-[5deg] translate-x-[8%] motion-safe:group-hover:rotate-[8deg]",
  "motion-safe:group-hover:-translate-y-1",
];

/** A shelf or collection: up to three covers in a stack that rises out of the card, the first on top. */
export function StackTile({ name, items }: { name: string; items: readonly ListItem[] }) {
  const { coverBlur } = usePrefs();
  const covers = items.slice(0, 3).reverse();
  return (
    <>
      <div className="relative mx-auto -mt-12 aspect-[250/353] w-[80%]">
        {covers.map((i, n) => (
          <span
            key={i.id}
            className={cn(
              "absolute inset-0 overflow-hidden border-2 border-foreground bg-muted shadow-[-3px_3px_0_var(--color-foreground)] transition-[rotate,translate] duration-200",
              FAN[n + 3 - covers.length],
            )}
          >
            <img
              src={thumbUrl(i.thumbnail)}
              alt=""
              loading="lazy"
              className={cn("size-full object-cover object-top", blurClass(coverBlur))}
            />
          </span>
        ))}
        {!covers.length && (
          <Mascot pose="sit" className="absolute inset-x-0 bottom-0 mx-auto w-3/5" />
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-2xl leading-none tracking-wide">{name}</span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">{items.length}</span>
      </div>
    </>
  );
}
