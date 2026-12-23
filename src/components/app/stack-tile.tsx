import { thumbUrl } from "@/lib/img";
import type { ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { MangaPanel } from "./manga-panel";
import { Mascot } from "./mascot";

/** The grid around StackTiles: gridClass with room above and beside each tile for its covers. */
export const stackGridClass =
  "grid grid-cols-2 gap-x-7 gap-y-14 px-2.5 pt-10 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] sm:gap-x-12 sm:px-6";

/** For the link around a StackTile. */
export const tileClass =
  "group flex flex-col focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:outline-none";

// Back to front, bottom-anchored so they fan like a hand of cards. Hover spreads the hand.
const FAN = [
  "z-0 -rotate-12 -translate-x-[22%] motion-safe:group-hover:-rotate-[17deg]",
  "z-0 rotate-[10deg] translate-x-[22%] motion-safe:group-hover:rotate-[15deg]",
  "z-[1] -rotate-1 motion-safe:group-hover:-translate-y-2",
];

/** A shelf or collection: up to three covers bursting out of the panel, the first in front. */
export function StackTile({ name, items }: { name: string; items: readonly ListItem[] }) {
  const { coverBlur } = usePrefs();
  const covers = items.slice(0, 3).reverse();
  return (
    <>
      <MangaPanel art="speed" className="flex aspect-[250/205] justify-center">
        {covers.map((i, n) => (
          <span
            key={i.id}
            className={cn(
              "absolute bottom-[-4%] aspect-[250/353] h-[122%] origin-bottom overflow-hidden border-2 border-foreground bg-muted transition-[rotate,translate] duration-200",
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
        {!covers.length && <Mascot pose="sit" className="w-1/2 self-end" />}
      </MangaPanel>
      {/* Over the covers' feet, so they stand behind it. */}
      <div className="relative z-10 -mt-0.5 flex items-baseline justify-between gap-2 border-2 border-foreground bg-background p-2 group-hover:bg-muted">
        <span className="truncate font-display text-2xl leading-none tracking-wide">{name}</span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">{items.length}</span>
      </div>
    </>
  );
}
