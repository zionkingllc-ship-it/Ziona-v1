import BaseModal from "@/components/ui/modals/BaseModal";
import { AvatarWithInitials } from "@/components/ui/AvatarWithInitials";
import colors from "@/constants/colors";
import { useCreateComment } from "@/hooks/useCreateComment";
import { usePostComments } from "@/hooks/usePostComments";
import { useToggleCommentLike } from "@/hooks/useToggleCommentLike";
import { useCommentReplies, useReplyLike } from "@/hooks/useCommentReplies";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import MentionText from "./MentionText";
import { MentionSuggestions } from "./MentionSuggestions";
import CommentInputBar from "./CommentInputBar";
import { Heart } from "@tamagui/lucide-icons";
import { Ionicons } from "@expo/vector-icons";
import { Comment, deleteComment as deleteCommentService } from "@/services/graphQL/mutation/actions/comments";
import { cleanAvatarUrl } from "@/services/utils/cleanAvatarUrl";
import { reportContent, ReportReason } from "@/services/graphQL/mutation/actions/report";
import { patchCommentCountAcrossQueries } from "@/services/graphQL/queries/actions/commentCache";
import OptionsModal from "@/components/ui/modals/OptionsModal";
import ConfirmReportModal from "@/components/ui/modals/ConfirmReportModal";
import ReportReasonsModal from "@/components/ui/modals/ReportReasonsModal";
import OtherReportModal from "@/components/ui/modals/OtherReportModal";
import SuccessModal from "@/components/ui/modals/successModal";
import DeleteConfirmationModal from "@/components/ui/modals/DeleteConfirmationModal";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Dimensions,
  FlatList,
  InteractionManager,
  Keyboard,
  Platform,
  Pressable,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Image, Text, View, XStack, YStack } from "tamagui";

const { height } = Dimensions.get("window");
const IS_IOS = Platform.OS === "ios";
const likeIconActive = require("@/assets/images/likeIcon2.png");

type Props = {
  visible: boolean;
  onClose: () => void;
  postId: string;
};


interface MentionUser {
  id: string;
  username: string;
  displayName?: string | null;
  fullName?: string | null;
  avatarUrl?: string | null;
}

interface ReplyState {
  commentId: string | null;
  username: string | null;
  displayName: string | null;
}

type MenuTarget =
  | { type: "comment"; id: string; isOwner: boolean }
  | { type: "reply"; commentId: string; replyId: string; isOwner: boolean }
  | null;

