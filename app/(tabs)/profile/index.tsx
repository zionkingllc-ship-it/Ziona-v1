import PostThumbnail from "@/components/discover/PostThumbnail";
import DeleteConfirmationModal from "@/components/ui/modals/DeleteConfirmationModal";
import SuccessModal from "@/components/ui/modals/successModal";
import Header from "@/components/layout/header";
import ShareModal from "@/components/ui/modals/ShareModal";
import AuthPrompt from "@/components/ui/AuthPrompt";
import CenteredMessage from "@/components/ui/CenteredMessage";
import colors from "@/constants/colors";
import { generateVideoThumbnail } from "@/helpers/thumbnailGenerator";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useUserPosts } from "@/hooks/useUserPost";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useLikedPosts } from "@/services/graphQL/queries/actions/useLikedPosts";
import { useAuthStore } from "@/store/useAuthStore";
import { useDeletePost } from "@/hooks/useDeletePost";
import { queryClient } from "@/lib/queryClient";
import { FeedPost } from "@/types/feedTypes";
import { normalizePost } from "@/utils/feed/normalizePost";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";

function getColorFromName(name?: string): string {
  if (!name) return "#7A2E8A";
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colors = ["#7A2E8A", "#4A90A4", "#E58E26", "#2E8A6A", "#8A4A2E", "#4A2E8A"];
  return colors[Math.abs(hash) % colors.length];
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image, Text, View, XStack, YStack } from "tamagui";
import { useMutation } from "@tanstack/react-query";
import { unlikePost } from "@/services/graphQL/mutation/actions";
import { formatProfileLink } from "@/utils/formatProfileLink";
import { Ionicons } from "@expo/vector-icons";

