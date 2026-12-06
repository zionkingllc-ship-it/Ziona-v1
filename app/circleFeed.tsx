import AnchorCard from "@/components/circles/AnchorCard";
import CircleFeedBanner from "@/components/circles/CircleFeedBanner";
import CircleFeedDescription from "@/components/circles/CircleFeedDescription";
import CircleFeedFilterModal from "@/components/circles/CircleFeedFilterModal";
import CircleFeedFilterRow from "@/components/circles/CircleFeedFilterRow";
import CircleFeedItem from "@/components/circles/CircleFeedItem";
import CircleFeedProfileSection, {
    CircleFeedNameRow,
} from "@/components/circles/CircleFeedProfileSection";

import SuccessModal from "@/components/ui/modals/successModal";
import colors from "@/constants/colors";

import { ActiveAnchor, CircleFeedData } from "@/constants/circleTypes";

import {
    useActiveAnchor,
    useAnchorByDate,
    useCircleFeedData,
    useJoinCircle,
    useLeaveCircle,
} from "@/hooks/useCircles";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useRequireCircleMembership } from "@/hooks/useRequireCircleMembership";

import { Ionicons } from "@expo/vector-icons";
import { ChevronDown } from "@tamagui/lucide-icons";

import { useLocalSearchParams, useRouter } from "expo-router";

import { useAuthStore } from "@/store/useAuthStore";
import type { ServerAnchorReference } from "@/utils/anchorRef";
import { useFocusEffect } from "@react-navigation/native";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { BackHandler, StatusBar } from "react-native";

import {
    ActivityIndicator,
    FlatList,
    Image,
    Modal,
    Pressable,
    StyleSheet,
    TouchableOpacity,
    View,
} from "react-native";

import { shouldShowJoinError } from "@/utils/circleJoin";
import {
    anchorDateForDaysAgo,
    getAnchorDaysAgo,
    getAnchorUtcDate,
    getAvailableAnchorFilters,
    isAnchorWithinDisplayWindow,
    resolveAnchorForDate,
} from "@/utils/circles/anchorWindow";
import { getErrorMessage } from "@/utils/error";

import { isIOS } from "@/constants/platform";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Text, XStack, YStack } from "tamagui";

type CirclePost = {
  id: string;
  text?: string;
  image?: string;
  media?: {
    id?: string;
    url?: string;
    type?: string;
    thumbnailUrl?: string;
  }[];
  mediaUrl?: string;
  mediaType?: string;
  createdAt: string;
  likes: number;
  comments: number;
  likedImage?: number;
  likeCount?: number;
  anchorLikedCount?: number;
  prayedCount?: number;
  viewerState?: {
    liked: boolean;
    prayed: boolean;
  };
  userId?: string;
  user: {
    id: string;
    name: string;
    username?: string;
    displayName?: string | null;
    avatar: string;
  };
  anchorReference?: ServerAnchorReference | null;
};