export function CommentsSheet({ visible, onClose, postId }: Props) {
  const { requireAuth, AuthModal } = useRequireAuth();
  const inputRef = useRef<TextInput>(null);
  // iOS only: the send tap can blur the field, so any blur during the send
  // window is immediately undone, and a dropped keyboard is re-opened after
  // the hide animation. Android needs neither: keeping the IME up there is a
  // tap-delivery problem, handled by keyboardShouldPersistTaps on the list
  // that hosts this Modal (PostViewerEngine), not by focus juggling.
  const keepFocusOnBlur = useRef(false);
  const wantFocusAfterHide = useRef(false);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // isPending only flips on the next render, so a fast double tap could post
  // twice before the button disables. This ref closes that window.
  const sendLock = useRef(false);
  const disarmFocusGuard = useCallback(() => {
    keepFocusOnBlur.current = false;
    wantFocusAfterHide.current = false;
    if (focusTimer.current) {
      clearTimeout(focusTimer.current);
      focusTimer.current = null;
    }
  }, []);
  const goToProfile = useCallback((userId: string) => {
    // Open the full-screen guest profile route so the profile fills the screen
    // and its picture viewer works (an in-sheet overlay can't do either).
    disarmFocusGuard();
    inputRef.current?.blur();
    requireAuth(() => {
      onClose();
      router.push(`/guest?userId=${userId}`);
    });
  }, [requireAuth, disarmFocusGuard, onClose]);
  const [inputValue, setInputValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<string[]>([]);
  const [mentionSearch, setMentionSearch] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ReplyState>({ commentId: null, username: null, displayName: null });
  const [menuTarget, setMenuTarget] = useState<MenuTarget>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [reasonsVisible, setReasonsVisible] = useState(false);
  const [otherVisible, setOtherVisible] = useState(false);
  const [reportSuccessVisible, setReportSuccessVisible] = useState(false);
  const [reportFailedVisible, setReportFailedVisible] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MenuTarget>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const queryClient = useQueryClient();

  useEffect(() => {
    const didShow = Keyboard.addListener("keyboardDidShow", (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    // iOS reports the keyboard before it animates, so the footer can follow
    // it instead of jumping when the animation ends.
    const willShow = IS_IOS
      ? Keyboard.addListener("keyboardWillShow", (event) => {
          setKeyboardHeight(event.endCoordinates.height);
        })
      : null;

    const didHide = Keyboard.addListener("keyboardDidHide", () => {
      // iOS ignores focus() while the hide animation runs, so re-open once the
      // keyboard is actually gone. Android never dismisses on send once the
      // host list persists taps, so there is nothing to undo there.
      if (IS_IOS && wantFocusAfterHide.current) {
        wantFocusAfterHide.current = false;
        // Keep the footer padding for the moment the IME is away, otherwise
        // the sheet visibly drops and pops back up. The 600ms send timer
        // clears it if the keyboard does not return.
        inputRef.current?.focus();
        return;
      }
      setKeyboardHeight(0);
    });

    const willHide = IS_IOS
      ? Keyboard.addListener("keyboardWillHide", () => {
          if (!wantFocusAfterHide.current) setKeyboardHeight(0);
        })
      : null;

    return () => {
      [didShow, willShow, didHide, willHide].forEach((subscription) =>
        subscription?.remove(),
      );
    };
  }, []);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = usePostComments(postId, visible);
  const createCommentMutation = useCreateComment();
  const toggleLikeMutation = useToggleCommentLike();
  const replyLikeMutation = useReplyLike();

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) => deleteCommentService(commentId),
    onSuccess: (_data, commentId) => {
      queryClient.setQueryData(["postComments", postId], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page: any) => ({
            ...page,
            comments: page.comments
              .filter((c: any) => c.id !== commentId)
              .map((c: any) => {
                const hadReply = (c.replies || []).some((r: any) => r.id === commentId);
                return {
                  ...c,
                  replies: (c.replies || []).filter((r: any) => r.id !== commentId),
                  stats: hadReply
                    ? { ...c.stats, repliesCount: Math.max(0, (c.stats?.repliesCount || 0) - 1) }
                    : c.stats,
                };
              }),
          })),
        };
      });
      patchCommentCountAcrossQueries(queryClient, { postId, delta: -1 });
    },
  });

  const comments = data?.pages?.flatMap((page) => page.comments) || [];

  const mentionMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of comments) {
      if (c.user?.username && c.user?.id) map[c.user.username] = c.user.id;
      for (const r of c.replies || []) {
        if (r.user?.username && r.user?.id) map[r.user.username] = r.user.id;
      }
    }
    return map;
  }, [comments]);

  const detectMention = useCallback((text: string) => {
    const lastAtIndex = text.lastIndexOf("@");
    if (lastAtIndex === -1) return null;
    const textAfterAt = text.slice(lastAtIndex + 1);
    if (textAfterAt.includes(" ") || textAfterAt.includes("\n")) {
      return null;
    }
    return textAfterAt;
  }, []);

  const handleTextChange = useCallback((text: string) => {
    setInputValue(text);
    const mention = detectMention(text);
    setMentionSearch(mention);
  }, [detectMention]);

  const handleSelectUser = useCallback((user: MentionUser) => {
    const lastAtIndex = inputValue.lastIndexOf("@");
    if (lastAtIndex !== -1) {
      const textBeforeMention = inputValue.slice(0, lastAtIndex);
      const handle = user.username || user.displayName || "";
      const newText = `${textBeforeMention}@${handle} `;
      setInputValue(newText);
    }
    setMentionSearch(null);
    InteractionManager.runAfterInteractions(() => {
      inputRef.current?.focus();
    });
  }, [inputValue]);

  const toggleLike = useCallback((commentId: string, isLiked?: boolean) => {
    if (toggleLikeMutation.isPending) return;
    let liked = isLiked;
    if (liked === undefined) {
      const comment = comments.find((c: any) => c.id === commentId);
      liked = comment?.viewerState?.liked ?? false;
    }
    toggleLikeMutation.mutate({ commentId, isLiked: !!liked });
  }, [comments, toggleLikeMutation]);

  const toggleReplyLike = useCallback((commentId: string, replyId: string, isLiked?: boolean) => {
    if (replyLikeMutation.isPending) return;
    let liked = isLiked;
    if (liked === undefined) {
      const parent = comments.find((c: any) => c.id === commentId);
      const reply = parent?.replies?.find((r: any) => r.id === replyId);
      liked = reply?.viewerState?.liked ?? false;
    }
    replyLikeMutation.mutate({ postId, commentId, replyId, isLiked: !!liked });
  }, [comments, postId, replyLikeMutation]);

  const startReply = useCallback((commentId: string, username: string, displayName: string) => {
    setReplyingTo({ commentId, username, displayName });
    setInputValue(`@${username} `);
    inputRef.current?.focus();
  }, []);

  const cancelReply = useCallback(() => {
    setReplyingTo({ commentId: null, username: null, displayName: null });
    setInputValue("");
  }, []);

  const handleInputFocus = useCallback(() => {
    setIsFocused(true);
  }, []);
  useEffect(() => () => disarmFocusGuard(), [disarmFocusGuard]);
  const handleInputBlur = useCallback(() => {
    // Only the iOS send flow yanks focus back. Taps anywhere else (list,
    // footer background, overlays) dismiss the keyboard normally. Android
    // recovers from a dropped IME in the keyboardDidHide listener instead,
    // because refocusing here fights the IME.
    if (IS_IOS && keepFocusOnBlur.current) {
      inputRef.current?.focus();
      return;
    }
    setIsFocused(false);
  }, []);

  const addComment = useCallback(() => {
    const text = inputValue.trim();
    if (!text || sendLock.current) return;
    sendLock.current = true;

    // Keep keyboard up: never blur/dismiss on send.
    // iOS: re-assert focus across the paint and keyboard-transition windows.
    // Android: leave focus alone; the host list keeps the tap from dismissing
    // the IME, and forcing focus there fights it.
    const parentId = replyingTo.commentId;
    const prevReplying = { ...replyingTo };
    if (IS_IOS) {
      keepFocusOnBlur.current = true;
      wantFocusAfterHide.current = true;
      inputRef.current?.focus();
    }
    setInputValue("");
    setReplyingTo({ commentId: null, username: null, displayName: null });
    setMentionSearch(null);
    if (IS_IOS) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      const keyboardVisible = Keyboard.isVisible();
      disarmFocusGuard();
      if (!keyboardVisible) setKeyboardHeight(0);
    }, 600);

    createCommentMutation.mutate(
      { postId, text, parentCommentId: parentId || undefined },
      {
        onSuccess: () => {
          if (IS_IOS) inputRef.current?.focus();
        },
        onError: (err: any) => {
          console.log("[CommentsSheet] createComment error", err?.message, err);
          setInputValue(text);
          setReplyingTo(prevReplying);
          if (IS_IOS) {
            requestAnimationFrame(() => {
              inputRef.current?.focus();
            });
          }
        },
        onSettled: () => {
          sendLock.current = false;
          if (IS_IOS) {
            inputRef.current?.focus();
            disarmFocusGuard();
          }
        },
      },
    );
  }, [inputValue, replyingTo, postId, createCommentMutation, disarmFocusGuard]);

  const toggleReplies = useCallback((commentId: string) => {
    setExpandedReplies((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(commentId)) {
        newSet.delete(commentId);
      } else {
        newSet.add(commentId);
      }
      return newSet;
    });
  }, []);

  const openMenu = useCallback((target: MenuTarget) => {
    // Deliberate handoff: the options menu is about to cover the sheet.
    disarmFocusGuard();
    inputRef.current?.blur();
    requireAuth(() => setMenuTarget(target));
  }, [requireAuth, disarmFocusGuard]);

  const renderCommentItem = useCallback(({ item }: { item: Comment }) => (
    <MemoCommentItem
      comment={item}
      mentionMap={mentionMap}
      expandedComments={expandedComments}
      setExpandedComments={setExpandedComments}
      expandedReplies={expandedReplies}
      toggleReplies={toggleReplies}
      failedAvatarUrls={failedAvatarUrls}
      setFailedAvatarUrls={setFailedAvatarUrls}
      toggleLike={toggleLike}
      toggleReplyLike={toggleReplyLike}
      startReply={startReply}
      likeDisabled={toggleLikeMutation.isPending}
      onViewProfile={goToProfile}
      onOpenMenu={openMenu}
    />
  ), [
    mentionMap,
    expandedComments,
    expandedReplies,
    toggleReplies,
    failedAvatarUrls,
    toggleLike,
    toggleReplyLike,
    startReply,
    toggleLikeMutation.isPending,
    goToProfile,
    openMenu,
  ]);

  const handleDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.type === "comment" ? deleteTarget.id : deleteTarget.replyId;
    deleteMutation.mutate(id);
    setDeleteTarget(null);
  };

  const submitReport = (reason: ReportReason, description?: string) => {
    const commentId =
      menuTarget?.type === "comment"
        ? menuTarget.id
        : menuTarget?.type === "reply"
          ? menuTarget.replyId
          : undefined;
    reportContent(reason, postId, commentId, description)
      .then(() => {
        setReportSuccessVisible(true);
      })
      .catch(() => {
        setReportFailedVisible(true);
      });
  };

  const handleClose = useCallback(() => {
    // Closing on purpose: do not let a pending send window resurrect the
    // keyboard as the sheet goes away.
    disarmFocusGuard();
    onClose();
  }, [onClose, disarmFocusGuard]);

  return (
    <BaseModal visible={visible} onClose={handleClose} alignBottom>
      <View
        style={{
          height: height * 0.7,
          backgroundColor: "white",
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
          overflow: "visible",
          zIndex: 100000,
          elevation: 100000,
        }}
      >
        {/* Flex column: footer sits in-flow below the list (no overlap), and
            manual bottom padding tracks the keyboard — KAV does not respond
            inside this transparent Modal, so it cannot be used here. */}
        <View style={{ flex: 1, paddingBottom: keyboardHeight }}>
          <View style={{ flex: 1 }}>
            <YStack padding="$4" borderBottomWidth={1} borderColor="#eee" alignItems="center">
              <Text fontFamily={"$body"} fontWeight="600" fontSize="$4">
                Comments
              </Text>
            </YStack>

            <View style={{ flex: 1 }}>
              <FlatList
                data={comments}
                keyExtractor={(item) => item.id}
                keyboardDismissMode="none"
                keyboardShouldPersistTaps="always"
                contentContainerStyle={{ padding: 16 }}
                renderItem={renderCommentItem}
                onEndReached={() => hasNextPage && fetchNextPage()}
                onEndReachedThreshold={0.5}
                ListFooterComponent={isFetchingNextPage ? <ActivityIndicator style={{ padding: 10 }} /> : null}
              />
            </View>
          </View>

          <YStack borderTopWidth={1} borderColor="#eee">
            {mentionSearch !== null && (
              <MentionSuggestions
                searchText={mentionSearch}
                onSelectUser={handleSelectUser}
                onViewProfile={(user) => goToProfile(user.id)}
              />
            )}

            <CommentInputBar
              ref={inputRef}
              value={inputValue}
              onChangeText={handleTextChange}
              onSend={addComment}
              sending={createCommentMutation.isPending}
              replyName={replyingTo.displayName || replyingTo.username}
              onCancelReply={cancelReply}
              isFocused={isFocused}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
            />
          </YStack>
        </View>
      </View>

      <OptionsModal
        visible={!!menuTarget}
        onClose={() => setMenuTarget(null)}
        onReportPost={() => {
          setMenuTarget(null);
          setConfirmVisible(true);
        }}
        onReportComment={() => {
          setMenuTarget(null);
          setConfirmVisible(true);
        }}
        onDelete={() => {
          setDeleteTarget(menuTarget);
          setMenuTarget(null);
        }}
        isOwner={menuTarget?.type === "comment" ? menuTarget.isOwner : menuTarget?.isOwner}
      />

      <ConfirmReportModal
        visible={confirmVisible}
        contentType="comment"
        onClose={() => setConfirmVisible(false)}
        onConfirm={() => {
          setConfirmVisible(false);
          setReasonsVisible(true);
        }}
      />

      <ReportReasonsModal
        visible={reasonsVisible}
        onClose={() => setReasonsVisible(false)}
        onSelectReason={(reason) => {
          setReasonsVisible(false);
          submitReport(reason as ReportReason);
        }}
        onSelectOther={() => {
          setReasonsVisible(false);
          setOtherVisible(true);
        }}
      />

      <OtherReportModal
        visible={otherVisible}
        onClose={() => setOtherVisible(false)}
        onSubmit={(description) => {
          setOtherVisible(false);
          submitReport("OTHER" as ReportReason, description);
        }}
      />

      <SuccessModal
        visible={reportSuccessVisible}
        onClose={() => setReportSuccessVisible(false)}
        title="Report Submitted"
        message="Thank you for your report. We'll review it shortly."
        autoClose
      />

      <SuccessModal
        visible={reportFailedVisible}
        onClose={() => setReportFailedVisible(false)}
        title="Something went wrong"
        message="Please try again later."
        type="failed"
        autoClose
      />

      <DeleteConfirmationModal
        visible={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete comment"
        message="Are you sure you want to delete this comment? This cannot be undone."
        confirmText="Delete"
      />

      {AuthModal}
    </BaseModal>
  );
}

