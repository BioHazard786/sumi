import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db } from "@/lib/db";
import { EmptyState, GalleryList } from "@/components/app/gallery-grid";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export const Route = createFileRoute("/later")({ component: Later });

function Later() {
  const rows = useLiveQuery(() => db.later.orderBy("addedAt").reverse().toArray(), []);
  const [filter, setFilter] = useState<"all" | "offline">("all");
  const shown = (rows ?? []).filter((r) => filter === "all" || r.offline);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-6xl leading-none">Read later</h1>
        <ToggleGroup
          variant="outline"
          spacing={0}
          aria-label="Filter"
          value={[filter]}
          onValueChange={([v]) => v && setFilter(v as "all" | "offline")}
        >
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="offline">Offline</ToggleGroupItem>
        </ToggleGroup>
      </div>
      {!rows ? null : shown.length ? (
        <GalleryList own items={shown.map((r) => r.item)} />
      ) : (
        <EmptyState title={filter === "offline" ? "Nothing downloaded" : "Nothing saved"}>
          Press L on a gallery to save it, or D to download it for offline reading.
        </EmptyState>
      )}
    </div>
  );
}
