import { HeartIcon } from "@phosphor-icons/react";
import { useIsFav } from "@/components/app/action-buttons";
import { Button } from "@/components/ui/button";
import { Tip } from "./tip";
import { toggleFav } from "@/lib/lists";
import type { ListItem } from "@/lib/nh-schema";

/** Plain icon toggle for the dark reader chrome (the pink-press buttons belong on light pages). */
export function FavButtonPlain({ item, title }: { item: ListItem; title: string }) {
  const on = useIsFav(item.id);
  return (
    <Tip label={on ? "Unfavorite (B)" : "Favorite (B)"}>
      <Button
        variant="ghost"
        size="icon"
        aria-pressed={on}
        aria-label={on ? "Unfavorite" : "Favorite"}
        onClick={() => toggleFav(item, title)}
      >
        <HeartIcon weight={on ? "fill" : "regular"} className={on ? "text-primary" : ""} />
      </Button>
    </Tip>
  );
}
