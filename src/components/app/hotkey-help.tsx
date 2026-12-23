import { useState } from "react";
import { useHotkey } from "@tanstack/react-hotkeys";
import { HOTKEY_HELP } from "@/lib/hotkeys";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function HotkeyHelp() {
  const [open, setOpen] = useState(false);
  useHotkey("?", () => setOpen((o) => !o));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-4xl">Keyboard shortcuts</DialogTitle>
          <DialogDescription>⌘ is Ctrl on Windows and Linux.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 sm:grid-cols-2">
          {HOTKEY_HELP.map((g) => (
            <section key={g.group}>
              <h3 className="mb-2 font-comic text-lg tracking-wide">{g.group}</h3>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-sm">
                {g.keys.map(([k, label]) => (
                  <div key={k + label} className="contents">
                    <dt>
                      <kbd className="rounded-sm border border-foreground bg-muted px-1.5 font-meta text-xs">
                        {k}
                      </kbd>
                    </dt>
                    <dd className="text-muted-foreground">{label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
