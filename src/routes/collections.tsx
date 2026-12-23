import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQueries, useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  BookOpenIcon,
  CopyIcon,
  PlusIcon,
  ShareNetworkIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import {
  createCollection,
  decode,
  deleteCollection,
  editEntries,
  encode,
  galleryRef,
  MAX_NAME,
  move,
  place,
  ROLE_LIST,
  ROLES,
} from "@/lib/collections";
import { db, isFinished, type Collection, type Role } from "@/lib/db";
import { thumbUrl } from "@/lib/img";
import { matcher } from "@/lib/library";
import { itemTitle, toListItem, type ListItem } from "@/lib/nh-schema";
import { galleryQuery, searchQuery, uploadsQuery } from "@/lib/queries";
import { blurClass, usePrefs } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { groupWorks } from "@/lib/works";
import { useCollections } from "@/components/app/collections";
import { EmptyState, useWorkProgress } from "@/components/app/gallery-grid";
import { GalleryRow } from "@/components/app/versions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/collections")({
  validateSearch: z.object({ c: z.string().optional().catch(undefined) }),
  component: Collections,
});

/** Galleries you've linked yourself, in reading order. With `c`, one of them. */
function Collections() {
  const { c } = Route.useSearch();
  const all = useCollections();
  if (!all) return null;
  const cur = all.find((x) => x.id === c);
  return cur ? <Detail key={cur.id} c={cur} /> : <Overview all={all} />;
}

