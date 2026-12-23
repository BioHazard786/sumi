import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { FloppyDiskIcon } from "@phosphor-icons/react";
import { createCollection, decode, ROLES, type Shared } from "@/lib/collections";
import { toListItem } from "@/lib/nh-schema";
import { sharedGalleryQuery } from "@/lib/queries";
import { EmptyState } from "@/components/app/gallery-grid";
import { GalleryRow } from "@/components/app/versions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";

export const Route = createFileRoute("/shared")({ component: SharedPage });

/** A collection someone sent: everything about it is in the link, after the #. */
function SharedPage() {
  const hash = useRouterState({ select: (s) => s.location.hash });
  const shared = decode(hash);
  if (!shared)
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-display text-6xl leading-none">Shared collection</h1>
        <EmptyState title="This link doesn't work">
          Part of it may be missing. Ask for it again, and copy all of it.
        </EmptyState>
        <Button
          variant="comic"
          className="self-center"
          nativeButton={false}
          render={<Link to="/collections" search={{}} />}
        >
          Your collections
        </Button>
      </div>
    );
  return <Preview key={hash} shared={shared} />;
}

function Preview({ shared }: { shared: Shared }) {
  const navigate = Route.useNavigate();
  const rows = useQueries({ queries: shared.entries.map((e) => sharedGalleryQuery(e.id)) });
  const loaded = rows.flatMap((r, i) =>
    r.data ? { item: toListItem(r.data), role: shared.entries[i]!.role } : [],
  );
  const failed = rows.filter((r) => r.isError).length;
  const waiting = rows.length - loaded.length - failed;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <p className="self-start bg-primary px-2 font-comic text-sm text-primary-foreground">
          Shared with you
        </p>
        <h1 className="font-display text-5xl leading-none break-words">{shared.name}</h1>
        <p role="status" className="font-meta text-sm text-muted-foreground">
          {waiting
            ? `Loading ${loaded.length} of ${rows.length}…`
            : `${loaded.length} ${loaded.length === 1 ? "gallery" : "galleries"}`}
          {failed > 0 && ` · ${failed} couldn't be loaded`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="comic"
            className="h-11 px-5"
            disabled={waiting > 0 || !loaded.length}
            onClick={async () => {
              const id = await createCollection(shared.name, loaded);
              toast.add({ type: "success", title: "Saved to your collections" });
              navigate({ to: "/collections", search: { c: id } });
            }}
          >
            <FloppyDiskIcon /> Save to my collections
          </Button>
          {failed > 0 && (
            <Button
              variant="outline"
              className="h-11"
              onClick={() => rows.forEach((r) => r.isError && r.refetch())}
            >
              Try again
            </Button>
          )}
        </div>
      </header>
      <ol className="flex flex-col gap-2">
        {shared.entries.map((e, i) => {
          const r = rows[i]!;
          return (
            <li key={e.id}>
              {r.data ? (
                <GalleryRow item={toListItem(r.data)} label={`${i + 1}. ${ROLES[e.role]}`} />
              ) : r.isError ? (
                <p className="border-2 border-foreground p-3 font-meta text-sm">
                  #{e.id} couldn't be loaded: {r.error.message}
                </p>
              ) : (
                <Skeleton className="h-20 w-full" />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
