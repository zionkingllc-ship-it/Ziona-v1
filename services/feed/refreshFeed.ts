import type { QueryClient } from "@tanstack/react-query";
import { fetchFollowingFeed, fetchForYouFeed } from "./feedServices";

export type FeedType = "forYou" | "following";

/** How long a feed may stay on screen before returning to it refreshes page 1. */
export const FEED_AUTO_REFRESH_MS = 60_000;

const FEED_QUERY_KEYS: Record<FeedType, string[]> = {
  forYou: ["forYouFeed"],
  following: ["followingFeed"],
};

/**
 * Pull-to-refresh / re-entry refresh.
 *
 * Refetching an infinite query (queryClient.refetchQueries) re-requests every
 * loaded page with its old cursor, so the feed keeps its stale page count and
 * never starts a fresh cursor chain. Instead fetch only page 1 and replace the
 * cached pages with it; the next scroll fetches page 2 from the new cursor.
 * If the request fails the existing pages are left untouched.
 */
export async function refreshFeed(queryClient: QueryClient, feedType: FeedType) {
  const queryKey = FEED_QUERY_KEYS[feedType];

  await queryClient.cancelQueries({ queryKey });

  const firstPage = await (feedType === "forYou" ? fetchForYouFeed : fetchFollowingFeed)({
    pageParam: undefined,
  });

  queryClient.setQueryData(queryKey, { pages: [firstPage], pageParams: [undefined] });

  return firstPage;
}
