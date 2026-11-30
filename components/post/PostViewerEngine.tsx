import CirclePromoCard from "@/components/circles/CirclePromoCard";
import { PostCard } from "@/components/post/PostCard";
import { FeedItem } from "@/types/feedTypes";
import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, AppState, FlatList, View, ViewToken } from "react-native";
import colors from "@/constants/colors";

type Props = {
  posts: FeedItem[];
  loop?: boolean;
  initialIndex?: number;
  containerHeight: number;
  containerWidth: number;
  tabBarHeight: number;
  isScreenFocused?: boolean;
  fetchNextPage?: () => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  autoOpenComments?: boolean;
  scrollToTopSignal?: number;
  scrollToPostId?: string;
};

function PostViewerEngineComponent({
  posts,
  loop = true,
  initialIndex = 0,
  containerHeight,
  containerWidth,
  tabBarHeight,
  isScreenFocused,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  refreshing,
  onRefresh,
  autoOpenComments = false,
  scrollToTopSignal,
  scrollToPostId,
}: Props) {
  const flatListRef = useRef<FlatList<FeedItem>>(null);
  const isDraggingRef = useRef(false);

  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [pausedPostId, setPausedPostId] = useState<string | null>(null);

  const origLength = posts?.length || 0;

  const mergedPosts = useMemo(() => {
    if (!posts?.length) return [];
    if (!loop) return posts;
    // Triple the array for endless looping
    const tripled = [...posts, ...posts, ...posts];
    // Safety: deduplicate when all items are the same post (e.g. single-post sources)
    const uniqueIds = new Set(tripled.map((p) => p.id));
    if (uniqueIds.size === 1 && tripled.length > 1) {
      return posts;
    }
    return tripled;
  }, [loop, posts]);

  // Start at the actual first item when opening from the top (initialIndex 0),
  // so no mid-array scroll/jump is needed. In loop mode, target a post in the
  // middle copy to leave room for scrolling in either direction.
  const startIndex =
    mergedPosts.length <= 1
      ? 0
      : (initialIndex ?? 0) > 0
        ? (loop ? origLength : 0) + (initialIndex ?? 0)
        : 0;

  const extraData = useMemo(() => ({
    activePostId,
    pausedPostId,
    isScreenFocused,
  }), [activePostId, pausedPostId, isScreenFocused]);

  // Scroll to correct position when FlatList first mounts (onLayout fires after layout).
  const hasScrolled = useRef(false);
  const safeIndex = Math.min(startIndex, mergedPosts.length - 1);
  const [initialApplied, setInitialApplied] = useState(false);
  // Only hide the list during the initial jump when the target is NOT the first
  // post (e.g. opening a discover post mid-feed). When starting at index 0 the
  // list already renders the correct content, so hiding would cause an avoidable
  // black flash (and is what broke the iOS feed with initialScrollIndex).
  const needsInitialHide = (initialIndex ?? 0) > 0 && origLength > 1;
  const handleInitialScroll = useCallback(() => {
    if (hasScrolled.current) return;
    hasScrolled.current = true;
    if (safeIndex >= 0 && safeIndex < mergedPosts.length) {
      flatListRef.current?.scrollToIndex({ index: safeIndex, animated: false });
    }
    setActivePostId(mergedPosts[safeIndex] ? `${mergedPosts[safeIndex].id}-${safeIndex}` : null);
    setInitialApplied(true);
  }, [safeIndex, mergedPosts]);

  // Re-scroll when initialIndex changes (viewer navigating between posts).
  useEffect(() => {
    if (!containerHeight) return;
    if (safeIndex >= 0 && safeIndex < mergedPosts.length) {
      flatListRef.current?.scrollToIndex({ index: safeIndex, animated: false });
    }
    setActivePostId(mergedPosts[safeIndex] ? `${mergedPosts[safeIndex].id}-${safeIndex}` : null);
  }, [initialIndex, containerHeight]);

  // External signal (e.g. "feed_scroll_to_top" after upload) → jump to the top.
  const lastScrollSignal = useRef<number>(0);
  useEffect(() => {
    if (!scrollToTopSignal || scrollToTopSignal === lastScrollSignal.current) return;
    lastScrollSignal.current = scrollToTopSignal;
    if (!containerHeight || !mergedPosts.length) return;

    let targetIndex = 0;
    if (scrollToPostId) {
      const index = posts.findIndex((p) => p.id === scrollToPostId);
      if (index >= 0) targetIndex = index;
    }

    flatListRef.current?.scrollToIndex({ index: targetIndex, animated: false });
    setActivePostId(
      mergedPosts[targetIndex] ? `${mergedPosts[targetIndex].id}-${targetIndex}` : null,
    );
    setPausedPostId(null);
  }, [scrollToTopSignal, containerHeight, mergedPosts, posts, scrollToPostId]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        setActivePostId(null);
        setPausedPostId(null);
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!isScreenFocused) {
      isDraggingRef.current = false;
      setActivePostId(null);
    }
  }, [isScreenFocused]);

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
    minimumViewTime: 0,
  }).current;

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (isDraggingRef.current) return;
      if (!viewableItems?.length) {
        setActivePostId(null);
        return;
      }
      const current = viewableItems[0]?.item;
      const currentIndex = viewableItems[0]?.index;
      if (!current?.id || currentIndex == null) {
        setActivePostId(null);
        return;
      }
      setActivePostId(`${current.id}-${currentIndex}`);
      setPausedPostId(null);
    },
    [],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: FeedItem; index: number }) => {
      const itemKey = `${item?.id ?? ""}-${index}`;
      const isActive = itemKey === (activePostId ?? "");
      const isPaused = itemKey === (pausedPostId ?? "");
      const shouldPlay = !!(isScreenFocused && isActive && !isPaused);

      if (item.type === "circlePromo") {
        return (
          <CirclePromoCard
            key={itemKey}
            item={item}
            screenHeight={containerHeight}
            screenWidth={containerWidth}
            tabBarHeight={tabBarHeight}
          />
        );
      }

      return (
        <PostCard
          key={itemKey}
          post={item}
          isPlaying={shouldPlay}
          isActive={isActive ?? false}
          onTogglePlay={() => {
            setPausedPostId((prev) => (prev === itemKey ? null : itemKey));
          }}
          screenHeight={containerHeight}
          screenWidth={containerWidth}
          tabBarHeight={tabBarHeight}
          autoOpenComments={autoOpenComments && isActive}
        />
      );
    },
    [activePostId, pausedPostId, containerHeight, containerWidth, tabBarHeight, isScreenFocused, autoOpenComments],
  );

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: containerHeight || 1,
      offset: (containerHeight || 1) * index,
      index,
    }),
    [containerHeight],
  );

  // The endless loop repeats the same array, so index 0 and the start of every
  // repeated copy render the same post. A non-zero offset there still blocks
  // the native refresh control, which only triggers at contentOffset 0 — so a
  // user resting on the visually identical "top" of a repeated copy could not
  // pull to refresh. Move them to the real top; the content does not change.
  const snapToFeedTopIfLoopStart = useCallback(
    (offsetY: number) => {
      if (!loop || !onRefresh || !origLength || !containerHeight) return false;
      const index = Math.round(offsetY / containerHeight);
      if (index > 0 && index < mergedPosts.length && index % origLength === 0) {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        setActivePostId(mergedPosts[0] ? `${mergedPosts[0].id}-0` : null);
        setPausedPostId(null);
        return true;
      }
      return false;
    },
    [loop, onRefresh, origLength, containerHeight, mergedPosts],
  );

  const onScrollBeginDrag = useCallback(
    (e: any) => {
      isDraggingRef.current = true;
      // Snap before the drag moves so a downward pull from a repeated copy's
      // top becomes a real pull-to-refresh instead of walking backwards.
      const snapped = snapToFeedTopIfLoopStart(e.nativeEvent.contentOffset.y);
      if (snapped) {
        isDraggingRef.current = false;
        return;
      }
      if (!snapped) {
        // Stop the current player immediately while the feed is between pages.
        setActivePostId(null);
        setPausedPostId(null);
      }
    },
    [snapToFeedTopIfLoopStart],
  );

  const onMomentumScrollEnd = useCallback((e: any) => {
    isDraggingRef.current = false;
    if (!origLength) return;
    const offsetY = e.nativeEvent.contentOffset.y;
    const currentIndex = Math.round(offsetY / containerHeight);
    const snapped = loop ? snapToFeedTopIfLoopStart(offsetY) : false;

    if (!snapped && currentIndex >= 0 && currentIndex < mergedPosts.length) {
      const currentItem = mergedPosts[currentIndex];
      setActivePostId(currentItem ? `${currentItem.id}-${currentIndex}` : null);
      setPausedPostId(null);
    }

    if (loop && currentIndex >= origLength * 2) {
      // Fetch next page on loop
      if (hasNextPage && !isFetchingNextPage && fetchNextPage) {
        fetchNextPage();
      }
      if (!snapped) {
        // Past the end of the middle copy → jump back to middle
        const target = currentIndex - origLength;
        if (target >= 0 && target < mergedPosts.length) {
          flatListRef.current?.scrollToIndex({ index: target, animated: false });
          // Update the active item synchronously with the jump. Otherwise the
          // off-screen copy can keep playing until the next viewability event.
          const targetItem = mergedPosts[target];
          setActivePostId(targetItem ? `${targetItem.id}-${target}` : null);
          setPausedPostId(null);
        }
      }
    }
  }, [loop, origLength, containerHeight, hasNextPage, isFetchingNextPage, fetchNextPage, mergedPosts, snapToFeedTopIfLoopStart]);

  const onEndReached = useCallback(() => {
    if (loop || !hasNextPage || isFetchingNextPage || !fetchNextPage) return;
    fetchNextPage();
  }, [loop, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const keyExtractor = useCallback((item: FeedItem, index: number) => `${item.id}-${index}`, []);

  if (!containerHeight || !mergedPosts.length) {
    return null;
  }

  return (
    <>
      <FlatList
        ref={flatListRef}
        data={mergedPosts}
        extraData={extraData}
        onLayout={handleInitialScroll}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        snapToInterval={containerHeight}
        snapToAlignment="start"
        decelerationRate="fast"
        windowSize={5}
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        updateCellsBatchingPeriod={100}
        getItemLayout={getItemLayout}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onEndReached={loop ? undefined : onEndReached}
        onEndReachedThreshold={1}
        showsVerticalScrollIndicator={false}
        scrollsToTop={false}
        scrollEventThrottle={16}
        removeClippedSubviews={false}
        // The comments sheet is a Modal rendered inside these cells. On
        // Android a ScrollView ancestor without this swallows the first tap
        // (to dismiss the keyboard), so the send button needed two taps and
        // the keyboard dropped on the first one.
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="none"
        style={{ backgroundColor: "black" }}
        onScrollToIndexFailed={(info) => {
          flatListRef.current?.scrollToOffset({
            offset: containerHeight * info.index,
            animated: false,
          });
        }}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListFooterComponent={isFetchingNextPage ? (
          <View style={{ height: 60, justifyContent: "center", alignItems: "center" }}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : null}
      />

      {needsInitialHide && !initialApplied && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "black",
            zIndex: 10,
          }}
        />
      )}
    </>
  );
}

export const PostViewerEngine = memo(PostViewerEngineComponent);
