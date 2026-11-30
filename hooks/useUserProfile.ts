import { graphqlRequest } from "@/services/graphQL/graphqlClient";
import { useAuthStore } from "@/store/useAuthStore";
import { UserProfile } from "@/types/userProfile";
import { useQuery } from "@tanstack/react-query";

export const GET_USER_PROFILE = `
query GetUserProfile($userId: String!) {
  userProfile(userId: $userId) {
    id
    username
    displayName
    fullName
    bio
    bioLink
    avatarUrl
    location
    createdAt
    hideLikeCount
    stats { followersCount followingCount postsCount }
    recentPosts {
      stats { savesCount likesCount commentsCount }
      textMessage
      caption
      shareUrl
      scripture { verses { text number } verseEnd verseStart translation book chapter reference }
    }
    viewerState { isFollowing isFollowedBy isOwner }
  }
}
`;

function normalizeUserProfile(raw: any): UserProfile | null {
  if (!raw) return null;

  return {
    ...raw,
    hideLikeCount: raw.hideLikeCount ?? false,
    stats: raw.stats
      ? {
          followersCount: Number(raw.stats.followersCount || 0),
          followingCount: Number(raw.stats.followingCount || 0),
          postsCount: Number(raw.stats.postsCount || 0),
        }
      : undefined,
    recentPosts: raw.recentPosts?.map((post: any) => ({
      stats: post.stats
        ? {
            savesCount: Number(post.stats.savesCount || 0),
            likesCount: Number(post.stats.likesCount || 0),
            commentsCount: Number(post.stats.commentsCount || 0),
          }
        : undefined,
      textMessage: post.textMessage,
      caption: post.caption,
      shareUrl: post.shareUrl,
      scripture: post.scripture
        ? {
            verses: post.scripture.verses?.map((v: any) => ({
              text: v.text,
              number: v.number,
            })),
            verseEnd: post.scripture.verseEnd,
            verseStart: post.scripture.verseStart,
            translation: post.scripture.translation,
            book: post.scripture.book,
            chapter: post.scripture.chapter,
            reference: post.scripture.reference,
          }
        : undefined,
    })),
  };
}

export function useUserProfile(
  userId?: string,
  options?: { enabled?: boolean },
) {
  const token = useAuthStore((s) => s.tokens?.accessToken); 
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  return useQuery<UserProfile | null>({
    queryKey: ["userProfile", userId],
    enabled: !!userId && !!token && !isBootstrapping && options?.enabled !== false,

    refetchOnMount: true,
    refetchOnReconnect: true,

    queryFn: async () => {
      if (!userId) return null;

      const data = await graphqlRequest(GET_USER_PROFILE, { userId });

      return normalizeUserProfile(data?.userProfile);
    },
  });
}
