import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { EmptyState, GalleryList } from "@/components/app/gallery-grid";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/history")({ component: History });

function History() {
  const rows = useLiveQuery(() => db.progress.orderBy("updatedAt").reverse().toArray(), []);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-6xl leading-none">History</h1>
        {!!rows?.length && (
          <Button variant="outline" onClick={() => db.progress.clear()}>
            Clear history
          </Button>
        )}
      </div>
      {!rows ? null : rows.length ? (
        <GalleryList
          own
          items={rows.map((r) => r.item)}
          onRemove={(id) => db.progress.delete(id)}
        />
      ) : (
        <EmptyState title="Nothing read yet">Galleries show up here as you read them.</EmptyState>
      )}
    </div>
  );
}
