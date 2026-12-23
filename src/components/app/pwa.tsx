import { useEffect } from "react";
import { toast } from "@/components/ui/toast";

/** Registers the service worker (production only) and offers a reload when a new version waits. */
export function PwaUpdater() {
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    const offer = (worker: ServiceWorker) =>
      toast.add({
        title: "New version ready",
        description: "Reload to update Sumi.",
        timeout: 0,
        actionProps: {
          children: "Reload",
          onClick: () => {
            navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {
              once: true,
            });
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      // A worker already waiting means a previous visit fetched an update the user hasn't accepted yet.
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) offer(w);
        });
      });
    });
  }, []);
  return null;
}
