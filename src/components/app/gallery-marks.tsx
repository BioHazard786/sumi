import { Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import {
  BooksIcon,
  CaretDownIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ProhibitIcon,
  RssIcon,
} from "@phosphor-icons/react";
import { db } from "@/lib/db";
import { useJob, type Job } from "@/lib/jobs";
import { setRating, toggleBlacklist, toggleFollow, toggleShelf } from "@/lib/lists";
import type { ListItem, Tag } from "@/lib/nh-schema";
import { usePrefs } from "@/lib/settings";
import { cn, formatCount } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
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
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSakuga, useSakugaEvent } from "./sakuga";
import { pop } from "./sfx";

/** A tag on the gallery page: search it, follow it, or blacklist it. */
export function TagBadge({ tag }: { tag: Tag }) {
  const followed = useLiveQuery(() => db.follows.get(tag.id).then(Boolean), [tag.id], false);
  const { blacklist } = usePrefs();
  const banned = blacklist.some((t) => t.id === tag.id);
  const q = `${tag.type}:"${tag.name}"`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Badge
            variant="outline"
            render={<button type="button" />}
            className={cn("cursor-pointer", banned && "text-destructive line-through")}
          />
        }
      >
        {followed && <RssIcon weight="bold" className="text-primary" aria-label="Following" />}
        {tag.name} <span className="text-muted-foreground">{formatCount(tag.count)}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        <DropdownMenuItem render={<Link to="/search" search={{ q, sort: "popular" }} />}>
          <MagnifyingGlassIcon /> Search popular
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link to="/search" search={{ q, sort: "date" }} />}>
          <MagnifyingGlassIcon /> Search newest
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={(e) => {
            if (!followed) pop("don", e.currentTarget, true);
            toggleFollow(tag);
          }}
        >
          <RssIcon /> {followed ? "Unfollow" : "Follow new uploads"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            if (!banned) pop("zubaan", e.currentTarget);
            toggleBlacklist(tag);
          }}
        >
          <ProhibitIcon /> {banned ? "Remove from blacklist" : "Blacklist"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sakuga stars, 0 to 5; clicking the lit star again clears it. Five stars earns a キラァン. */
export function Rating({ item }: { item: ListItem }) {
  useSakuga("rating");
  const ref = useRef<HTMLElement>(null);
  const rating = useLiveQuery(() => db.marks.get(item.id).then((m) => m?.rating ?? 0), [item.id]);
  useSakugaEvent(ref, "change", () => {
    const v = Number((ref.current as HTMLElement & { value: number }).value);
    if (v === 5 && ref.current) pop("kiraan", ref.current, true);
    setRating(item, v);
  });
  // Synced through the attribute: it is read at upgrade and applied quietly after (no effects, no
  // change event). Setting `.value` before the script loads would shadow the element's setter.
  useEffect(() => {
    if (rating !== undefined) ref.current?.setAttribute("value", String(rating));
  }, [rating]);
  return <sakuga-rating ref={ref} label="Your rating" />;
}

/** Your own named shelves, beyond favorites and read later. */
export function ShelvesMenu({ item }: { item: ListItem }) {
  const all = useLiveQuery(() => db.marks.orderBy("shelves").uniqueKeys(), [], []) as string[];
  const mine = useLiveQuery(
    () => db.marks.get(item.id).then((m) => m?.shelves ?? []),
    [item.id],
    [] as string[],
  );
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const add = (shelf: string, el: Element) => {
    if (!mine.includes(shelf)) pop("pachin", el, true);
    toggleShelf(item, shelf);
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" className="h-11 px-4" />}>
          <BooksIcon />{" "}
          {mine.length ? `On ${mine.length} ${mine.length > 1 ? "shelves" : "shelf"}` : "Shelve"}
          <CaretDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {all.map((s) => (
            <DropdownMenuCheckboxItem
              key={s}
              checked={mine.includes(s)}
              onClick={(e) => add(s, e.currentTarget)}
            >
              {s}
            </DropdownMenuCheckboxItem>
          ))}
          {all.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onClick={() => setNaming(true)}>
            <PlusIcon /> New shelf…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim().slice(0, 40);
              if (!n) return;
              add(n, e.currentTarget);
              setName("");
              setNaming(false);
            }}
          >
            <DialogHeader>
              <DialogTitle>New shelf</DialogTitle>
              <DialogDescription>This gallery goes on it straight away.</DialogDescription>
            </DialogHeader>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Best of, Reread…"
              aria-label="Shelf name"
              maxLength={40}
            />
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={!name.trim()}>
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

type ProgressEl = HTMLElement & { set(n: number): void; reset(): void };

/**
 * Storm-cloud bar for an offline or PDF job, ending in ドン!. The job store drops a job when it
 * ends either way, so one that reached its last page counts as done; anything else just hides.
 * Always mounted (hidden when idle) so its event listener has an element to attach to.
 */
export function JobProgress({ jobKey, label }: { jobKey: string; label: string }) {
  useSakuga("progress");
  const job = useJob(jobKey);
  const ref = useRef<ProgressEl>(null);
  const last = useRef<Job | undefined>(undefined);
  const [show, setShow] = useState(false);
  useSakugaEvent(ref, "sakuga:done", () => setTimeout(() => setShow(false), 1500));
  useEffect(() => {
    const el = ref.current;
    if (job) {
      if (!last.current) el?.reset?.();
      last.current = job;
      setShow(true);
      if (job.total) el?.set?.(job.done / job.total);
    } else if (last.current) {
      const ok = last.current.total > 0 && last.current.done >= last.current.total;
      last.current = undefined;
      if (ok) el?.set?.(1);
      else setShow(false);
    }
  }, [job]);
  return <sakuga-progress ref={ref} hidden={!show} label={label} done-label="Done ✓" />;
}