export default function ProfileScreen() {
  const { width } = useWindowDimensions();
  const itemSize = width / 3 - 4;

  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const {
    data: likedData,
    fetchNextPage: fetchLikedNext,
    hasNextPage: hasLikedNext,
    isFetchingNextPage: fetchingLikedNext,
  } = useLikedPosts();

  const likedPosts = useMemo(() => {
    if (!likedData?.pages?.length) return [];

    return likedData.pages
      .flatMap((p) => p.posts ?? [])
      .map((p) => normalizePost(p))
      .filter((p): p is FeedPost => p !== null);
  }, [likedData?.pages]);

  const {
    posts = [],
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useUserPosts(userId);

  const { data: profile } = useUserProfile(userId);
  const [profileAvatarSource, setProfileAvatarSource] = useState(
    profile?.avatarUrl && profile.avatarUrl.trim()
      ? { uri: profile.avatarUrl }
      : null,
  );

  useEffect(() => {
    setProfileAvatarSource(
      profile?.avatarUrl && profile.avatarUrl.trim()
        ? { uri: profile.avatarUrl }
        : null,
    );
  }, [profile?.avatarUrl]);

  /* ================= FORCE REFRESH ON FOCUS ================= */
  useFocusEffect(
    useCallback(() => {
      if (userId) {
        queryClient.invalidateQueries({ queryKey: ["userProfile", userId] });
        queryClient.invalidateQueries({ queryKey: ["userPosts", userId] });
        queryClient.invalidateQueries({ queryKey: ["likedPosts"] });
      }
    }, [userId]),
  );

  const [activeTab, setActiveTab] = useState<"posts" | "liked">("posts");

  const [videoThumbnails, setVideoThumbnails] = useState<
    Record<string, string>
  >({});

  const postInActive = require("@/assets/images/postsIcon.png");
  const postActive = require("@/assets/images/postIconActive.png");
  const likedPostActive = require("@/assets/images/heartIconActive.png");
  const likedPostInActive = require("@/assets/images/heartIcon.png");

  const settingsIcon = require("@/assets/images/settingsIcon.jpg");
  const shareProfileIcon = require("@/assets/images/shareIcon.jpg");

  const [shareVisible, setShareVisible] = useState(false);

  /* ================= VIDEO THUMBNAILS ================= */

  useEffect(() => {
    if (!posts.length) return;

    let isMounted = true;

    async function generateThumbnails() {
      const thumbnails: Record<string, string> = {};

      await Promise.all(
        posts.map(async (post) => {
          if (post.type !== "media") return;

          const media = post.media?.[0];
          if (!media) return;

          // skip if already exists
          if (videoThumbnails[post.id]) return;

          if (media.type === "video") {
            if (media.thumbnailUrl) {
              thumbnails[post.id] = media.thumbnailUrl;
            } else if (media.url) {
              const generated = await generateVideoThumbnail(media.url);
              if (generated) thumbnails[post.id] = generated;
            }
          }
        }),
      );

      //  prevent unnecessary state updates
      if (isMounted && Object.keys(thumbnails).length > 0) {
        setVideoThumbnails((prev) => ({ ...prev, ...thumbnails }));
      }
    }

    generateThumbnails();

    return () => {
      isMounted = false;
    };
  }, [posts, videoThumbnails]);

  /*================= FILTER =================*/

  const filteredPosts = useMemo(() => {
    if (activeTab === "liked") {
      return likedPosts;
    }
    return posts;
  }, [activeTab, posts, likedPosts]);
  const initials = profile?.username?.slice(0, 2)?.toUpperCase() || "Ur";

  /* ================= DELETE POST ================= */

  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteStatus, setDeleteStatus] = useState<"success" | "failed" | null>(null);
  const [unlikeTarget, setUnlikeTarget] = useState<string | null>(null);
  const [unlikeStatus, setUnlikeStatus] = useState<"success" | "failed" | null>(null);

  const { mutate: deletePost } = useDeletePost();

  const { mutate: removeFromLiked } = useMutation({
    mutationFn: unlikePost,
    onSuccess: () => {
      setUnlikeStatus("success");
      queryClient.invalidateQueries({ queryKey: ["likedPosts"] });
    },
    onError: () => {
      setUnlikeStatus("failed");
    },
  });

  const handlePostLongPress = useCallback(
    (postId: string) => {
      if (activeTab === "liked") {
        setUnlikeTarget(postId);
      } else {
        setDeleteTarget(postId);
      }
    },
    [activeTab],
  );

  const confirmDelete = useCallback(() => {
    if (deleteTarget) {
      deletePost(deleteTarget, {
        onSuccess: () => setDeleteStatus("success"),
        onError: () => setDeleteStatus("failed"),
      });
      setDeleteTarget(null);
    }
  }, [deleteTarget, deletePost]);

  const confirmUnlike = useCallback(() => {
    if (unlikeTarget) {
      removeFromLiked(unlikeTarget);
      setUnlikeTarget(null);
    }
  }, [unlikeTarget, removeFromLiked]);

  /* ================= PULL TO REFRESH ================= */

  const { refreshing, onRefresh } = usePullToRefresh([
    ["userPosts", userId],
    ["userProfile", userId],
  ]);

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
        <AuthPrompt
          message="Login to access this feature"
          buttonText="Login"
          buttonColor={colors.primary}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.white }}
      edges={["top", "left", "right"]}
    >
      {/* HEADER */}
      <XStack>
        <Header
          heading={profile?.username ? `@${profile.username}` : "Profile"}
        />
        <XStack position="absolute" right={10} top={0} bottom={0} alignItems="center" gap={14}>
          <TouchableOpacity
            onPress={() => setShareVisible(true)}
            hitSlop={8}
            accessibilityLabel="Share profile"
          >
            <Image source={shareProfileIcon} width={24} height={24} resizeMode="contain" />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/settings")}
            hitSlop={8}
            accessibilityLabel="Settings"
          >
            <Image source={settingsIcon} width={24} height={24} resizeMode="contain" />
          </TouchableOpacity>
        </XStack>
      </XStack>

      {/* PROFILE INFO */}
      <YStack width={"100%"} gap={"$2"} padding={20}>
        <XStack width={"100%"} justifyContent="space-between" alignItems="flex-start">
          <YStack flexShrink={1} marginRight={12} alignItems="flex-start" gap={"$2"}>
            <Pressable
              disabled={!profileAvatarSource}
              onPress={() =>
                profileAvatarSource &&
                router.push({
                  pathname: "/profileImageViewer",
                  params: { url: profileAvatarSource.uri },
                })
              }
            >
              {profileAvatarSource ? (
                <Image
                  source={profileAvatarSource}
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 40,
                  }}
                  onError={() => {
                    setProfileAvatarSource(null);
                  }}
                />
              ) : (
                <View
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 40,
                    backgroundColor: getColorFromName(profile?.username),
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    fontFamily={"$body"}
                    color="white"
                    fontSize={"$4"}
                    fontWeight="600"
                  >
                    {initials}
                  </Text>
                </View>
              )}
            </Pressable>

            <Text fontFamily={"$body"} fontSize={"$5"} fontWeight="600" numberOfLines={2} ellipsizeMode="tail" style={{ flexShrink: 1 }}>
              {profile?.displayName || profile?.fullName || profile?.username || ""}
            </Text>
          </YStack>

          <TouchableOpacity
            onPress={() => router.push("/profile/edit")}
            style={{
              marginTop: 12,
              backgroundColor: "#eeeeee",
              width: "30%",
              height: "30%",
              borderRadius: 99,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text fontFamily={"$body"} fontSize={13} fontWeight={"400"}>
              Edit profile
            </Text>
          </TouchableOpacity>
        </XStack>

        <Text
          fontFamily={"$body"}
          fontSize={13}
          color={colors.gray}
          fontWeight={"400"}
        >
          {profile?.bio || "No bio yet"}
        </Text>

        <YStack gap={6} marginTop={10}>
          {profile?.location ? (
            <XStack alignItems="center" gap={6}>
              <Ionicons name="location-outline" size={16} color={colors.gray} />
              <Text fontFamily={"$body"} fontSize={13} color={colors.gray}>
                {profile.location}
              </Text>
            </XStack>
          ) : null}
          {profile?.createdAt ? (
            <XStack alignItems="center" gap={6}>
              <Ionicons name="calendar-outline" size={16} color={colors.gray} />
              <Text fontFamily={"$body"} fontSize={13} color={colors.gray}>
                Joined {formatDate(profile.createdAt)}
              </Text>
            </XStack>
          ) : null}
        </YStack>

        {profile?.bioLink ? (
          <TouchableOpacity
            onPress={() => {
              const url = profile.bioLink!.startsWith("http")
                ? profile.bioLink!
                : `https://${profile.bioLink!}`;
              Linking.openURL(url);
            }}
          >
            <XStack alignItems="center" gap={5} marginTop={4}>
              <Ionicons name="link-outline" size={16} color={colors.buttonBlue} />
              <Text
                fontFamily={"$body"}
                fontSize={13}
                color={colors.buttonBlue}
                fontWeight="500"
              >
                {formatProfileLink(profile.bioLink)}
              </Text>
            </XStack>
          </TouchableOpacity>
        ) : null}
      </YStack>

      {/* STATS */}
      <XStack width={"100%"} paddingVertical={10}>
        <YStack alignItems="center" justifyContent="center" width={"33.3%"}>
          <Text fontFamily={"$body"} fontWeight="500" fontSize={"$4"}>
            {profile?.stats?.postsCount ?? posts.length}
          </Text>
          <Text fontFamily={"$body"} fontSize={13} color={colors.gray}>
            Posts
          </Text>
        </YStack>

        <TouchableOpacity
          style={{ width: "33.3%" }}
          onPress={() => router.push("/followers")}
        >
          <YStack alignItems="center" justifyContent="center">
            <Text fontFamily={"$body"} fontWeight="500" fontSize={"$4"}>
              {profile?.stats?.followersCount ?? 0}
            </Text>
            <Text fontFamily={"$body"} fontSize={13} color={colors.gray}>
              Followers
            </Text>
          </YStack>
        </TouchableOpacity>

        <TouchableOpacity
          style={{ width: "33.3%" }}
          onPress={() => router.push("/following")}
        >
          <YStack alignItems="center" justifyContent="center">
            <Text fontFamily={"$body"} fontWeight="500" fontSize={"$4"}>
              {profile?.stats?.followingCount ?? 0}
            </Text>
            <Text fontFamily={"$body"} fontSize={13} color={colors.gray}>
              Following
            </Text>
          </YStack>
        </TouchableOpacity>
      </XStack>

      {/* TABS */}
      <XStack
        width={"50%"}
        alignSelf="center"
        justifyContent="center"
        alignItems="center"
        paddingVertical={10}
        padding={10}
      >
        <TouchableOpacity
          style={{ width: "33.33%", height: "100%", alignItems: "center" }}
          onPress={() => setActiveTab("posts")}
        >
          <Image
            source={activeTab === "posts" ? postActive : postInActive}
            style={{ width: 24, height: 24 }}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={{ width: "33.33%", height: "100%", alignItems: "center" }}
          onPress={() => setActiveTab("liked")}
        >
          <Image
            source={activeTab === "liked" ? likedPostActive : likedPostInActive}
            style={{ width: 24, height: 24 }}
          />
        </TouchableOpacity>
      </XStack>

      {/* CONTENT */}
      <YStack flex={1} marginTop={10}>
        {isLoading ? (
          <YStack flex={1} justifyContent="center" alignItems="center">
            <ActivityIndicator size="large" color={colors.primary} />
          </YStack>
        ) : filteredPosts.length === 0 ? (
          <YStack marginTop={"$7"}>
            {activeTab === "liked" ? (
              <CenteredMessage
                fontFamily={"$body"}
                text="No liked posts yet"
                subtitle="Explore the feed and tap the heart icon to like posts you enjoy."
                actionLabel="Go to Feed"
                onActionPress={() => router.navigate("/(tabs)/feed")}
                fullScreen={false}
              />
            ) : (
              <CenteredMessage
                fontFamily={"$body"}
                text="Your message matters"
                subtitle="Create with intention. Post with purpose."
                actionLabel="Create"
                onActionPress={() => router.navigate("/(tabs)/create")}
                fullScreen={false}
              />
            )}
          </YStack>
        ) : (
          <FlatList
            data={filteredPosts}
            style={{ flex: 1 }}
            keyExtractor={(item) => item.id}
            windowSize={5}
            maxToRenderPerBatch={10}
            removeClippedSubviews={true}
            renderItem={({ item, index }) => (
              <PostThumbnail
                post={item}
                size={itemSize}
                  onPress={() =>
                    router.push({
                      pathname: "/viewer/[postId]",
                      params: {
                        postId: item.id,
                        source: activeTab === "liked" ? "liked" : "user",
                        ...(activeTab !== "liked" && user?.id ? { userId: user.id } : {}),
                        index: String(index),
                      },
                    })
                  }
                onLongPress={() => handlePostLongPress(item.id)}
              />
            )}
            numColumns={3}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            showsVerticalScrollIndicator={false}
            onEndReached={() => {
              if (activeTab === "liked") {
                if (hasLikedNext && !fetchingLikedNext) {
                  fetchLikedNext();
                }
              } else {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
                }
              }
            }}
            onEndReachedThreshold={0.5}
            contentContainerStyle={{
              paddingBottom: 30,
              flexGrow: 1,
            }}
          />
        )}
      </YStack>
      <DeleteConfirmationModal
        visible={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <DeleteConfirmationModal
        visible={unlikeTarget !== null}
        onClose={() => setUnlikeTarget(null)}
        onConfirm={confirmUnlike}
        title="Remove from liked?"
        message="This post will be removed from your liked list."
        confirmText="Remove"
      />

      <SuccessModal
        visible={deleteStatus !== null}
        type={deleteStatus === "success" ? "success" : "failed"}
        title={deleteStatus === "success" ? "Deleted" : "Delete failed"}
        message={deleteStatus === "success" ? "Post has been deleted." : "Could not delete post. Please try again."}
        onClose={() => setDeleteStatus(null)}
        autoClose
        duration={1500}
      />

      <SuccessModal
        visible={unlikeStatus !== null}
        type={unlikeStatus === "success" ? "success" : "failed"}
        title={unlikeStatus === "success" ? "Removed" : "Remove failed"}
        message={unlikeStatus === "success" ? "Post removed from liked list." : "Could not remove post. Please try again."}
        onClose={() => setUnlikeStatus(null)}
        autoClose
        duration={1500}
      />

      <ShareModal
        visible={shareVisible}
        onClose={() => setShareVisible(false)}
        userId={userId}
      />
    </SafeAreaView>
  );
}
