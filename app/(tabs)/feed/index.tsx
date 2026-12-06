import FeedHeader from "@/components/feedHeader";
import { PostCard } from "@/components/post/PostCard";
import { PostViewerEngine } from "@/components/post/PostViewerEngine";
import FollowSuggestions from "@/components/following/FollowingSuggestions";
import SuccessModal from "@/components/ui/modals/successModal";
import colors from "@/constants/colors";
import { PROMOTED_CIRCLE_BATCH_SIZE, PROMOTED_CIRCLE_INTERVAL } from "@/constants/promotedContent";
import { preloadPostMedia } from "@/helpers/preloadMedia";
import { useFollowingFeed, useForYouFeed } from "@/hooks/useFeed";
import { useAllCircles } from "@/hooks/useCircles";
import { useUnreadCount } from "@/hooks/useNotifications";
import { FeedItem, FeedPost } from "@/types/feedTypes";
import { normalizePost } from "@/utils/feed/normalizePost";
import { getNetworkModalCopy } from "@/utils/network/getNetworkModalCopy";
import { FEED_AUTO_REFRESH_MS, refreshFeed } from "@/services/feed/refreshFeed";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import { InfiniteData, useQueryClient } from "@tanstack/react-query";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  StyleSheet,
  Text,
  ViewToken,
} from "react-native";
import { View } from "tamagui";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/useAuthStore";
import { usePostActionsStore } from "@/store/usePostActionStore";
import { onAppEvent } from "@/src/data/eventBus";
import { useAppTrackingTransparency } from "@/hooks/useAppTrackingTransparency";

/** For You is rebuilt from scratch only after the app has been away this long. */
const FRESH_FOR_YOU_AFTER_MS = 5 * 60 * 1000;

