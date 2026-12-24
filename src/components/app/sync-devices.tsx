import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { db } from "@/lib/db";
import { configQuery } from "@/lib/queries";
import {
  isCode,
  link,
  offerCode,
  sharedCode,
  syncAvailable,
  syncNow,
  takeCode,
  unlink,
} from "@/lib/sync";

/** Settings: sync status, and linking by code where no password does it. */
export function SyncDevices() {
  // null once read and off; undefined while reading.
  const state = useLiveQuery(async () => (await db.sync.get("main")) ?? null, []);
  const config = useQuery(configQuery);
  const [text, setText] = useState("");
  const [offer, setOffer] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast.add({
        type: "error",
        title: "Sync failed",
        description: e instanceof Error ? e.message : String(e),
      });
    }
    setBusy(false);
  };

  if (!syncAvailable())
    return <p className="font-meta text-sm">Sync needs Sumi to be opened over HTTPS.</p>;
  if (state === undefined || config.isPending) return null;
  const locked = config.data?.locked;

  return (
    <div className="flex flex-col items-start gap-3">
      {state && (
        <p role="status" className="font-meta text-sm">
          {state.error ??
            (state.lastAt ? `Synced ${new Date(state.lastAt).toLocaleString()}` : "Syncing…")}
        </p>
      )}
      {locked && (
        <p className="font-meta text-xs text-muted-foreground">
          {state
            ? "Every device that enters this Sumi's password shares this library."
            : "Sync is off here. Turning it on merges this library with the one shared by every device that has the password."}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {locked && !state && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => run(async () => link((await sharedCode()) ?? undefined))}
          >
            Start syncing
          </Button>
        )}
        {!locked && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => run(async () => setOffer(await offerCode()))}
          >
            Add a device
          </Button>
        )}
        {state && (
          <>
            <Button variant="outline" disabled={busy} onClick={() => run(syncNow)}>
              Sync now
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setOffer("");
                void run(unlink);
              }}
            >
              Stop on this device
            </Button>
          </>
        )}
      </div>
      {!locked && state && offer && (
        <div role="status" className="border-2 border-foreground px-4 py-3">
          <p className="font-meta text-3xl font-bold tracking-widest">{offer}</p>
          <p className="font-meta text-xs text-muted-foreground">
            Type this in Settings on your other device. It works once, for ten minutes.
          </p>
        </div>
      )}
      {!locked && !state && (
        <form
          className="flex w-full flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (isCode(text)) void run(() => takeCode(text));
          }}
        >
          <Input
            aria-label="Code from your other device"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Code from your other device"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-w-48 flex-1 border-foreground"
          />
          <Button type="submit" variant="outline" disabled={busy || !isCode(text)}>
            Link this device
          </Button>
        </form>
      )}
    </div>
  );
}
