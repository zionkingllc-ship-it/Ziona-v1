import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Pressable,
  RefreshControl,
  BackHandler,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useRequireCircleMembership } from "@/hooks/useRequireCircleMembership";
import { useCircleMembership } from "@/hooks/useCircles";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image as ExpoImage } from "expo-image";
import { Text, XStack, YStack, Image } from "tamagui";
import { Ionicons } from "@expo/vector-icons";
import { useCirclePostComments } from "@/hooks/useCirclePostComments";
import { useCreateCircleComment } from "@/hooks/useCreateCircleComment";
import { useToggleCircleCommentLike } from "@/hooks/useToggleCircleCommentLike";
import { useDeleteCircleComment } from "@/hooks/useDeleteCircleComment";
import { useCirclePostLike } from "@/hooks/useCirclePostLike";
import { AvatarWithInitials } from "@/components/ui/AvatarWithInitials";
import { cleanAvatarUrl } from "@/services/utils/cleanAvatarUrl";
import { useAuthStore } from "@/store/useAuthStore";
import { useUserProfile } from "@/hooks/useUserProfile";
import * as ImagePicker from "expo-image-picker";
import themeColors from "@/constants/colors";
import SuccessModal from "@/components/ui/modals/successModal";
import { keyboardBehavior } from "@/constants/platform";
import { CircleCommentItem } from "@/components/circles/CircleCommentItem";
import { MentionSuggestions } from "@/components/comments/MentionSuggestions";
import AnchorHtmlText from "@/components/circles/AnchorHtmlText";
import type { MentionUser } from "@/components/comments/MentionSuggestions";
import { fetchCirclePost } from "@/services/graphQL/queries/circles";

