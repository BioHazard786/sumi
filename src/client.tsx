import { StartClient } from "@tanstack/react-start/client";
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { ensureServers } from "./lib/img";
import { cdnFn } from "./server/nh";

// Pages build image URLs from the CDN server list, so a first visit waits for it here (later visits
// start at once from the saved list). Not inside a component: a pause while React takes over the
// server's HTML makes it report a mismatch and render the page again.
// After 5 s the app starts anyway: a stuck nhentai must not hold up your own lists.
const late = new Promise((resolve) => setTimeout(resolve, 5000));
void Promise.race([ensureServers(() => cdnFn()), late]).then(() =>
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
    );
  }),
);
