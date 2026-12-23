import { useLiveQuery } from "dexie-react-hooks";
import {
  BookmarkSimpleIcon,
  CaretDownIcon,
  CheckIcon,
  DownloadSimpleIcon,
  FilePdfIcon,
  FileZipIcon,
  HeartIcon,
  TrashIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react";
import { db } from "@/lib/db";
import { exportCbz, exportPdf } from "@/lib/export";
import { useJob, type Job } from "@/lib/jobs";
import { toggleFav, toggleLater } from "@/lib/lists";
import { removeOffline, saveOffline } from "@/lib/offline";
import type { Gallery, ListItem } from "@/lib/nh-schema";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useSakuga } from "./sakuga";
import { pop } from "./sfx";

export const useIsFav = (id: number) =>
  useLiveQuery(async () => !!(await db.favorites.get(id)), [id], false);
export const useIsLater = (id: number) =>
  useLiveQuery(async () => !!(await db.later.get(id)), [id], false);
export const useIsOffline = (id: number) =>
  useLiveQuery(async () => (await db.later.get(id))?.offline === 1, [id], false);

/** Round pink-press toggle used on cards; `cta` renders the labelled variant for the gallery page. */
function Toggle({
  on,
  onIcon,
  offIcon,
  label,
  onLabel,
  cta,
  onClick,
}: {
  on: boolean;
  onIcon: React.ReactNode;
  offIcon: React.ReactNode;
  label: string;
  onLabel: string;
  cta?: boolean;
  onClick: (e: HTMLElement) => void;
}) {
  useSakuga("button");
  return (
    <sakuga-button
      variant={cta ? undefined : "secondary"}
      className={cn(
        "[&::part(button)]:inline-flex [&::part(button)]:items-center [&::part(button)]:gap-2",
        cta
          ? "[&::part(button)]:h-11 [&::part(button)]:px-5"
          : "[&::part(button)]:size-7 [&::part(button)]:justify-center [&::part(button)]:p-0 [&_svg]:size-4",
        cta && !on && "[&::part(button)]:bg-primary",
        !cta && on && "[&::part(button)]:bg-secondary",
      )}
      onClick={(e) => onClick(e.currentTarget)}
    >
      {on ? onIcon : offIcon}
      {cta ? on ? onLabel : label : <span className="sr-only">{on ? onLabel : label}</span>}
    </sakuga-button>
  );
}

export function FavButton({ item, title, cta }: { item: ListItem; title: string; cta?: boolean }) {
  const on = useIsFav(item.id);
  return (
    <Toggle
      on={on}
      cta={cta}
      onIcon={<HeartIcon weight="fill" />}
      offIcon={<HeartIcon />}
      label={cta ? "Favorite" : `Favorite ${title}`}
      onLabel={cta ? "Favorited" : `Unfavorite ${title}`}
      onClick={(el) => {
        pop(on ? "byun" : "kiraan", el, !on);
        toggleFav(item, title);
      }}
    />
  );
}

export function LaterButton({
  item,
  title,
  cta,
}: {
  item: ListItem;
  title: string;
  cta?: boolean;
}) {
  const on = useIsLater(item.id);
  return (
    <Toggle
      on={on}
      cta={cta}
      onIcon={<BookmarkSimpleIcon weight="fill" />}
      offIcon={<BookmarkSimpleIcon />}
      label={cta ? "Read later" : `Save ${title} for later`}
      onLabel={cta ? "In read later" : `Remove ${title} from read later`}
      onClick={(el) => {
        pop(on ? "byun" : "shun", el, !on);
        toggleLater(item, title);
      }}
    />
  );
}

const pct = (j: Job) => (j.total ? `${Math.round((j.done / j.total) * 100)}%` : "…");
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Offline copy, PDF or CBZ. Progress comes from the job store, so it shows again after leaving the page. */
export function DownloadMenu({ g, item, title }: { g: Gallery; item: ListItem; title: string }) {
  const offline = useIsOffline(item.id);
  const saving = useJob(`offline:${g.id}`);
  const pdf = useJob(`pdf:${g.id}`);
  const run = (label: string, work: () => Promise<unknown>, ok?: string) =>
    work().then(
      () => ok && toast.add({ type: "success", title: ok, description: title }),
      (e) => toast.add({ type: "error", title: `${label} failed`, description: errorText(e) }),
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className="h-11 px-4" />}>
        {saving || pdf ? <Spinner /> : offline ? <CheckIcon /> : <DownloadSimpleIcon />}
        {saving
          ? `Offline ${pct(saving)}`
          : pdf
            ? `PDF ${pct(pdf)}`
            : offline
              ? "Offline ✓"
              : "Download"}
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {offline ? (
          <DropdownMenuItem
            onClick={() =>
              run("Removing", () => removeOffline(item.id)).then(() =>
                toast.add({ title: "Removed offline copy", description: title }),
              )
            }
          >
            <TrashIcon /> Remove offline copy
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={!!saving}
            onClick={() => run("Saving offline", () => saveOffline(g.id), "Ready offline")}
          >
            <WifiSlashIcon /> Save for offline reading
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!!pdf}
          onClick={() => run("PDF", () => exportPdf(g), "PDF saved")}
        >
          <FilePdfIcon /> Save as PDF
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => run("CBZ", () => exportCbz(g.id))}>
          <FileZipIcon /> Save as CBZ
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
