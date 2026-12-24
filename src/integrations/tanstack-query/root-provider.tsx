import { QueryClient } from "@tanstack/react-query";

export function getContext() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Without this every loader prefetch refetches what's cached.
        staleTime: 5 * 60_000,
        // The default pauses every query while offline, and with them the galleries saved on this
        // device. "always" also turns off refetching on reconnect, which what failed still needs.
        networkMode: "always",
        refetchOnReconnect: true,
      },
    },
  });

  return {
    queryClient,
  };
}
export default function TanstackQueryProvider() {}