export default function Feed() {
  const tabBarHeight = useBottomTabBarHeight();
  const flatListRef = useRef<FlatList<FeedPost>>(null);
  const queryClient = useQueryClient();

  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [feedType, setFeedType] = useState<"forYou" | "following">("forYou");
  const [containerHeight, setContainerHeight] = useState(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [pausedPostId, setPausedPostId] = useState<string | null>(null);
  const followedUsers = usePostActionsStore((s) => s.followedUsers);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<"warning" | "failed">("warning");
  const [modalTitle, setModalTitle] = useState("");
  const [modalMessage, setModalMessage] = useState("");

  const forYouQuery = useForYouFeed();
  const followingQuery = useFollowingFeed();
  const query = feedType === "forYou" ? forYouQuery : followingQuery;
  const isFocused = useIsFocused();

  // Latest query snapshot for focus/foreground refresh checks without making
  // those effects re-run every time data changes.
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  // When the app was last active, to decide whether returning after a long
  // absence should rebuild the For You feed.
  const backgroundedAtRef = useRef<number | null>(null);

  const refreshIfStale = useCallback(() => {
    // For You reloads only on pull-to-refresh, a 5+ minute background, or a
    // cold start, so switching tabs keeps the same line-up and position.
    if (feedType === "forYou") return;
    const current = queryRef.current;
    if (!current.data || current.isFetching) return;
    if (Date.now() - current.dataUpdatedAt < FEED_AUTO_REFRESH_MS) return;
    void refreshFeed(queryClient, feedType).catch(() => {});
  }, [feedType, queryClient]);

  /* -------- APP TRACKING TRANSPARENCY --------
   * Prompted once the user has actually seen feed content, not on first
   * launch, per Apple's guidance. */
  const [readyForTrackingPrompt, setReadyForTrackingPrompt] = useState(false);
  useEffect(() => {
    if (!forYouQuery.isSuccess) return;
    const timer = setTimeout(() => setReadyForTrackingPrompt(true), 2500);
    return () => clearTimeout(timer);
  }, [forYouQuery.isSuccess]);
  useAppTrackingTransparency(readyForTrackingPrompt);

  const [refreshingFeed, setRefreshingFeed] = useState(false);
  const { data: unreadCount } = useUnreadCount();
  const [scrollToTopSignal, setScrollToTopSignal] = useState(0);
  const [pendingScrollPostId, setPendingScrollPostId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let clearTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = onAppEvent("feed_scroll_to_top", (event) => {
      setScrollToTopSignal((prev) => prev + 1);
      const postId = event.data?.postId;
      if (typeof postId === "string" && postId) {
        setPendingScrollPostId(postId);
        if (clearTimer) clearTimeout(clearTimer);
        clearTimer = setTimeout(() => setPendingScrollPostId(null), 4000);
      }
    });
    return () => {
      if (clearTimer) clearTimeout(clearTimer);
      unsubscribe();
    };
  }, []);

  const onRefreshFeed = useCallback(async () => {
    setRefreshingFeed(true);
    try {
      // For You: the backend returns a different line-up on every cursor-less
      // load, so resetQueries drops every cached page and fetches one fresh
      // first page instead of re-downloading each page the user scrolled
      // through. Following keeps the manual page-1 swap of refreshFeed.
      if (feedType === "forYou") {
        await queryClient.resetQueries({ queryKey: ["forYouFeed"] });
      } else {
        await refreshFeed(queryClient, feedType);
      }
      setPromotedCirclesInitialized(false);
      setPromotedCirclesPool([]);
      setScrollToTopSignal((prev) => prev + 1);
    } catch (err) {
      console.error("Feed refresh failed:", err);
    } finally {
      setRefreshingFeed(false);
    }
  }, [feedType, queryClient]);

  useFocusEffect(
    useCallback(() => {
      refreshIfStale();
      return () => {
        setActivePostId(null);
        setPausedPostId(null);
      };
    }, [refreshIfStale]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        setActivePostId(null);
        if (!backgroundedAtRef.current) {
          backgroundedAtRef.current = Date.now();
        }
        return;
      }

      const awayForMs = backgroundedAtRef.current
        ? Date.now() - backgroundedAtRef.current
        : 0;
      backgroundedAtRef.current = null;

      // A 5+ minute absence means a fresh For You line-up: reset the cache so
      // a single fresh first page loads, then scroll to the top. Shorter
      // absences (e.g. replying to a message) keep the user's place.
      if (feedType === "forYou" && awayForMs >= FRESH_FOR_YOU_AFTER_MS) {
        queryClient
          .resetQueries({ queryKey: ["forYouFeed"] })
          .then(() => {
            setPromotedCirclesInitialized(false);
            setPromotedCirclesPool([]);
            setScrollToTopSignal((prev) => prev + 1);
          })
          .catch(() => {});
        return;
      }

      refreshIfStale();
    });

    return () => sub.remove();
  }, [feedType, queryClient, refreshIfStale]);

  useEffect(() => {
    if (!query.isError) return;

    const feedback = getNetworkModalCopy(
      query.error,
      "We couldn't load your feed right now. Please try again.",
    );

    setModalType(feedback.type);
    setModalTitle(feedback.title);
    setModalMessage(feedback.message);
    setModalVisible(true);
  }, [query.isError, query.error]);

  const pages = useMemo(
    () =>
      (query.data as InfiniteData<{ posts: any[] } | undefined> | undefined)?.pages ?? [],
    [query.data],
  );
  const data: FeedPost[] = useMemo(() => {
    if (!pages.length) return [];

    // Deduplicate posts by ID to prevent duplicate key error
    const seenIds = new Set<string>();
    const uniquePosts: FeedPost[] = [];

    pages
      .flatMap((page) => page?.posts ?? [])
      .map((p) => normalizePost(p))
      .filter((p): p is FeedPost => {
        if (!p) return false;

        if (p.type === "media") {
          return Array.isArray(p.media) && p.media.length > 0;
        }

        return true;
      })
      .forEach((post) => {
        if (!seenIds.has(post.id)) {
          seenIds.add(post.id);
          uniquePosts.push(post);
        }
      });

    if (pendingScrollPostId) {
      const index = uniquePosts.findIndex((p) => p.id === pendingScrollPostId);
      if (index > 0) {
        const [pending] = uniquePosts.splice(index, 1);
        uniquePosts.unshift(pending);
      }
    }

    return uniquePosts;
  }, [pages, pendingScrollPostId]);

  const { data: allCircles } = useAllCircles();

  const [promotedCirclesPool, setPromotedCirclesPool] = useState<any[]>([]);
  const [promotedCirclesInitialized, setPromotedCirclesInitialized] = useState(false);

  const promotedCircles = useMemo(() => {
    if (!Array.isArray(allCircles)) return [];
    return (allCircles as any[]).filter((c) => !c?.isJoined && !c?.isSubscribed);
  }, [allCircles]);

  useEffect(() => {
    if (promotedCirclesInitialized) return;
    if (!promotedCircles.length) return;
    setPromotedCirclesPool(promotedCircles);
    setPromotedCirclesInitialized(true);
  }, [promotedCircles, promotedCirclesInitialized]);

  useEffect(() => {
    if (!promotedCirclesInitialized) return;
    if (!promotedCircles.length) {
      setPromotedCirclesPool([]);
      return;
    }
    setPromotedCirclesPool(
      (prev) =>
        prev.filter((p) => promotedCircles.some((c) => c?.id === p?.id)) ?? [],
    );
  }, [promotedCircles, promotedCirclesInitialized]);

  const feedItems: FeedItem[] = useMemo(() => {
    if (!data.length || !promotedCirclesPool.length) return data;

    const pool = promotedCirclesPool;
    const items: FeedItem[] = [];
    let batchStart = 0;
    data.forEach((post, i) => {
      items.push(post);
      if ((i + 1) % PROMOTED_CIRCLE_INTERVAL === 0) {
        if (batchStart >= pool.length) batchStart = 0;
        const batch = pool.slice(batchStart, batchStart + PROMOTED_CIRCLE_BATCH_SIZE);
        batchStart += batch.length;
        if (!batch.length) return;
        items.push({
          type: "circlePromo",
          id: `circle-promo-batch-${batchStart}-${i}`,
          circles: batch.map((circle) => ({
            id: circle.id,
            name: circle.name ?? "",
            description: circle.description ?? "",
            coverImage: circle.coverImage ?? "",
            memberCount: circle.memberCount ?? 0,
            isJoined: !!circle.isJoined || !!circle.isSubscribed,
            avatars: Array.isArray(circle.avatars) ? circle.avatars : [],
            members: Array.isArray(circle.memberPreviews)
              ? circle.memberPreviews.map((member: any) => ({
                  id: member?.id ?? "",
                  name: member?.displayName ?? member?.fullName ?? member?.username ?? "",
                  avatarUrl: member?.avatarUrl ?? "",
                }))
              : (Array.isArray(circle.avatars) ? circle.avatars : []).map((avatar: any) => ({
                  id: "",
                  name: "",
                  avatarUrl: avatar ?? "",
                })),
          })),
        });
      }
    });
    return items;
  }, [data, promotedCirclesPool]);

  const suggestions = useMemo(() => {
    const firstPage = (query.data as InfiniteData<{ emptyState?: { suggestions?: any[] } } | undefined> | undefined)?.pages?.[0];
    return firstPage?.emptyState?.suggestions;
  }, [query.data]);

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 80,
    minimumViewTime: 200,
  }).current;

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (!viewableItems.length) return;

      const current = viewableItems[0].item;
      if (!current?.id) return;

      // prevent loop
      if (current.id === activePostId) return;

      setPausedPostId(null);
      setActivePostId(current.id);

      const index = data.findIndex((p) => p.id === current.id);

      if (index >= 0) {
        if (data[index + 1]) preloadPostMedia(data[index + 1] as any);
        if (data[index - 1]) preloadPostMedia(data[index - 1] as any);
      }
    },
  ).current;

  const renderItem = useCallback(
    ({ item }: { item: FeedPost }) => (
      <PostCard
        post={item}
        isPlaying={item.id === activePostId && item.id !== pausedPostId}
        isActive={item.id === activePostId}
        onTogglePlay={() => {
          setPausedPostId((prev) => (prev === item.id ? null : item.id));
        }}
        screenHeight={containerHeight}
        screenWidth={containerWidth}
        tabBarHeight={tabBarHeight}
      />
    ),
    [activePostId, pausedPostId, containerHeight, containerWidth, tabBarHeight],
  );

  const handleBellPress = () => {
    const isAuth = useAuthStore.getState().isAuthenticated;
    if (!isAuth) {
      router.push("/(auth)/login");
      return;
    }
    router.push("/notifications");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "black" }} edges={["top"]}>
      <View flex={1} backgroundColor="black">
        {data.length === 0 && (
          <View style={StyleSheet.absoluteFill} backgroundColor="rgba(0,0,0,0.2)" pointerEvents="none" />
        )}
        <View width="100%">
          <FeedHeader
            feedType={feedType}
            onChangeFeedType={setFeedType}
            emptyFeed={data.length === 0}
            onBellPress={handleBellPress}
            unreadCount={unreadCount ?? 0}
          />
        </View>

        <View
          style={{ flex: 1, backgroundColor: "black" }}
          onLayout={(e) => {
            const { height, width } = e.nativeEvent.layout;
            if (height !== containerHeight) setContainerHeight(height);
            if (width !== containerWidth) setContainerWidth(width);
          }}
        >
          {query.isLoading ? (
            <View flex={1} justifyContent="center" alignItems="center">
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : data.length === 0 ? (
            <FollowSuggestions
              onDone={() => {
                if (Object.keys(followedUsers).length >= 1) {
                  queryClient.invalidateQueries({ queryKey: ["followingFeed"] });
                  setFeedType("following");
                } else {
                  queryClient.invalidateQueries({ queryKey: ["forYouFeed"] });
                  setFeedType("forYou");
                }
              }}
              suggestions={suggestions}
            />
          ) : (
          <PostViewerEngine
            key={feedType}
            posts={feedItems}
            loop={false}
            containerHeight={containerHeight}
            containerWidth={containerWidth}
            tabBarHeight={tabBarHeight}
            isScreenFocused={isFocused}
            fetchNextPage={query.fetchNextPage}
            hasNextPage={query.hasNextPage}
            isFetchingNextPage={query.isFetchingNextPage}
            refreshing={refreshingFeed}
            onRefresh={onRefreshFeed}
            scrollToTopSignal={scrollToTopSignal}
            scrollToPostId={pendingScrollPostId ?? undefined}
          />
        )}
      </View>

      <SuccessModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={modalTitle}
        message={modalMessage}
        type={modalType}
        autoClose
        withButton
        buttonText="Try again"
        onButtonPress={() => {
          setModalVisible(false);
          void refreshFeed(queryClient, feedType).catch(() => {});
        }}
      />
    </View></SafeAreaView>
  );
}