function mapCircleFeedData(data: any): CircleFeedData {
  if (!data) {
    return {
      bannerImage: "",
      profileImage: "",
      name: "",
      description: "",
      memberCount: 0,
      isJoined: false,
      posts: [],
      memberAvatars: [],
      rules: [],
    };
  }

  return {
    bannerImage: data.bannerImage || "",
    profileImage: data.profileImage || "",
    name: data.name || "",
    description: data.description || "",
    memberCount: data.memberCount ?? 0,
    isJoined: data.isJoined ?? false,
    activeAnchor: data.activeAnchor
      ? {
          id: data.activeAnchor.id,
          type: data.activeAnchor.anchorType as "text" | "image" | "video",
          title: data.activeAnchor.title,
          content: data.activeAnchor.content,
          scripture: data.activeAnchor.scripture || undefined,
          likedImage: data.activeAnchor.likedImage || undefined,
          anchorLikedCount: data.activeAnchor.anchorLikedCount,
          anchorVerse: data.activeAnchor.anchorVerse || undefined,
          anchorText: data.activeAnchor.anchorText || undefined,
          anchorImage: data.activeAnchor.anchorImage || undefined,
          anchorVideo: data.activeAnchor.anchorVideo || undefined,
          anchorThumbnail: data.activeAnchor.anchorThumbnail || undefined,
          mediaUrl: data.activeAnchor.mediaUrl || undefined,
          bibleReference: data.activeAnchor.bibleReference || undefined,
          bibleText: data.activeAnchor.bibleText || undefined,
          backgroundColors: data.activeAnchor.backgroundColors as
            | [string, string]
            | undefined,
          backgroundImage: data.activeAnchor.backgroundImage || undefined,
          prayedCount: data.activeAnchor.prayedCount || undefined,
          createdAt: data.activeAnchor.createdAt,
          publishedAt: data.activeAnchor.publishedAt || undefined,
          expiresAt: data.activeAnchor.expiresAt || undefined,
          viewerState: data.activeAnchor.viewerState || undefined,
        }
      : undefined,
    anchorDates: Array.isArray(data.anchorDates) ? data.anchorDates : undefined,
    pastAnchors: data.pastAnchors
      ? data.pastAnchors.map((a: any) => ({
          id: a.id,
          type: a.anchorType as "text" | "image" | "video",
          title: a.title,
          content: a.content,
          scripture: a.scripture || undefined,
          likedImage: a.likedImage || undefined,
          anchorLikedCount: a.anchorLikedCount,
          anchorVerse: a.anchorVerse || undefined,
          anchorText: a.anchorText || undefined,
          anchorImage: a.anchorImage || undefined,
          anchorVideo: a.anchorVideo || undefined,
          anchorThumbnail: a.anchorThumbnail || undefined,
          mediaUrl: a.mediaUrl || undefined,
          bibleReference: a.bibleReference || undefined,
          bibleText: a.bibleText || undefined,
          backgroundColors: a.backgroundColors as [string, string] | undefined,
          backgroundImage: a.backgroundImage || undefined,
          prayedCount: a.prayedCount || undefined,
          createdAt: a.createdAt,
          publishedAt: a.publishedAt || undefined,
          expiresAt: a.expiresAt || undefined,
          viewerState: a.viewerState || undefined,
        }))
      : undefined,
    posts: data.posts
      ? data.posts.map((p: any) => {
          const media = (p.media || []).map((m: any) => ({
            id: m.id,
            url: m.url,
            type: m.type,
            thumbnailUrl: m.thumbnailUrl,
          }));
          return {
            id: p.id,
            text: p.text || undefined,
            media,
            image:
              media[0]?.thumbnailUrl ||
              media[0]?.url ||
              p.mediaUrl ||
              undefined,
            mediaUrl: p.mediaUrl || undefined,
            mediaType: p.mediaType || undefined,
            createdAt: p.createdAt,
            likes: p.likes,
            comments: p.comments,
            likedImage: p.likedImage || undefined,
            likeCount: p.likeCount,
            anchorLikedCount: p.anchorLikedCount,
            prayedCount: p.prayedCount,
            viewerState: p.viewerState || undefined,
            anchorReference: p.anchorReference ?? undefined,
            userId: p.user?.id,
            user: {
              id: p.user.id || "",
              name: p.user.name || "",
              username: p.user.username || "",
              displayName: p.user.displayName || "",
              avatar: p.user.avatar || "",
            },
          };
        })
      : [],
    memberAvatars: data.memberAvatars || [],
    rules: data.rules
      ? data.rules.map((r: any) => ({
          id: r.ruleNumber,
          title: r.title,
          description: r.description,
        }))
      : [],
  };
}