const formatDate = (dateString?: string): string => {
  if (!dateString) return "";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const FALLBACK_ANCHOR_IMAGE = require("@/assets/images/anchorBgImage.jpg");

export default function CirclePostDetailScreen() {
  const router = useRouter();

  // Handle back navigation: go back if history exists, otherwise fall back to feed
  const handleBackPress = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)/feed");
  }, [router]);

  // Hardware/device back should go one step back like a normal back button,
  // not exit the app. Fall back to the feed only when there is no history.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (router.canGoBack()) return false;
        handleBackPress();
        return true;
      });
      return () => subscription.remove();
    }, [router, handleBackPress]),
  );

  const { requireAuth } = useRequireAuth();
  const {
    postId,
    circleId,
    userName,
    userAvatar,
    postText,
    postImage,
    postMediaUrl,
    postLikes,
    postLiked,
    postComments,
    postCreatedAt,
    anchorType,
    anchorTitle,
    anchorContent,
    anchorMediaUrl,
    anchorBackgroundImage,
    // Notification params
    openComments,
    commentId,
  } = useLocalSearchParams<{
    postId?: string;
    circleId?: string;
    userName?: string;
    userAvatar?: string;
    postText?: string;
    postImage?: string;
    postMediaUrl?: string;
    postLikes?: string;
    postLiked?: string;
    postComments?: string;
    postCreatedAt?: string;
    anchorType?: string;
    anchorTitle?: string;
    anchorContent?: string;
    anchorMediaUrl?: string;
    anchorBackgroundImage?: string;
    // Notification params
    openComments?: string;
    commentId?: string;
  }>();

  // State for fetching post data when not provided via navigation params
  // (e.g., when navigating from a notification that only provides postId/circleId)
  const [fetchedPost, setFetchedPost] = useState<any | null>(null);

  // Fetch post data from server if not provided via navigation params
  useEffect(() => {
    if (postId && !postText && !postImage && !postMediaUrl) {
      fetchCirclePost(postId)
        .then((post) => {
          if (post) setFetchedPost(post);
        })
        .catch(() => {
          console.warn("[post] failed to fetch circle post", postId);
        });
    }
  }, [postId, postText, postImage, postMediaUrl]);

  // Helper to get post data from either navigation params or fetched data
  const getPostText = () => postText || fetchedPost?.text;
  const getPostImage = () => postImage || fetchedPost?.media?.[0]?.url || fetchedPost?.mediaUrl;
  const getPostMediaUrl = () => postMediaUrl || fetchedPost?.media?.[0]?.url || fetchedPost?.mediaUrl;
  const getUserName = () => userName || fetchedPost?.user?.displayName || fetchedPost?.user?.name || fetchedPost?.user?.username;
  const getUserAvatar = () => userAvatar || fetchedPost?.user?.avatar || fetchedPost?.user?.avatarUrl;
  const getPostCreatedAt = () => postCreatedAt || fetchedPost?.createdAt;
  const getPostLikes = () => postLikes || String(fetchedPost?.likesCount || 0);
  const getPostLiked = () => postLiked || (fetchedPost?.viewerState?.liked ? "1" : "0");
  const getPostComments = () => postComments || String(fetchedPost?.commentsCount || 0);
  const getAnchorType = () => anchorType || fetchedPost?.anchorReference?.anchorType;
  const getAnchorTitle = () => anchorTitle || fetchedPost?.anchorReference?.title;
  const getAnchorContent = () => anchorContent || fetchedPost?.anchorReference?.content;
  const getAnchorMediaUrl = () => anchorMediaUrl || fetchedPost?.anchorReference?.mediaUrl;
  const getAnchorBackgroundImage = () => anchorBackgroundImage || fetchedPost?.anchorReference?.backgroundImage;

  const postTextEffective = getPostText();
  const postImageEffective = getPostImage();
  const postMediaUrlEffective = getPostMediaUrl();
  const userNameEffective = getUserName();
  const userAvatarEffective = getUserAvatar();
  const postCreatedAtEffective = getPostCreatedAt();
  const postLikesEffective = getPostLikes();
  const postLikedEffective = getPostLiked();
  const postCommentsEffective = getPostComments();
  const isVideoEffective = !!postMediaUrlEffective && /\.(mp4|mov|avi|webm|mkv)(\?|$)/i.test(postMediaUrlEffective);

  const [commentText, setCommentText] = useState("");
  const [commentImage, setCommentImage] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<string[]>([]);
  const [postImageError, setPostImageError] = useState(false);
  const [videoThumbError, setVideoThumbError] = useState(false);
  const [anchorImageError, setAnchorImageError] = useState(false);
  const [showPermissionAlert, setShowPermissionAlert] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{ commentId: string; name: string } | null>(null);
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const currentUser = useAuthStore((state) => state.user);
  // The auth-store user (from /auth/me) may omit the avatar; the profile query
  // is the reliable source, so prefer it and fall back to the stored user.
  const { data: myProfile } = useUserProfile(currentUser?.id);
  const myAvatarUrl = cleanAvatarUrl(myProfile?.avatarUrl ?? currentUser?.avatarUrl);
  const { isJoined } = useCircleMembership(circleId || "");

  // Refs for scrolling to comments/comment
  const scrollViewRef = useRef<ScrollView>(null);
  const commentsSectionRef = useRef<View>(null);
  const highlightedCommentId = useRef<string | null>(null);

  // Handle opening comments from notification (openComments=1) and highlighting specific comment
  useEffect(() => {
    if (openComments === "1") {
      // Small delay to allow comments to render
      setTimeout(() => {
        commentsSectionRef.current?.measureInWindow((x, y, width, height) => {
          scrollViewRef.current?.scrollTo({
            y: height,
            animated: true,
          });
        });
      }, 100);
    }
  }, [openComments]);

  // Highlight specific comment when commentId is provided (from notification)
  useEffect(() => {
    if (commentId) {
      highlightedCommentId.current = commentId;
    }
  }, [commentId]);

  const { requireMembership, MembershipModal, isAuthenticated } =
    useRequireCircleMembership(circleId || "", isJoined);

  const detectMention = useCallback((text: string) => {
    const lastAtIndex = text.lastIndexOf("@");
    if (lastAtIndex === -1) return null;
    const textAfterAt = text.slice(lastAtIndex + 1);
    if (textAfterAt.includes(" ") || textAfterAt.includes("\n")) return null;
    return textAfterAt;
  }, []);

  const handleTextChange = useCallback((text: string) => {
    setCommentText(text);
    const mention = detectMention(text);
    setMentionSearch(mention);
  }, [detectMention]);

  const handleSelectUser = useCallback((user: MentionUser) => {
    const lastAtIndex = commentText.lastIndexOf("@");
    if (lastAtIndex !== -1) {
      const textBeforeMention = commentText.slice(0, lastAtIndex);
      const handle = user.username || user.displayName || "";
      const newText = `${textBeforeMention}@${handle} `;
      setCommentText(newText);
    }
    setMentionSearch(null);
  }, [commentText]);

  const { isLiked, likeCount, handleToggleLike, togglingLike } = useCirclePostLike(
    postId || "",
    postLikedEffective === "1",
    Number(postLikesEffective) || 0,
  );

  const {
    data: commentsData,
    isLoading: isLoadingComments,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    refetch: refetchComments,
  } = useCirclePostComments(postId || "");

  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetchComments();
    } catch { console.warn("[post] refresh comments failed"); } finally {
      setRefreshing(false);
    }
  }, [refetchComments]);

  const createCommentMutation = useCreateCircleComment();
  const toggleCommentLikeMutation = useToggleCircleCommentLike();
  const deleteCommentMutation = useDeleteCircleComment();

  const comments = commentsData?.pages?.flatMap((page) => page.comments) || [];

  const handleCreateComment = () => {
    requireMembership(() => handleCreateCommentAction());
  };

  const handleCreateCommentAction = async () => {
    if (!commentText.trim() || posting) return;
    setPosting(true);

    createCommentMutation.mutate(
      {
        postId: postId || "",
        text: commentText,
        parentCommentId: replyingTo?.commentId || undefined,
      },
      {
        onSettled: () => {
          setPosting(false);
          setReplyingTo(null);
        },
        onSuccess: () => {
          setCommentText("");
        },
      }
    );
  };

  const handleLikeComment = (commentId: string, currentLiked: boolean) => {
    requireMembership(() => {
      if (toggleCommentLikeMutation.isPending) return;
      toggleCommentLikeMutation.mutate({ commentId, currentLiked });
    });
  };

  const handleDeleteComment = (commentId: string) => {
    deleteCommentMutation.mutate(commentId);
  };

  const handleReply = (commentId: string, name: string) => {
    requireMembership(() => setReplyingTo({ commentId, name }));
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
    setCommentText("");
  };

  const handleLoadMore = () => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  };

  const handleAnchorMediaTap = () => {
    const effectiveAnchorType = getAnchorType();
    const effectiveAnchorMediaUrl = getAnchorMediaUrl();
    if (effectiveAnchorType === "video" && effectiveAnchorMediaUrl) {
      const path = `/circleVideoViewer?video=${encodeURIComponent(effectiveAnchorMediaUrl)}`;
      router.push(path as any);
    } else if (effectiveAnchorType === "image" && effectiveAnchorMediaUrl) {
      const path = `/circleImageViewer?image=${encodeURIComponent(effectiveAnchorMediaUrl)}`;
      router.push(path as any);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <XStack
        paddingLeft={20}
        paddingRight="$3"
        paddingVertical="$2"
        justifyContent="space-between"
        alignItems="center"
        borderBottomWidth={1}
        borderBottomColor="#EEE"
      >
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text fontSize={16} fontWeight="600">
          Post Details
        </Text>
        <View style={{ width: 24 }} />
      </XStack>

      <KeyboardAvoidingView
        behavior={keyboardBehavior()}
        style={{ flex: 1 }}
      >
        <ScrollView ref={scrollViewRef} style={styles.scrollView} showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <YStack padding="$3" gap="$3">
            <XStack alignItems="center" gap="$2">
              <AvatarWithInitials
                uri={userAvatarEffective}
                name={userNameEffective}
                size={40}
                failedUris={failedAvatarUrls}
                setFailedUris={setFailedAvatarUrls}
              />
              <YStack gap={2}>
                <Text fontSize={14} fontWeight="600">
                  {userNameEffective}
                </Text>
                <Text fontSize={12} color="#888">
                  {formatDate(postCreatedAtEffective)}
                </Text>
              </YStack>
            </XStack>

            {postTextEffective && (
              <Text fontSize={14} color="#333" lineHeight={20}>
                {postTextEffective}
              </Text>
            )}

            {isVideoEffective && postMediaUrlEffective && (
              <Pressable onPress={() => router.push({ pathname: "/postVideoViewer", params: { video: postMediaUrlEffective } })}>
                <View style={{ height: 200, borderRadius: 12, backgroundColor: "#000", justifyContent: "center", alignItems: "center", overflow: "hidden" }}>
                  {(postImageEffective || postMediaUrlEffective) && !videoThumbError ? (
                    <>
                      <ExpoImage source={{ uri: postImageEffective || postMediaUrlEffective }} style={{ width: "100%", height: 200 }} contentFit="cover" onError={() => setVideoThumbError(true)} />
                      <View style={{ position: "absolute", width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center" }}>
                        <Ionicons name="play" size={26} color="#FFF" />
                      </View>
                    </>
                  ) : (
                    <>
                      <Ionicons name="videocam" size={40} color="#FFF" />
                      <Text fontFamily="$body" color="#FFF" fontSize={14}>Tap to view video</Text>
                    </>
                  )}
                </View>
              </Pressable>
            )}

            {!isVideoEffective && (postImageEffective || postMediaUrlEffective) && !postImageError && (
              <Pressable onPress={() => router.push({ pathname: "/circleImageViewer", params: { image: postImageEffective || postMediaUrlEffective } })}>
                <ExpoImage
                  source={{ uri: postImageEffective || postMediaUrlEffective }}
                  style={{ width: "100%", height: 200, borderRadius: 12 }}
                  contentFit="cover"
                  onError={() => setPostImageError(true)}
                />
              </Pressable>
            )}
            {!isVideoEffective && (postImageEffective || postMediaUrlEffective) && postImageError && (
              <View style={{ height: 200, borderRadius: 12, backgroundColor: "#F0F0F0", justifyContent: "center", alignItems: "center" }}>
                <Ionicons name="image-outline" size={40} color="#999" />
                <Text fontFamily="$body" fontSize={13} color="#999" marginTop={4}>Image unavailable</Text>
              </View>
            )}

            {getAnchorType() && (
              <View style={{ paddingLeft: 50 }}>
              {(getAnchorContent() || getAnchorTitle()) ? (
                <Pressable onPress={() => handleAnchorMediaTap()} style={{ width: "100%", alignSelf: "stretch" }}>
                  <View style={{ width: "100%", alignSelf: "stretch", height: 54, minHeight: 54, maxHeight: 54, borderRadius: 12, marginTop: 6, padding: 12, justifyContent: "center", overflow: "hidden" }}>
                    <ExpoImage
                      source={getAnchorBackgroundImage() ? { uri: getAnchorBackgroundImage() } : FALLBACK_ANCHOR_IMAGE}
                      style={StyleSheet.absoluteFillObject}
                      contentFit="cover"
                    />
                    <View style={[StyleSheet.absoluteFillObject, { backgroundColor: "rgba(0,0,0,0.5)" }]} />
                    {getAnchorTitle() && (
                      <Text fontFamily="$body" fontSize={11} color="rgba(255,255,255,0.6)" marginBottom={4}>
                        From {getAnchorTitle()}
                      </Text>
                    )}
                    <AnchorHtmlText
                      html={getAnchorContent() || getAnchorTitle() || ""}
                      contentWidth={Dimensions.get("window").width - 48}
                      numberOfLines={2}
                      baseStyle={{ color: "#F2EDF4", fontSize: 13, lineHeight: 18 }}
                    />
                  </View>
                </Pressable>
              ) : getAnchorType() === "image" && getAnchorMediaUrl() && !anchorImageError ? (
                <Pressable onPress={() => handleAnchorMediaTap()}>
                  <View style={{ height: 54, minHeight: 54, maxHeight: 54, borderRadius: 12, overflow: "hidden", marginTop: 6 }}>
                    <ExpoImage source={{ uri: getAnchorMediaUrl() }} style={{ width: "100%", height: "100%", borderRadius: 12 }} contentFit="cover" onError={() => setAnchorImageError(true)} />
                  </View>
                </Pressable>
              ) : getAnchorType() === "image" && getAnchorMediaUrl() && anchorImageError ? (
                <Pressable onPress={() => handleAnchorMediaTap()}>
                  <View style={{ height: 54, minHeight: 54, maxHeight: 54, borderRadius: 12, marginTop: 6, backgroundColor: "#0B0F2F", justifyContent: "center", alignItems: "center" }}>
                    <Ionicons name="image-outline" size={28} color="#FFF" />
                    <Text fontFamily="$body" color="#FFF" fontSize={11} marginTop={2}>Image unavailable</Text>
                  </View>
                </Pressable>
              ) : getAnchorType() === "video" && getAnchorMediaUrl() ? (
                <Pressable onPress={() => handleAnchorMediaTap()}>
                  <View style={{ height: 54, minHeight: 54, maxHeight: 54, borderRadius: 12, marginTop: 6, backgroundColor: "#000", justifyContent: "center", alignItems: "center", gap: 6 }}>
                    <Ionicons name="videocam" size={24} color="#FFF" />
                    <Text fontFamily="$body" color="#FFF" fontSize={12}>Tap to view video</Text>
                  </View>
                </Pressable>
              ) : null}
              </View>
            )}

            <XStack gap="$4" paddingTop="$2">
              <TouchableOpacity onPress={() => requireMembership(handleToggleLike)} disabled={togglingLike}>
                <XStack alignItems="center" gap="$1">
                  <Ionicons
                    name={isLiked ? "heart" : "heart-outline"}
                    size={16}
                    color={isLiked ? themeColors.primary : "#666"}
                  />
                  <Text fontSize={12} color="#666">
                    {likeCount} {likeCount === 1 ? "like" : "likes"}
                  </Text>
                </XStack>
              </TouchableOpacity>
              <XStack alignItems="center" gap="$1">
                <Ionicons name="chatbubble-outline" size={16} color="#666" />
                <Text fontSize={12} color="#666">
                  {postCommentsEffective} {Number(postCommentsEffective) === 1 ? "comment" : "comments"}
                </Text>
              </XStack>
            </XStack>
          </YStack>

          <YStack paddingHorizontal="$3" paddingVertical="$2" borderTopWidth={1} borderTopColor="#EEE" ref={commentsSectionRef}>
            <Text fontSize={14} fontWeight="600" color="#333">
              Comments
            </Text>
          </YStack>

          {isLoadingComments ? (
            <YStack flex={1} justifyContent="center" alignItems="center" paddingVertical="$4">
              <ActivityIndicator color={themeColors.primary} size="large" />
            </YStack>
          ) : comments.length === 0 ? (
            <YStack paddingHorizontal="$3" paddingVertical="$4" alignItems="center">
              <Text fontSize={14} color="#999">
                No comments yet. Be the first to comment!
              </Text>
            </YStack>
          ) : (
            <YStack paddingHorizontal="$3" gap="$3" paddingVertical="$2">
              {comments.map((comment) => (
                <CircleCommentItem
                  key={comment.id}
                  comment={comment}
                  circleId={circleId || ""}
                  onLike={handleLikeComment}
                  onDelete={handleDeleteComment}
                  onReply={handleReply}
                  isPending={toggleCommentLikeMutation.isPending}
                />
              ))}

              {hasNextPage && (
                <TouchableOpacity
                  onPress={handleLoadMore}
                  disabled={isFetchingNextPage}
                  style={styles.loadMoreButton}
                >
                  {isFetchingNextPage ? (
                    <ActivityIndicator color={themeColors.primary} />
                  ) : (
                    <Text fontSize={13} color={themeColors.primary} fontWeight="600">
                      Load more comments
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </YStack>
          )}

          <View style={{ height: 20 }} />
        </ScrollView>

        <View style={styles.inputContainer}>
          {replyingTo && (
            <XStack paddingHorizontal="$3" paddingVertical="$2" backgroundColor="#f5f5f5" gap="$2" alignItems="center">
              <Text fontSize={12} color="#999">Replying to <Text fontWeight="600">{replyingTo.name}</Text></Text>
              <TouchableOpacity onPress={handleCancelReply}>
                <Text fontSize={12} color="#6C2BD9">Cancel</Text>
              </TouchableOpacity>
            </XStack>
          )}
          {mentionSearch !== null && (
            <MentionSuggestions
              searchText={mentionSearch}
              onSelectUser={handleSelectUser}
              onViewProfile={(user) => requireAuth(() => router.push(`/guest?userId=${user.id}`))}
            />
          )}
          <XStack
            paddingHorizontal="$2"
            paddingVertical="$2"
            gap="$2"
            alignItems="flex-end"
            borderTopWidth={1}
            borderTopColor="#EEE"
          >
            <Pressable
              onPress={() =>
                requireMembership(async () => {
                  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
                  if (status !== "granted") {
                    setShowPermissionAlert(true);
                    return;
                  }
                  const result = await ImagePicker.launchImageLibraryAsync({
                    mediaTypes: ["images"],
                    allowsEditing: true,
                    quality: 0.8,
                  });
                  if (!result.canceled && result.assets?.[0]?.uri) {
                    setCommentImage(result.assets[0].uri);
                  }
                })
              }
              style={{ paddingVertical: 8 }}
            >
              {myAvatarUrl ? (
                <AvatarWithInitials
                  uri={myAvatarUrl}
                  name={currentUser?.displayName || currentUser?.fullName || currentUser?.username}
                  size={28}
                  failedUris={failedAvatarUrls}
                  setFailedUris={setFailedAvatarUrls}
                />
              ) : (
                <AvatarWithInitials
                  uri={null}
                  name={currentUser?.displayName || currentUser?.fullName || currentUser?.username || "You"}
                  size={28}
                  failedUris={failedAvatarUrls}
                  setFailedUris={setFailedAvatarUrls}
                />
              )}
            </Pressable>

            <TextInput
              placeholder={
                isAuthenticated
                  ? replyingTo
                    ? `Reply to ${replyingTo.name}...`
                    : "Add a comment..."
                  : "Login to comment..."
              }
              placeholderTextColor="#999"
              value={commentText}
              onChangeText={handleTextChange}
              style={styles.textInput}
              multiline
              editable={isAuthenticated}
            />

            <TouchableOpacity
              onPress={handleCreateComment}
              disabled={!isAuthenticated || !commentText.trim() || posting}
              style={{ paddingVertical: 8 }}
            >
              <View
                style={{
                  backgroundColor:
                    isAuthenticated && commentText.trim() && !posting
                      ? themeColors.primary
                      : "#CCC",
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 20,
                }}
              >
                {posting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text color="#FFF" fontSize={13}>
                    Post
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </XStack>
        </View>
      </KeyboardAvoidingView>

      <SuccessModal
        visible={showPermissionAlert}
        onClose={() => setShowPermissionAlert(false)}
        title="Permission required"
        message="Please grant media library access in Settings to attach images."
        type="warning"
        autoClose={false}
        withButton
        buttonText="OK"
        onButtonPress={() => setShowPermissionAlert(false)}
      />
      {MembershipModal}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFF",
  },
  scrollView: {
    flex: 1,
  },
  inputContainer: {
    backgroundColor: "#FFF",
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: "#333",
    paddingVertical: 8,
    minHeight: 36,
    maxHeight: 120,
  },
  loadMoreButton: {
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