function Overview({ all }: { all: readonly Collection[] }) {
  const navigate = Route.useNavigate();
  const [text, setText] = useState("");
  const { coverBlur } = usePrefs();
  const link = decode(text);
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-6xl leading-none">Collections</h1>
        <p className="max-w-prose font-meta text-sm text-muted-foreground">
          Link prequels, sequels, side stories and alternate versions yourself, read them in order,
          and share the list with a link.
        </p>
      </header>
      <form
        className="flex max-w-2xl gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (link) return navigate({ to: "/shared", hash: text.trim().replace(/^[^#]*#/, "") });
          if (!text.trim()) return;
          navigate({ search: { c: await createCollection(text, []) } });
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Name a new one, or paste a shared link"
          aria-label="New collection name, or a shared link"
          className="h-11 border-foreground"
        />
        <Button type="submit" className="h-11" disabled={!text.trim()}>
          {link ? "Open link" : "Create"}
        </Button>
      </form>
      {all.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {all.map((c) => (
            <li key={c.id}>
              <Link
                to="/collections"
                search={{ c: c.id }}
                className="group flex items-center gap-4 border-2 border-foreground p-3 hover:bg-muted"
              >
                <span className="flex h-20 w-28 shrink-0 gap-1">
                  {c.entries.slice(0, 2).map((e) => (
                    <span
                      key={e.item.id}
                      className="flex-1 overflow-hidden border border-foreground bg-muted"
                    >
                      <img
                        src={thumbUrl(e.item.thumbnail)}
                        alt=""
                        loading="lazy"
                        className={cn("size-full object-cover", blurClass(coverBlur))}
                      />
                    </span>
                  ))}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 font-display text-2xl leading-none">{c.name}</span>
                  <span className="font-meta text-xs text-muted-foreground">
                    {c.entries.length} {c.entries.length === 1 ? "gallery" : "galleries"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No collections yet">
          Create one above, or press Collect on a gallery's page.
        </EmptyState>
      )}
    </div>
  );
}

function Detail({ c }: { c: Collection }) {
  const navigate = Route.useNavigate();
  const progressOf = useWorkProgress();
  const [name, setName] = useState(c.name);
  const [sharing, setSharing] = useState(false);
  const next = c.entries.find(
    (e) => e.role !== "alternate" && !progressOf(e.item).some(isFinished),
  );
  const page = next && progressOf(next.item).find((p) => p.id === next.item.id)?.page;
  const saveName = () => {
    const to = name.trim();
    if (!to) setName(c.name);
    else if (to !== c.name) db.collections.update(c.id, { name: to, updatedAt: Date.now() });
  };
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Button
          variant="link"
          className="self-start px-0"
          nativeButton={false}
          render={<Link to="/collections" search={{}} />}
        >
          <ArrowLeftIcon /> All collections
        </Button>
        <h1 className="sr-only">{c.name}</h1>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          maxLength={MAX_NAME}
          aria-label="Collection name"
          title="Tap to rename"
          className="h-auto border-0 border-b-2 border-foreground px-0 font-display text-4xl leading-none md:text-5xl"
        />
        <div className="flex flex-wrap gap-2">
          {next && (
            <Button
              variant="comic"
              className="h-11 px-5"
              nativeButton={false}
              render={
                <Link to="/g/$id/read" params={{ id: next.item.id }} search={{ p: page ?? 1 }} />
              }
            >
              <BookOpenIcon /> {page || next !== c.entries[0] ? "Continue" : "Read in order"}
            </Button>
          )}
          <Button
            variant="outline"
            className="h-11"
            disabled={!c.entries.length}
            onClick={() => setSharing(true)}
          >
            <ShareNetworkIcon /> Share
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => {
              navigate({ search: {}, replace: true });
              deleteCollection(c);
            }}
          >
            <TrashIcon /> Delete
          </Button>
        </div>
      </header>

      <ol className="flex flex-col gap-3" aria-label="Reading order">
        {c.entries.map((e, n) => (
          <li key={e.item.id} className="flex flex-col">
            <GalleryRow item={e.item} label={`${n + 1}. ${ROLES[e.role]}`} />
            <div className="flex items-center gap-1 border-2 border-t-0 border-foreground p-1">
              <Select
                items={ROLES}
                value={e.role}
                onValueChange={(v) =>
                  v &&
                  editEntries(c.id, (l) =>
                    l.map((x) => (x.item.id === e.item.id ? { ...x, role: v as Role } : x)),
                  )
                }
              >
                <SelectTrigger aria-label="Role" className="mr-auto data-[size=default]:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_LIST.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLES[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {(
                [
                  [-1, "Move up", ArrowUpIcon, n === 0],
                  [1, "Move down", ArrowDownIcon, n === c.entries.length - 1],
                ] as const
              ).map(([by, label, Icon, off]) => (
                <Button
                  key={label}
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={label}
                  disabled={off}
                  onClick={() =>
                    editEntries(c.id, (l) =>
                      move(
                        l,
                        l.findIndex((x) => x.item.id === e.item.id),
                        by,
                      ),
                    )
                  }
                >
                  <Icon />
                </Button>
              ))}
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label="Remove from collection"
                onClick={() => editEntries(c.id, (l) => l.filter((x) => x.item.id !== e.item.id))}
              >
                <XIcon />
              </Button>
            </div>
          </li>
        ))}
      </ol>

      <AddGallery c={c} />
      <ShareDialog c={c} open={sharing} onOpenChange={setSharing} />
    </div>
  );
}