function CommentItem({
  comment,
  mentionMap,
  expandedComments,
  setExpandedComments,
  expandedReplies,
  toggleReplies,
  failedAvatarUrls,
  setFailedAvatarUrls,
  toggleLike,
  toggleReplyLike,
  startReply,
  likeDisabled,
  onViewProfile,
  onOpenMenu,
}: {
  comment: Comment;
  mentionMap: Record<string, string>;
  expandedComments: Set<string>;
  setExpandedComments: React.Dispatch<React.SetStateAction<Set<string>>>;
  expandedReplies: Set<string>;
  toggleReplies: (id: string) => void;
  failedAvatarUrls: string[];
  setFailedAvatarUrls: React.Dispatch<React.SetStateAction<string[]>>;
  toggleLike: (id: string, isLiked?: boolean) => void;
  toggleReplyLike: (commentId: string, replyId: string, isLiked?: boolean) => void;
  startReply: (id: string, username: string, displayName: string) => void;
  likeDisabled: boolean;
  onViewProfile: (userId: string) => void;
  onOpenMenu: (target: MenuTarget) => void;
}) {
  const isExpanded = expandedComments.has(comment.id);
  const areRepliesExpanded = expandedReplies.has(comment.id);
  const shouldTruncate = comment.text.length > 80;
  const displayText = isExpanded || !shouldTruncate ? comment.text : comment.text.slice(0, 80) + "...";

  return (
    <View paddingVertical="$3" borderBottomWidth={1} borderBottomColor="#f0f0f0">
      <XStack justifyContent="space-between">
        <XStack gap="$2" flex={1}>
          <Pressable onPress={() => comment.user?.id && onViewProfile(comment.user.id)}>
            <AvatarWithInitials
              uri={cleanAvatarUrl(comment.user?.avatarUrl)}
              name={comment.user?.displayName || comment.user?.username}
              size={36}
              failedUris={failedAvatarUrls}
              setFailedUris={setFailedAvatarUrls}
            />
          </Pressable>
          <YStack flex={1}>
            <XStack gap="$2" alignItems="center">
              <Pressable onPress={() => comment.user?.id && onViewProfile(comment.user.id)}>
                <Text fontWeight="600" fontFamily="$body" fontSize={14}>{comment.user?.displayName || comment.user?.username || "User"}</Text>
              </Pressable>
              <Text color="#999" fontFamily="$body" fontSize={11}>{formatDate(comment.createdAt)}</Text>
            </XStack>

            <MentionText
              text={displayText}
              mentionMap={mentionMap}
              fontSize={13}
              onPressMention={onViewProfile}
            />

            {shouldTruncate && !isExpanded && (
              <TouchableOpacity onPress={() => setExpandedComments((prev) => new Set([...prev, comment.id]))}>
                <Text fontSize={12} fontFamily="$body" color="#836F8B">more</Text>
              </TouchableOpacity>
            )}

            {isExpanded && shouldTruncate && (
              <TouchableOpacity onPress={() => setExpandedComments((prev) => { const n = new Set(prev); n.delete(comment.id); return n; })}>
                <Text fontSize={12} fontFamily="$body" color="#836F8B">less</Text>
              </TouchableOpacity>
            )}

            <XStack marginTop={12} gap={15}>
              <TouchableOpacity
                onPress={() => startReply(
                  comment.id,
                  comment.user?.username || "User",
                  comment.user?.displayName || comment.user?.username || "User",
                )}
                style={{ width: 40, height: 15, borderRadius: 4, justifyContent: "center", alignItems: "center" }}
              >
                <Text fontSize={12} fontFamily="$body" color="#836F8B">Reply</Text>
              </TouchableOpacity>

              {comment.stats?.repliesCount > 0 && (
                <TouchableOpacity onPress={() => toggleReplies(comment.id)} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                  <Text fontSize={12} fontFamily="$body" color="#836F8B">
                    {areRepliesExpanded ? "Hide" : "View"} Replies ({comment.stats?.repliesCount})
                  </Text>
                  <Ionicons name={areRepliesExpanded ? "chevron-up" : "chevron-down"} size={12} color="#836F8B" />
                </TouchableOpacity>
              )}
            </XStack>

            {areRepliesExpanded && (
              <View marginTop="$2" marginLeft="$2">
                {comment.replies?.map((reply) => (
                  <ReplyItem
                    key={reply.id}
                    reply={reply}
                    mentionMap={mentionMap}
                    failedAvatarUrls={failedAvatarUrls}
                    setFailedAvatarUrls={setFailedAvatarUrls}
                    toggleLike={() => toggleReplyLike(comment.id, reply.id, !!reply.viewerState?.liked)}
                    startReply={startReply}
                    onViewProfile={onViewProfile}
                    onOpenMenu={onOpenMenu}
                    commentId={comment.id}
                  />
                ))}
              </View>
            )}
          </YStack>
        </XStack>

        <Pressable style={{ alignSelf: "flex-start" }} onPress={() => toggleLike(comment.id, !!comment.viewerState?.liked)} disabled={likeDisabled}>
          {comment.viewerState?.liked ? (
            <Image source={likeIconActive} width={20} height={20} />
          ) : (
            <Heart size={20} color={colors.primary} />
          )}
          <Text fontSize={10} fontFamily="$body" textAlign="center">{comment.stats?.likesCount || 0}</Text>
        </Pressable>
      </XStack>
    </View>
  );
}

