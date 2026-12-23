import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudArrowDownIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { db } from "@/lib/db";
import { canSync, importAccountFavorites } from "@/lib/lists";
import { EmptyState, GalleryList } from "@/components/app/gallery-grid";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/favorites")({ component: Favorites });

function Favorites() {
  const [sort, setSort] = useState<"added" | "rating">("added");
  const favs = useLiveQuery(async () => {
    const rows = await db.favorites.orderBy("addedAt").reverse().toArray();
    if (sort === "added") return rows;
    const marks = await db.marks.bulkGet(rows.map((r) => r.id));
    const r = new Map(rows.map((f, i) => [f.id, marks[i]?.rating ?? 0]));
    // Stable sort: equal ratings keep newest-first.
    return rows.sort((a, b) => r.get(b.id)! - r.get(a.id)!);
  }, [sort]);
  const canImport = useLiveQuery(canSync, [], false);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async () => {
    setBusy("0");
    try {
      const added = await importAccountFavorites((p, of) => setBusy(`${p}/${of}`));
      toast.add({
        type: "success",
        title: "Imported from nhentai",
        description: `${added} new favorites.`,
      });
    } catch (e) {
      toast.add({
        type: "error",
        title: "Import failed",
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-6xl leading-none">Favorites</h1>
        <ToggleGroup
          variant="outline"
          spacing={0}
          aria-label="Sort"
          value={[sort]}
          onValueChange={([v]) => v && setSort(v as "added" | "rating")}
          className="mr-auto"
        >
          <ToggleGroupItem value="added">Newest</ToggleGroupItem>
          <ToggleGroupItem value="rating">Top rated</ToggleGroupItem>
        </ToggleGroup>
        {canImport && (
          <Button variant="outline" disabled={!!busy} onClick={run}>
            {busy ? <Spinner /> : <CloudArrowDownIcon />}{" "}
            {busy ? `Page ${busy}` : "Import from nhentai"}
          </Button>
        )}
      </div>
      {!favs ? null : favs.length ? (
        <GalleryList own items={favs.map((f) => f.item)} />
      ) : (
        <EmptyState title="No favorites yet">
          Press F on a gallery, or tap the heart on a card.
        </EmptyState>
      )}
    </div>
  );
}