/** By number or link, or by title: first the uploads of artists already in here, then all of nhentai. */
function AddGallery({ c }: { c: Collection }) {
  const { titleLang, preferLang } = usePrefs();
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [role, setRole] = useState<Role>("sequel");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const ref = galleryRef(text);

  const tagIds = [...new Set(c.entries.flatMap((e) => e.item.tag_ids))];
  const makers = useLiveQuery(
    async () => (await db.tags.bulkGet(tagIds)).filter((t) => t?.type === "artist").slice(0, 2),
    [tagIds.join()],
    [],
  );
  const uploads = useQueries({ queries: makers.map((t) => uploadsQuery(t!.id)) });
  const search = useInfiniteQuery({
    ...searchQuery({ q: term, sort: "popular" }),
    enabled: term.length > 1 && !galleryRef(term),
  });

  const have = new Set(c.entries.map((e) => e.item.id));
  const match = useMemo(() => matcher(term, new Map()), [term]);
  const near = uploads.flatMap((u) => u.data ?? []).filter(match);
  const options = ref
    ? []
    : groupWorks(
        [...near, ...(term.length > 1 ? (search.data?.pages[0]?.result ?? []) : [])].filter(
          (i, n, l) => !have.has(i.id) && l.findIndex((x) => x.id === i.id) === n,
        ),
        preferLang,
      ).slice(0, 8);

  const add = async (item: ListItem) => {
    if (await editEntries(c.id, (l) => place(l, { item, role }))) setText("");
  };
  const addRef = async () => {
    if (!ref || busy) return;
    if (have.has(ref)) return void toast.add({ title: `#${ref} is already in here` });
    setBusy(true);
    try {
      await add(toListItem(await client.fetchQuery(galleryQuery(ref))));
    } catch (e) {
      toast.add({
        type: "error",
        title: `Couldn't add #${ref}`,
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 border-2 border-foreground p-4">
      <h2 className="font-display text-3xl leading-none">Add a gallery</h2>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addRef();
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Title, number or link"
          aria-label="Gallery title, number or link"
          className="h-11 min-w-48 flex-1 border-foreground"
        />
        <Select items={ROLES} value={role} onValueChange={(v) => v && setRole(v as Role)}>
          <SelectTrigger aria-label="Add as" className="data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLE_LIST.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLES[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {ref && (
          <Button type="submit" className="h-11" disabled={busy}>
            {busy ? <Spinner /> : <PlusIcon />} Add #{ref}
          </Button>
        )}
      </form>
      {options.length > 0 && (
        <>
          <p className="font-meta text-xs text-muted-foreground">
            {term ? "Matches" : "By the same artist"}
          </p>
          <ul className="flex flex-col gap-1">
            {options.map(({ item }) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => add(item)}
                  aria-label={`Add ${itemTitle(item, titleLang)}`}
                  className="flex min-h-11 w-full items-center gap-3 border border-foreground p-1.5 text-left hover:bg-muted"
                >
                  <Thumb item={item} />
                  <span className="line-clamp-2 min-w-0 flex-1 font-display text-lg leading-none">
                    {itemTitle(item, titleLang)}
                  </span>
                  <span className="font-meta text-xs text-muted-foreground">{item.num_pages}p</span>
                  <PlusIcon className="size-5 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {term.length > 1 && !ref && !options.length && !search.isFetching && (
        <p className="font-meta text-xs text-muted-foreground">
          {search.isError ? "nhentai didn't answer; try again in a bit." : "No matches."}
        </p>
      )}
    </section>
  );
}

function Thumb({ item }: { item: ListItem }) {
  const { coverBlur } = usePrefs();
  return (
    <span className="group h-12 w-9 shrink-0 overflow-hidden border border-foreground bg-muted">
      <img
        src={thumbUrl(item.thumbnail)}
        alt=""
        loading="lazy"
        className={cn("size-full object-cover", blurClass(coverBlur))}
      />
    </span>
  );
}

function ShareDialog({
  c,
  open,
  onOpenChange,
}: {
  c: Collection;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const url = `${location.origin}/shared#${encode(c)}`;
  const copy = async (el: HTMLInputElement | null) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.add({ type: "success", title: "Link copied" });
    } catch {
      // Plain http has no clipboard: leave it selected, ready to copy by hand.
      el?.select();
      toast.add({ title: "Link selected; copy it from the box" });
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share “{c.name}”</DialogTitle>
          <DialogDescription>
            The link holds the name, the galleries and their order; nothing else about you. Later
            changes here don't reach people who already have it.
          </DialogDescription>
        </DialogHeader>
        <Input
          id="share-link"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Share link"
          className="h-11 border-foreground font-meta text-xs"
        />
        <div className="flex gap-2">
          <Button
            className="h-11 flex-1"
            onClick={() => copy(document.querySelector<HTMLInputElement>("#share-link"))}
          >
            <CopyIcon /> Copy link
          </Button>
          {"share" in navigator && (
            <Button
              variant="outline"
              className="h-11 flex-1"
              // Rejects when the share sheet is closed without picking anything.
              onClick={() => navigator.share({ title: c.name, url }).catch(() => {})}
            >
              <ShareNetworkIcon /> Send
            </Button>
          )}
        </div>
        <p className="font-meta text-xs text-muted-foreground">
          If they run their own Sumi, they can paste it on their Collections page.
        </p>
      </DialogContent>
    </Dialog>
  );
}
