import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeftIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { z } from "zod";
import { db, type Mark } from "@/lib/db";
import { thumbUrl } from "@/lib/img";
import { deleteShelf, renameShelf, toggleShelf } from "@/lib/lists";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { EmptyState, GalleryList, gridClass } from "@/components/app/gallery-grid";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/shelves")({
  validateSearch: z.object({ s: z.string().optional().catch(undefined) }),
  component: Shelves,
});

type Shelf = { name: string; items: Mark[]; updatedAt: number };

/** Your own named lists, set from a gallery's Shelve menu. No `s`: all shelves; with `s`: one. */
function Shelves() {
  const { s } = Route.useSearch();
  const shelves = useLiveQuery(async () => {
    const by = new Map<string, Mark[]>();
    for (const m of await db.marks.orderBy("updatedAt").reverse().toArray())
      for (const name of m.shelves) by.set(name, [...(by.get(name) ?? []), m]);
    return [...by].map(([name, items]): Shelf => ({
      name,
      items,
      updatedAt: items[0]?.updatedAt ?? 0,
    }));
  }, []);
  if (!shelves) return null;
  const cur = s ? shelves.find((x) => x.name === s) : undefined;
  return cur ? <ShelfView shelf={cur} /> : <Overview shelves={shelves} />;
}

function Overview({ shelves }: { shelves: Shelf[] }) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-6xl leading-none">Shelves</h1>
        {shelves.length > 0 && (
          <p className="font-meta text-sm text-muted-foreground">
            {shelves.length} {shelves.length > 1 ? "shelves" : "shelf"} ·{" "}
            {new Set(shelves.flatMap((x) => x.items.map((m) => m.id))).size} galleries
          </p>
        )}
      </header>
      {shelves.length ? (
        <ul className={gridClass}>
          {shelves.map((x) => (
            <li key={x.name}>
              <ShelfTile shelf={x} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No shelves yet">
          Open a gallery and use Shelve to start one: "Best of", "Reread", anything.
        </EmptyState>
      )}
    </div>
  );
}

/** Up to three covers fanned like a stack, the newest on top. */
function ShelfTile({ shelf }: { shelf: Shelf }) {
  const { coverBlur } = usePrefs();
  const covers = shelf.items.slice(0, 3).reverse();
  const turn = ["-rotate-6 -translate-x-3", "rotate-3 translate-x-2", "rotate-0"].slice(
    -covers.length,
  );
  return (
    <Link
      to="/shelves"
      search={{ s: shelf.name }}
      className="group flex flex-col gap-3 border-2 border-foreground bg-background p-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
    >
      <div className="relative grid aspect-[250/353] place-items-center overflow-hidden bg-muted">
        {covers.map((m, i) => (
          <img
            key={m.id}
            src={thumbUrl(m.item.thumbnail)}
            alt=""
            loading="lazy"
            className={cn(
              "absolute h-[82%] w-auto border-2 border-foreground object-cover shadow-[-3px_3px_0_var(--color-foreground)] transition-transform group-hover:scale-[1.03]",
              turn[i],
              blurClass(coverBlur),
            )}
          />
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-display text-2xl leading-none tracking-wide">
          {shelf.name}
        </span>
        <span className="shrink-0 font-meta text-xs text-muted-foreground">
          {shelf.items.length}
        </span>
      </div>
    </Link>
  );
}

function ShelfView({ shelf }: { shelf: Shelf }) {
  const navigate = Route.useNavigate();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(shelf.name);
  const n = shelf.items.length;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Button
          variant="link"
          className="self-start px-0"
          nativeButton={false}
          render={<Link to="/shelves" search={{}} />}
        >
          <ArrowLeftIcon /> All shelves
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-6xl leading-none">{shelf.name}</h1>
            <p className="mt-2 font-meta text-sm text-muted-foreground">
              {n} galler{n === 1 ? "y" : "ies"} · updated{" "}
              {new Date(shelf.updatedAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setRenaming(true)}>
              <PencilSimpleIcon /> Rename
            </Button>
            <Button variant="outline" onClick={() => setDeleting(true)}>
              <TrashIcon /> Delete shelf
            </Button>
          </div>
        </div>
      </header>

      <GalleryList
        own
        items={shelf.items.map((m) => m.item)}
        onRemove={(id) => {
          const m = shelf.items.find((x) => x.id === id);
          if (m) toggleShelf(m.item, shelf.name);
        }}
        removeLabel="Remove from shelf"
      />

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const to = name.trim().slice(0, 40);
              if (!to || to === shelf.name) return setRenaming(false);
              await renameShelf(shelf.name, to);
              setRenaming(false);
              navigate({ search: { s: to }, replace: true });
            }}
          >
            <DialogHeader>
              <DialogTitle>Rename shelf</DialogTitle>
              <DialogDescription>Using the name of another shelf merges the two.</DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Shelf name"
              maxLength={40}
            />
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={!name.trim()}>
                Rename
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{shelf.name}”?</DialogTitle>
            <DialogDescription>
              The {n} galler{n === 1 ? "y stays" : "ies stay"} in your library and keep their
              ratings; only the shelf goes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              variant="destructive"
              onClick={async () => {
                await deleteShelf(shelf.name);
                setDeleting(false);
                navigate({ search: {}, replace: true });
              }}
            >
              Delete shelf
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
