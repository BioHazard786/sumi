import { QueryClient } from "@tanstack/react-query";

export function getContext() {
  const queryClient = new QueryClient({
    // AniList data changes slowly; without this every loader prefetch refetches what's cached.
    defaultOptions: { queries: { staleTime: 5 * 60_000 } },
  });

  return {
    queryClient,
  };
}
export default function TanstackQueryProvider() {}