export default function CircleFeedScreen() {
  useFocusEffect(
    useCallback(() => {
      if (isIOS) {
        StatusBar.setBarStyle("light-content", true);
      }
      return () => {
        if (isIOS) {
          StatusBar.setBarStyle("dark-content", true);
        }
      };
    }, []),
  );
  const { id, source, _name, _desc, _image, _members, _avatars } =
    useLocalSearchParams<{
      id: string;
      source?: string;
      _name?: string;
      _desc?: string;
      _image?: string;
      _members?: string;
      _avatars?: string;
    }>();

  const router = useRouter();
  const circleId = id || "";

  // Normal back: pop one step to wherever the user came from. Only fall back
  // to the Circle tab when there is no history (e.g. cold-start deep link).
  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.dismissTo("/(tabs)/circle");
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (router.canGoBack()) return false;
        handleBack();
        return true;
      });
      return () => sub.remove();
    }, [handleBack, router]),
  );

  const [filterSort, setFilterSort] = useState<"Trending" | "New">("New");
  const [filterView, setFilterView] = useState<"All" | "My post">("All");
  const userId = useAuthStore((s) => s.user?.id);

  const sortBy = filterSort === "New" ? "NEW" : "TRENDING";
  const authorId = filterView === "My post" ? userId : undefined;

  const { data, isLoading, isFetching, refetch } = useCircleFeedData(
    circleId,
    10,
    1,
    20,
    sortBy,
    authorId,
  );

  const fallbackAvatars = useMemo(() => {
    let avatars: any[] = [];
    if (_avatars) {
      try {
        avatars = JSON.parse(_avatars);
      } catch {
        avatars = [];
      }
    }
    return avatars;
  }, [_avatars]);

  const circle = useMemo(() => {
    const feed = mapCircleFeedData(data);
    if (feed.name) return feed;
    return {
      ...feed,
      name: feed.name || _name || "",
      description: feed.description || _desc || "",
      bannerImage: feed.bannerImage || _image || "",
      profileImage: feed.profileImage || _image || "",
      memberCount: feed.memberCount || Number(_members) || 0,
      memberAvatars: feed.memberAvatars?.length
        ? feed.memberAvatars
        : fallbackAvatars,
    };
  }, [data, _name, _desc, _image, _members, fallbackAvatars]);

  const posts: CirclePost[] = circle.posts;

  const [anchorFilter, setAnchorFilter] = useState("Today");

  const availableOptions = useMemo(() => {
    return getAvailableAnchorFilters(
      circle.pastAnchors ?? [],
      circle.activeAnchor,
      circle.anchorDates,
    );
  }, [circle.pastAnchors, circle.activeAnchor, circle.anchorDates]);

  const hasRecentAnchors = availableOptions.length > 0;

  useEffect(() => {
    if (
      availableOptions.length > 0 &&
      !availableOptions.includes(anchorFilter)
    ) {
      setAnchorFilter(availableOptions[0]);
    }
  }, [availableOptions, anchorFilter]);

  const joinMutation = useJoinCircle();
  const leaveMutation = useLeaveCircle();

  const { requireMembership, MembershipModal } = useRequireCircleMembership(
    circleId,
    circle.isJoined,
  );
  const { requireAuth, AuthModal } = useRequireAuth();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const runGuarded = (action: () => void) => {
    if (!isAuthenticated) {
      requireAuth(action);
      return;
    }
    requireMembership(action);
  };

  const displayedPosts = useMemo(() => {
    if (filterSort === "New") {
      return [...posts].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }
    return posts;
  }, [posts, filterSort]);

  const [showFilterModal, setShowFilterModal] = useState(false);
  const [refreshingFeed, setRefreshingFeed] = useState(false);

  const onRefreshFeed = useCallback(async () => {
    setRefreshingFeed(true);
    await refetch();
    setRefreshingFeed(false);
  }, [refetch]);

  const [showChevron, setShowChevron] = useState(false);
  const [hasScrolledPastHeader, setHasScrolledPastHeader] = useState(false);
  const [showFixedAnchor, setShowFixedAnchor] = useState(false);
  const anchorStickyThreshold = useRef(0);
  const [anchorSectionHeight, setAnchorSectionHeight] = useState(0);
  // Compact (#E4C0F1) vs expanded (white + main card) state of the sticky bar.
  const [anchorExpanded, setAnchorExpanded] = useState(false);
  const anchorSectionRef = useRef<View>(null);
  const listContainerRef = useRef<View>(null);
  const contentOffsetRef = useRef(0);

  const [showAnchorDropdown, setShowAnchorDropdown] = useState(false);
  const lastAnchorRef = useRef<{
    circleId: string;
    anchor: ActiveAnchor;
  } | null>(null);

  const filterDate = useMemo(() => {
    if (anchorFilter === "Today") return null;
    return anchorDateForDaysAgo(getAnchorDaysAgo(anchorFilter));
  }, [anchorFilter]);

  const { data: activeAnchorData } = useActiveAnchor(
    anchorFilter === "Today" ? circleId : "",
  );
  const { data: anchorByDateData } = useAnchorByDate(
    circleId,
    filterDate ?? "",
  );

  const displayAnchor = useMemo(() => {
    if (anchorFilter === "Today") {
      const liveAnchor = activeAnchorData ?? circle?.activeAnchor ?? undefined;
      if (liveAnchor) {
        lastAnchorRef.current = { circleId, anchor: liveAnchor };
        return liveAnchor;
      }
      const today = anchorDateForDaysAgo(0);
      const cached =
        lastAnchorRef.current?.circleId === circleId
          ? lastAnchorRef.current.anchor
          : undefined;
      if (
        cached &&
        getAnchorUtcDate(cached) === today &&
        isAnchorWithinDisplayWindow(cached)
      ) {
        return cached;
      }
      return circle.pastAnchors?.find(
        (a: any) => getAnchorUtcDate(a) === today,
      );
    }
    return filterDate
      ? resolveAnchorForDate(anchorByDateData, circle.pastAnchors, filterDate)
      : undefined;
  }, [
    anchorFilter,
    activeAnchorData,
    circle?.activeAnchor,
    anchorByDateData,
    circle.pastAnchors,
    filterDate,
    circleId,
  ]);

  const anchorExpired = useMemo(() => {
    if (!displayAnchor?.expiresAt) return false;
    return new Date(displayAnchor.expiresAt).getTime() <= Date.now();
  }, [displayAnchor]);

  const flatListRef = useRef<FlatList>(null);

  const [joining, setJoining] = useState(false);
  const [joinErrorVisible, setJoinErrorVisible] = useState(false);
  const [joinErrorMessage, setJoinErrorMessage] = useState("");
  const [joinErrorTitle, setJoinErrorTitle] = useState("");
  const [joinSuccessVisible, setJoinSuccessVisible] = useState(false);
  const [joinSuccessTitle, setJoinSuccessTitle] = useState("");
  const [joinSuccessMessage, setJoinSuccessMessage] = useState("");
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);

  const toggleJoin = async () => {
    if (joining) return;
    if (circle?.isJoined) {
      setLeaveConfirmVisible(true);
      return;
    }
    setJoining(true);
    try {
      const result = await joinMutation.mutateAsync(circleId);
      const payload = result?.joinCircle ?? result;
      // Idempotent re-join (already a member) presents as joined, not an error.
      if (shouldShowJoinError(payload)) {
        setJoinErrorTitle("Unable to join");
        setJoinErrorMessage(
          getErrorMessage(payload?.error) ||
            "Something went wrong. Please try again.",
        );
        setJoinErrorVisible(true);
      } else {
        setJoinSuccessTitle("Joined circle");
        setJoinSuccessMessage("You have joined this circle.");
        setJoinSuccessVisible(true);
      }
    } catch (err: any) {
      console.error("Failed to join:", err);
      setJoinErrorTitle("Action failed");
      setJoinErrorMessage(
        getErrorMessage(err) || "Something went wrong. Please try again.",
      );
      setJoinErrorVisible(true);
    } finally {
      setJoining(false);
    }
  };

  const confirmLeave = async () => {
    setLeaveConfirmVisible(false);
    setJoining(true);
    try {
      const result = await leaveMutation.mutateAsync(circleId);
      const payload = result?.leaveCircle ?? result;
      if (payload?.success === false) {
        setJoinErrorTitle("Unable to leave");
        setJoinErrorMessage(
          getErrorMessage(payload?.error) ||
            "Something went wrong. Please try again.",
        );
        setJoinErrorVisible(true);
      } else {
        setJoinSuccessTitle("Left circle");
        setJoinSuccessMessage("You have left this circle.");
        setJoinSuccessVisible(true);
      }
    } catch (err: any) {
      console.error("Failed to leave:", err);
      setJoinErrorTitle("Action failed");
      setJoinErrorMessage(
        getErrorMessage(err) || "Something went wrong. Please try again.",
      );
      setJoinErrorVisible(true);
    } finally {
      setJoining(false);
    }
  };

  const handleScroll = (event: any) => {
    const scrollY = event.nativeEvent.contentOffset.y;
    contentOffsetRef.current = scrollY;

    setShowChevron(scrollY > 200);

    const headerHeight = 390;
    if (scrollY >= headerHeight && !hasScrolledPastHeader) {
      setHasScrolledPastHeader(true);
    }

    if (scrollY <= 10 && hasScrolledPastHeader) {
      setHasScrolledPastHeader(false);
    }

    if (anchorStickyThreshold.current > 0) {
      if (scrollY >= anchorStickyThreshold.current) {
        // Past the main card: show the compact sticky bar. Any scroll while the
        // bar is expanded collapses it back to compact, so the expanded card
        // never lingers and the screen stays clean.
        if (!showFixedAnchor) {
          setShowFixedAnchor(true);
          setAnchorExpanded(false);
        } else if (anchorExpanded) {
          setAnchorExpanded(false);
        }
      } else if (showFixedAnchor) {
        setShowFixedAnchor(false);
        setAnchorExpanded(false);
      }
    }
  };

  const scrollToTop = () => {
    flatListRef.current?.scrollToOffset({
      offset: 0,
      animated: true,
    });
  };

  const renderItem = ({ item }: { item: CirclePost }) => (
    <YStack>
      <CircleFeedItem
        post={item}
        circleId={circleId}
        isJoined={circle.isJoined}
      />
      <YStack
        height={1}
        backgroundColor={colors.border}
        width={"90%"}
        alignSelf="center"
      />
    </YStack>
  );

  const renderEmpty = () => (
    <YStack
      flex={1}
      justifyContent="center"
      alignItems="center"
      paddingVertical={40}
    >
      <Text fontFamily="$body" fontWeight="400" color={colors.gray}>
        {circle.isJoined ? "No posts yet" : "No posts to show"}
      </Text>
      <Text
        fontFamily="$body"
        fontWeight="400"
        fontSize={12}
        color={colors.gray}
        marginTop={4}
      >
        {circle.isJoined
          ? "Be the first to post in this circle!"
          : "Join this circle to see posts and anchors"}
      </Text>
    </YStack>
  );

  if (!circleId) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
          }}
        >
          <Text
            fontFamily="$body"
            fontSize={16}
            color={colors.gray}
            textAlign="center"
          >
            This circle is no longer available.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
        <View
          style={{ flex: 1, justifyContent: "center", alignItems: "center" }}
        >
          <ActivityIndicator color={colors.primary} size="large" />
          <Text
            fontFamily="$body"
            fontSize={14}
            color={colors.gray}
            marginTop={12}
          >
            Loading...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.white }}
      edges={["top"]}
    >
      <View style={styles.fixedBanner}>
        <CircleFeedBanner
          bannerImage={circle.bannerImage}
          isCompact={hasScrolledPastHeader}
          circleName={circle.name}
          isJoined={circle.isJoined}
          loading={joining}
          onToggleJoin={() => runGuarded(() => toggleJoin())}
          onBack={handleBack}
        />
      </View>

      {showFixedAnchor && (
        <View style={styles.fixedAnchor}>
          <YStack paddingHorizontal={16}>
            <Pressable
              onPress={() => setAnchorExpanded((v) => !v)}
              style={{
                backgroundColor: anchorExpanded ? "#fff" : "#E4C0F180",
                padding: 10,
                borderRadius: 8,
              }}
            >
              <XStack justifyContent="space-between" alignItems="center">
                <XStack alignItems="flex-start" gap={8}>
                  <Image
                    source={require("@/assets/images/AnchorPin.png")}
                    style={{ width: 16, height: 16 }}
                  />
                  <YStack>
                    <Text
                      fontFamily="$body"
                      fontWeight={"600"}
                      fontSize={13}
                      color={colors.text}
                      marginBottom={4}
                    >
                      Anchor
                    </Text>
                    <Text
                      fontFamily="$body"
                      fontWeight={"400"}
                      fontSize={13}
                      color={colors.secondaryText}
                      marginBottom={4}
                    >
                      Tap on the card to view Anchor
                    </Text>
                  </YStack>
                </XStack>
                {!anchorExpanded &&
                  (hasRecentAnchors ? (
                    <TouchableOpacity
                      style={styles.filterButton}
                      onPress={() => setShowAnchorDropdown(!showAnchorDropdown)}
                    >
                      <Text fontFamily="$body" fontSize={11} color={colors.text}>
                        {anchorFilter}
                      </Text>
                      <ChevronDown size={12} color={colors.text} />
                    </TouchableOpacity>
                  ) : (
                    <Ionicons name="chevron-down" size={20} color={colors.text} />
                  ))}
              </XStack>
            </Pressable>
            {showAnchorDropdown && !anchorExpanded && (
              <View style={styles.dropdownContainer}>
                {availableOptions.map((opt) => (
                  <TouchableOpacity
                    key={opt}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setAnchorFilter(opt);
                      setShowAnchorDropdown(false);
                    }}
                  >
                    <Text
                      fontFamily="$body"
                      fontSize={10}
                      fontWeight={"500"}
                      color={colors.text}
                    >
                      {opt}
                    </Text>
                    {opt === anchorFilter && (
                      <Text style={{ fontSize: 13 }}>✓</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {anchorExpanded && (
              <>
                {displayAnchor && (
                  <AnchorCard
                    anchor={displayAnchor}
                    circleId={circleId}
                    expired={anchorExpired}
                  />
                )}
                <CircleFeedFilterRow
                  filterSort={filterSort}
                  filterView={filterView}
                  onPress={() => setShowFilterModal(true)}
                />
              </>
            )}
          </YStack>
        </View>
      )}

      <View ref={listContainerRef} style={{ flex: 1 }}>
      <FlatList
        ref={flatListRef}
        data={displayedPosts}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={renderEmpty}
        onScroll={handleScroll}
        refreshing={refreshingFeed}
        onRefresh={onRefreshFeed}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        windowSize={7}
        maxToRenderPerBatch={10}
        removeClippedSubviews={true}
        contentContainerStyle={{
          paddingTop: 110 + (showFixedAnchor ? anchorSectionHeight : 0),
          paddingBottom: 16,
        }}
        ListHeaderComponent={
          <YStack paddingHorizontal={16} bottom={30}>
            <YStack bottom={20}>
              <CircleFeedProfileSection
                circle={circle}
                onToggleJoin={() => runGuarded(() => toggleJoin())}
                joining={joining}
              />
              <CircleFeedNameRow
                circle={circle}
                memberAvatars={circle.memberAvatars}
              />
              <CircleFeedDescription circle={circle} />
            </YStack>

            {!showFixedAnchor && (
              <YStack
                ref={anchorSectionRef}
                onLayout={(e) => {
                  // layout.y is relative to the header, but contentOffset.y is
                  // measured from the top of the scroll content, which begins
                  // after contentContainerStyle.paddingTop (110). Use it as a
                  // first estimate so the threshold is never 0.
                  const headerOffset = 110;
                  const y = e.nativeEvent.layout.y + headerOffset;
                  if (y > 0) anchorStickyThreshold.current = y;
                  setAnchorSectionHeight(e.nativeEvent.layout.height);
                  // Refine to an exact scroll-space threshold using the window
                  // position of the section relative to the list container, plus
                  // the live content offset. Both refs are native Views, so
                  // measureInWindow is available (the FlatList ref is not).
                  const node = anchorSectionRef.current as any;
                  const list = listContainerRef.current as any;
                  if (
                    node &&
                    list &&
                    typeof node.measureInWindow === "function" &&
                    typeof list.measureInWindow === "function"
                  ) {
                    node.measureInWindow((ax: number, ay: number) => {
                      list.measureInWindow((lx: number, ly: number) => {
                        const contentY = ay - ly + contentOffsetRef.current;
                        if (contentY > 0) {
                          anchorStickyThreshold.current = contentY;
                        }
                      });
                    });
                  }
                }}
              >
                <XStack justifyContent="space-between" alignItems="center">
                  <XStack alignItems="flex-start" gap={8}>
                    <Image
                      source={require("@/assets/images/AnchorPin.png")}
                      style={{ width: 16, height: 16 }}
                    />
                    <YStack>
                      <Text
                        fontFamily="$body"
                        fontWeight={"600"}
                        fontSize={13}
                        color={colors.text}
                        marginBottom={4}
                      >
                        Anchor
                      </Text>
                      <Text
                        fontFamily="$body"
                        fontWeight={"400"}
                        fontSize={13}
                        color={colors.secondaryText}
                        marginBottom={4}
                      >
                        Tap on the card to view Anchor
                      </Text>
                    </YStack>
                  </XStack>
                  {hasRecentAnchors && (
                    <TouchableOpacity
                      style={styles.filterButton}
                      onPress={() => setShowAnchorDropdown(!showAnchorDropdown)}
                    >
                      <Text
                        fontFamily="$body"
                        fontSize={11}
                        color={colors.text}
                      >
                        {anchorFilter}
                      </Text>
                      <ChevronDown size={12} color={colors.text} />
                    </TouchableOpacity>
                  )}
                </XStack>
                {showAnchorDropdown && (
                  <View style={styles.dropdownContainer}>
                    {availableOptions.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setAnchorFilter(opt);
                          setShowAnchorDropdown(false);
                        }}
                      >
                        <Text
                          fontFamily="$body"
                          fontSize={10}
                          fontWeight={"500"}
                          color={colors.text}
                        >
                          {opt}
                        </Text>
                        {opt === anchorFilter && (
                          <Text style={{ fontSize: 13 }}>✓</Text>
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {displayAnchor && (
                  <AnchorCard
                    anchor={displayAnchor}
                    circleId={circleId}
                    expired={anchorExpired}
                  />
                )}
                <CircleFeedFilterRow
                  filterSort={filterSort}
                  filterView={filterView}
                  onPress={() => setShowFilterModal(true)}
                />
              </YStack>
            )}
          </YStack>
        }
      />
      </View>

      <CircleFeedFilterModal
        visible={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        sort={filterSort}
        setSort={(v) => {
          setFilterSort(v);
          setShowFilterModal(false);
        }}
        view={filterView}
        setView={(v) => {
          setFilterView(v);
          setShowFilterModal(false);
        }}
      />

      {circle && (
        <View style={styles.fabContainer}>
          <Button
            circular
            size="$6"
            backgroundColor={colors.primary}
            onPress={() => {
              runGuarded(() => {
                const path = `/circlePostComposer?circleId=${encodeURIComponent(circleId)}`;
                router.push(path as any);
              });
            }}
            elevation={4}
            shadowColor="#000"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.2}
            shadowRadius={4}
          >
            <Ionicons name="add" size={28} color="#FFF" />
          </Button>
        </View>
      )}
      <SuccessModal
        visible={joinSuccessVisible}
        onClose={() => setJoinSuccessVisible(false)}
        title={joinSuccessTitle}
        message={joinSuccessMessage}
        type="success"
        autoClose
        duration={1500}
      />
      <SuccessModal
        visible={joinErrorVisible}
        onClose={() => setJoinErrorVisible(false)}
        title={joinErrorTitle}
        message={joinErrorMessage}
        type="failed"
        autoClose={false}
        withButton
        buttonText="OK"
        onButtonPress={() => setJoinErrorVisible(false)}
      />
      {MembershipModal}
      {AuthModal}

      <Modal
        visible={leaveConfirmVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.5)",
            justifyContent: "center",
            alignItems: "center",
          }}
          onPress={() => setLeaveConfirmVisible(false)}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: "white",
              borderRadius: 20,
              padding: 28,
              marginHorizontal: 32,
              width: "85%",
              maxWidth: 340,
            }}
          >
            <Text
              fontFamily="$body"
              fontSize={20}
              fontWeight="600"
              color="#181419"
              marginBottom={12}
              textAlign="center"
            >
              Are you sure you want to leave?
            </Text>

            <Text
              fontFamily="$body"
              fontSize={13}
              fontWeight="400"
              color="#4E4252"
              lineHeight={18}
              marginBottom={24}
              textAlign="center"
            >
              Leaving means you&apos;ll no longer see daily anchors, shared
              reflections, and discussions from this faith community.
              You&apos;re always welcome back anytime.
            </Text>

            <YStack gap={16} alignItems="center">
              <Pressable onPress={confirmLeave}>
                <Text
                  fontFamily="$body"
                  fontSize={13}
                  fontWeight="400"
                  color="red"
                >
                  Leave
                </Text>
              </Pressable>
              <Pressable onPress={() => setLeaveConfirmVisible(false)}>
                <Text
                  fontFamily="$body"
                  fontSize={13}
                  fontWeight="400"
                  color="#4E4252"
                >
                  Stay
                </Text>
              </Pressable>
            </YStack>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fixedBanner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    backgroundColor: colors.white,
  },

  fixedAnchor: {
    position: "absolute",
    top: 80,
    left: 0,
    right: 0,
    zIndex: 110,
    paddingTop: 10,
    backgroundColor: colors.white,
  },

  fabContainer: {
    position: "absolute",
    bottom: 80,
    right: 20,
    zIndex: 100,
  },

  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: colors.white,
  },

  dropdownContainer: {
    position: "absolute",
    top: 40,
    right: 16,
    backgroundColor: colors.white,
    borderRadius: 8,
    paddingVertical: 4,
    zIndex: 9999,
    minWidth: 120,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 10,
  },

  dropdownItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  errorBanner: {
    backgroundColor: "#FF6B6B",
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: "center",
    zIndex: 200,
  },
});