const MemoCommentItem = React.memo(CommentItem);

function ReplyItem({
  reply,
  mentionMap,
  failedAvatarUrls,
  setFailedAvatarUrls,
  toggleLike,
  startReply,
  onViewProfile,
  onOpenMenu,
  commentId,
}: {
  reply: any;
  mentionMap: Record<string, string>;
  failedAvatarUrls: string[];
  setFailedAvatarUrls: React.Dispatch<React.SetStateAction<string[]>>;
  toggleLike: () => void;
  startReply: (id: string, username: string, displayName: string) => void;
  onViewProfile: (userId: string) => void;
  onOpenMenu: (target: MenuTarget) => void;
  commentId: string;
}) {
  return (
    <XStack gap="$2" marginTop="$2" alignItems="flex-start">
      <Pressable onPress={() => reply.user?.id && onViewProfile(reply.user.id)}>
        <AvatarWithInitials
          uri={cleanAvatarUrl(reply.user?.avatarUrl)}
          name={reply.user?.displayName || reply.user?.username}
          size={28}
          failedUris={failedAvatarUrls}
          setFailedUris={setFailedAvatarUrls}
        />
      </Pressable>
      <YStack flex={1}>
        <XStack gap="$2" alignItems="center">
          <Pressable onPress={() => reply.user?.id && onViewProfile(reply.user.id)}>
            <Text fontWeight="600" fontFamily="$body" fontSize={13}>{reply.user?.displayName || reply.user?.username || "User"}</Text>
          </Pressable>
          <Text color="#999" fontFamily="$body" fontSize={10}>{formatDate(reply.createdAt)}</Text>
        </XStack>
        <MentionText
          text={reply.text}
          mentionMap={mentionMap}
          fontSize={12}
          onPressMention={onViewProfile}
        />
      </YStack>
      <Pressable onPress={toggleLike}>
        {reply.viewerState?.liked ? (
          <Image source={likeIconActive} width={16} height={16} />
        ) : (
          <Heart size={16} color={colors.primary} />
        )}
        <Text fontSize={9} fontFamily="$body" textAlign="center">{reply.stats?.likesCount || 0}</Text>
      </Pressable>
    </XStack>
  );
}

function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "now";
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24) return `${diffHours}h`;
    if (diffDays < 7) return `${diffDays}d`;
    return date.toLocaleDateString();
  } catch {
    return "";
  }
}
