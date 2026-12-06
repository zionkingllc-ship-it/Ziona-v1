import { QueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

/* =========================
   QUERY CLIENT
========================= */

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: attempt =>
        Math.min(1000 * 2 ** attempt, 30000),
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,

      staleTime: 1000 * 60 * 60 * 24, // 24h
      // Keep in-memory retention bounded. With a 24h gcTime every query ever
      // visited (feed pages, profiles, comments, notifications, ...) stayed in
      // memory for the whole session, so memory and the persisted payload kept
      // growing the longer the app was used. 30 min still makes going back to a
      // recent screen instant.
      gcTime: 1000 * 60 * 30, // 30m
    },
  },
});

/* =========================
   PERSISTENCE
========================= */

// Only small, bounded queries belong on disk. Infinite lists (feeds,
// comments, notifications, discover, ...) grow without limit, which made every
// cache write serialize a huge payload and slowed startup hydration.
const PERSISTED_QUERY_KEYS = new Set([
  "userProfile",
  "unreadNotificationCount",
  "notificationPreferences",
  "bookmarkFolders",
]);

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
});

/* =========================
   ENABLE PERSISTENCE
========================= */

persistQueryClient({
  queryClient,
  persister: asyncStoragePersister,
  maxAge: 1000 * 60 * 60 * 24,
  // Bumped so the previous oversized cache is discarded on next launch.
  buster: "v5",
  dehydrateOptions: {
    shouldDehydrateQuery: (query) =>
      query.state.status === "success" &&
      PERSISTED_QUERY_KEYS.has(String(query.queryKey[0])),
  },
});

// Force-clear any malformed notification data that may have survived
// hydration (old regular-query format clashes with infinite-query shape)
queryClient.removeQueries({ queryKey: ["notifications"] });
