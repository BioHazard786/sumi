import { thumbUrl } from "@/lib/img";
import { itemTitle, type ListItem } from "@/lib/nh-schema";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Mascot } from "./mascot";

/** For the link around a StackTile. */
export const tileClass =
  "group flex flex-col gap-3 border-2 border-foreground bg-background p-3 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

// Where each cover of a pile of 1, 2 or 3 lies, front first: a straight step down and to the left.
const PILE = [
  [""],
  ["translate-x-[4%] -translate-y-[3%]", "-translate-x-[4%] translate-y-[3%]"],
  ["translate-x-[8%] -translate-y-[6%]", "", "-translate-x-[8%] translate-y-[6%]"],
];

/** A shelf or collection: its cover, on a pile with up to two more of what it holds. */
export function StackTile({
  name,
  items,
  cover = items[0],
}: {
  name: string;
  items: readonly ListItem[];
  /** Instead of the first one. */
  cover?: ListItem;
}) {
  const { coverBlur } = usePrefs();
  const pile = cover ? [cover, ...items.filter((i) => i.id !== cover.id)].slice(0, 3) : [];
  return (
    <>
      <div className="relative grid aspect-[250/353] place-items-center overflow-hidden bg-muted">
        <div className="halftone absolute inset-0 text-foreground/10" aria-hidden />
        {pile
          .map((i, n) => (
            <span
              key={i.id}
              className={cn(
                "absolute aspect-[250/353] w-[72%] overflow-hidden border-2 border-foreground bg-muted",
                PILE[pile.length - 1]![n],
                n === pile.length - 1 && "shadow-[-3px_3px_0_var(--color-foreground)]",
              )}
            >
              <img
                src={thumbUrl(i.thumbnail)}
                alt=""
                loading="lazy"
                className={cn("size-full object-cover object-top", blurClass(coverBlur))}
              />
            </span>
          ))
          .reverse()}
        {!cover && <Mascot pose="sleep" className="relative w-1/2" />}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-2xl leading-none tracking-wide">{name}</span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">{items.length}</span>
      </div>
    </>
  );
}

/** Every cover in a shelf or collection; tapping one makes it the one on top. */
export function CoverPicker({
  name,
  items,
  cover,
  open,
  onOpenChange,
  onPick,
}: {
  name: string;
  items: readonly ListItem[];
  cover?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (id: number) => Promise<unknown>;
}) {
  const { titleLang, coverBlur } = usePrefs();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Choose a cover</DialogTitle>
          <DialogDescription>Pick the gallery that stands for “{name}”.</DialogDescription>
        </DialogHeader>
        <ul className="grid grid-cols-3 gap-3 p-1 sm:grid-cols-4">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-label={itemTitle(item, titleLang)}
                title={itemTitle(item, titleLang)}
                aria-pressed={item.id === cover}
                onClick={() => onPick(item.id).then(() => onOpenChange(false))}
                className="group block w-full overflow-hidden border-2 border-foreground bg-muted focus-visible:ring-4 focus-visible:ring-foreground focus-visible:outline-none aria-pressed:ring-4 aria-pressed:ring-primary"
              >
                <img
                  src={thumbUrl(item.thumbnail)}
                  alt=""
                  loading="lazy"
                  className={cn(
                    "aspect-[250/353] w-full object-cover object-top",
                    blurClass(coverBlur),
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
