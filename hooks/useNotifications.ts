import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from "@/services/graphQL/queries/actions/notifications";
import type { NotificationsResponse } from "@/services/graphQL/queries/actions/notifications";
import type { NotificationCategory, NotificationItem } from "@/src/types/__generated__/graphql";
import { setBadgeCountAsync } from "expo-notifications";

async function syncBadgeCount() {
  try {
    const count = await getUnreadNotificationCount();
    await setBadgeCountAsync(count);
  } catch { console.warn("[useNotifications] syncBadgeCount failed"); }
}

export const NOTIFICATIONS_QUERY_KEY = ["notifications"];

// Rows carry their own timestamp, so the screen can always render newest-first
// even though the paged backend response is ordered unread-first. Undated rows
// sort last rather than jumping to the top.
export function sortNotificationsNewestFirst<T extends { createdAt?: string | null }>(
  items: T[],
): T[] {
  return [...items].sort((a, b) => {
    const at = a.createdAt ? new Date(a.createdAt).getTime() : NaN;
    const bt = b.createdAt ? new Date(b.createdAt).getTime() : NaN;
    if (Number.isNaN(at)) return Number.isNaN(bt) ? 0 : 1;
    if (Number.isNaN(bt)) return -1;
    return bt - at;
  });
}

// Read/delete updates rewrite every cached page in place instead of refetching,
// so a row does not appear to vanish when the server response is regrouped.
export function updateNotificationItems(
  queryClient: QueryClient,
  update: (item: NotificationItem) => NotificationItem | null,
) {
  queryClient.setQueriesData<InfiniteData<NotificationsResponse>>(
    { queryKey: NOTIFICATIONS_QUERY_KEY },
    (old) => old ? {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        items: page.items.map(update).filter((item): item is NotificationItem => item !== null),
      })),
    } : old,
  );
}

function snapshotNotificationQueries(queryClient: QueryClient) {
  return queryClient.getQueriesData<InfiniteData<NotificationsResponse>>({ queryKey: NOTIFICATIONS_QUERY_KEY });
}

function restoreNotificationQueries(
  queryClient: QueryClient,
  snapshot: [QueryKey, InfiniteData<NotificationsResponse> | undefined][],
) {
  for (const [key, data] of snapshot) queryClient.setQueryData(key, data);
}

export function useNotifications(limit: number = 20, category?: NotificationCategory) {
  return useInfiniteQuery({
    queryKey: ["notifications", limit, category],
    queryFn: ({ pageParam }) => getNotifications(limit, pageParam, category),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage?.hasMore ? lastPage.nextCursor : undefined,
    staleTime: 0,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ["unreadNotificationCount"],
    queryFn: getUnreadNotificationCount,
    refetchInterval: 30000,
  });
}

export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markNotificationAsRead,
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const previous = snapshotNotificationQueries(queryClient);
      updateNotificationItems(queryClient, (item) =>
        item.id === notificationId ? { ...item, isRead: true } : item,
      );
      return { previous };
    },
    onError: (_error, _notificationId, context) => {
      if (context) restoreNotificationQueries(queryClient, context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unreadNotificationCount"] });
      syncBadgeCount();
    },
  });
}

export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markAllNotificationsAsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const previous = snapshotNotificationQueries(queryClient);
      updateNotificationItems(queryClient, (item) => item.isRead ? item : { ...item, isRead: true });
      queryClient.setQueryData(["unreadNotificationCount"], 0);
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context) restoreNotificationQueries(queryClient, context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unreadNotificationCount"] });
      syncBadgeCount();
    },
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteNotification,
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const previous = snapshotNotificationQueries(queryClient);
      updateNotificationItems(queryClient, (item) => item.id === notificationId ? null : item);
      return { previous };
    },
    onError: (_error, _notificationId, context) => {
      if (context) restoreNotificationQueries(queryClient, context.previous);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unreadNotificationCount"] });
      syncBadgeCount();
    },
  });
}
