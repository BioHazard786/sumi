import { useLiveQuery } from "dexie-react-hooks";
import { useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { db } from "@/lib/db";
import { link, parseCode, syncAvailable, syncNow, unlink } from "@/lib/sync";

/** Settings: links this device to the others, or shows the link to use on them. */
export function SyncDevices() {
  const { hash } = useLocation();
  // null once read and off; undefined while reading.
  const state = useLiveQuery(async () => (await db.sync.get("main")) ?? null, []);
  // A sync link only fills the field. Linking takes a press: someone else's link would hand them this library.
  const [text, setText] = useState(() => parseCode(`#${hash}`) ?? "");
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
  if (state === undefined) return null;

  if (state) {
    const url = `${location.origin}/settings#sync=${state.code}`;
    return (
      <div className="flex flex-col gap-2">
        <Input
          readOnly
          aria-label="Sync link"
          value={url}
          onFocus={(e) => e.target.select()}
          className="border-foreground"
        />
        <p className="font-meta text-xs text-muted-foreground">
          Open this link on your other device, or paste it into Settings in the installed app.
          Anyone who has it can read and change your library.
        </p>
        <p role="status" className="font-meta text-sm">
          {state.error ??
            (state.lastAt ? `Synced ${new Date(state.lastAt).toLocaleString()}` : "Syncing…")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(url);
                toast.add({ title: "Sync link copied" });
              })
            }
          >
            Copy link
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => run(syncNow)}>
            Sync now
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => run(unlink)}>
            Stop on this device
          </Button>
        </div>
      </div>
    );
  }

  const code = parseCode(text);
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        className="self-start"
        disabled={busy}
        onClick={() => run(() => link())}
      >
        Start syncing
      </Button>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code) void run(() => link(code));
        }}
      >
        <Input
          aria-label="Sync link from your other device"
          autoComplete="off"
          placeholder="Or paste the link from your other device"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="border-foreground"
        />
        <Button type="submit" variant="outline" disabled={busy || !code}>
          Link this device
        </Button>
      </form>
    </div>
  );
}
