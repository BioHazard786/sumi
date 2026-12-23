import { Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { PlusIcon, StackIcon } from "@phosphor-icons/react";
import { useState } from "react";
import {
  createCollection,
  editEntries,
  MAX_NAME,
  place,
  ROLE_LIST,
  ROLES,
} from "@/lib/collections";
import { db, type Entry, type Role } from "@/lib/db";
import { itemTitle, type ListItem } from "@/lib/nh-schema";
import { usePrefs } from "@/lib/settings";
import { GalleryRow } from "./versions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export const useCollections = () =>
  useLiveQuery(() => db.collections.orderBy("updatedAt").reverse().toArray(), []);

/**
 * Puts a gallery in a collection as a prequel, sequel and so on. A new collection starts with what
 * Sumi already found: the `series`, and other `versions` as alternates.
 */
export function CollectButton({
  item,
  series,
  versions,
}: {
  item: ListItem;
  series: readonly ListItem[];
  versions: readonly ListItem[];
}) {
  const { titleLang } = usePrefs();
  const navigate = useNavigate();
  const all = useCollections() ?? [];
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<Role>("main");
  const [name, setName] = useState("");
  const found = series.length + versions.length;
  const done = (id: string, title: string) => {
    setOpen(false);
    setName("");
    toast.add({
      title: "Added to collection",
      description: title,
      actionProps: {
        children: "Open",
        onClick: () => void navigate({ to: "/collections", search: { c: id } }),
      },
    });
  };
  return (
    <>
      <Button variant="outline" className="h-11 px-4" onClick={() => setOpen(true)}>
        <StackIcon /> Collect
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add to a collection</DialogTitle>
            <DialogDescription>
              Link galleries that belong together, in the order to read them.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <p className="font-comic text-base tracking-wide">This gallery is the</p>
            <ToggleGroup
              variant="outline"
              spacing={1}
              aria-label="Role"
              className="flex-wrap"
              value={[role]}
              onValueChange={([v]) => v && setRole(v as Role)}
            >
              {ROLE_LIST.map((r) => (
                <ToggleGroupItem key={r} value={r}>
                  {ROLES[r]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {all.length > 0 && (
            <ul
              className="flex max-h-56 flex-col gap-1 overflow-y-auto"
              aria-label="Your collections"
            >
              {all.map((c) => {
                const mine = c.entries.find((e) => e.item.id === item.id);
                return (
                  <li key={c.id}>
                    <Button
                      variant="outline"
                      className="h-11 w-full justify-between"
                      onClick={async () => {
                        const ok = await editEntries(c.id, (l) =>
                          // Already in: only its role changes, not the order you gave it.
                          l.some((e) => e.item.id === item.id)
                            ? l.map((e) => (e.item.id === item.id ? { ...e, role } : e))
                            : place(l, { item, role }),
                        );
                        if (ok) done(c.id, c.name);
                      }}
                    >
                      <span className="truncate">{c.name}</span>
                      <span className="shrink-0 font-meta text-xs text-muted-foreground">
                        {mine ? `In as ${ROLES[mine.role].toLowerCase()}` : c.entries.length}
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <form
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const title = name.trim() || itemTitle(item, titleLang).slice(0, MAX_NAME);
              const start: Entry[] = (series.length ? series : [item]).map((i) => ({
                item: i,
                role: i.id === item.id ? role : "main",
              }));
              const id = await createCollection(title, [
                ...start,
                ...versions.map((i): Entry => ({ item: i, role: "alternate" })),
              ]);
              done(id, title);
            }}
          >
            <div className="flex gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={itemTitle(item, titleLang)}
                aria-label="New collection name"
                maxLength={MAX_NAME}
                className="h-11 border-foreground"
              />
              <Button type="submit" className="h-11">
                <PlusIcon /> New
              </Button>
            </div>
            {found > 0 && (
              <p className="font-meta text-xs text-muted-foreground">
                A new collection starts with the parts and versions Sumi found.
              </p>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** On a gallery's page: every collection it is in, as a reading list. */
export function InCollections({ id }: { id: number }) {
  const all = useCollections();
  return (all ?? [])
    .filter((c) => c.entries.some((e) => e.item.id === id))
    .map((c) => (
      <section key={c.id}>
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-4xl leading-none">{c.name}</h2>
          <Button
            variant="link"
            nativeButton={false}
            render={<Link to="/collections" search={{ c: c.id }} />}
          >
            Edit or share
          </Button>
        </div>
        <ol className="flex flex-col gap-2">
          {c.entries.map((e) => (
            <li key={e.item.id}>
              <GalleryRow item={e.item} label={ROLES[e.role]} current={e.item.id === id} />
            </li>
          ))}
        </ol>
      </section>
    ));
}
