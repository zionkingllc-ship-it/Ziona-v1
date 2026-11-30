import { graphqlRequest } from "@/services/graphQL/graphqlClient";

export type FollowUser = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  isFollowing?: boolean;
  isFollowedBy?: boolean;
};

export type FollowersResponse = {
  hasMore: boolean;
  users: FollowUser[];
};

export type FollowingResponse = {
  hasMore: boolean;
  users: FollowUser[];
};

export type FriendsListResponse = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  fullName?: string;
}[];

export type SuggestedCreator = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  bio?: string;
};

export type SuggestedCreatorsResponse = SuggestedCreator[];

export type SearchUsersResponse = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  fullName?: string;
}[];

export async function getFollowers(
  userId: string,
  cursor?: string
): Promise<FollowersResponse> {
  const query = `
    query GetFollowers($userId: String!, $cursor: String) {
      followers(userId: $userId, cursor: $cursor, limit: 20) {
        hasMore
        nextCursor
        users {
          id
          username
          displayName
          avatarUrl
          isFollowing
        }
      }
    }
  `;

  const data = await graphqlRequest(query, { userId, cursor });
  const result = data?.followers;

  if (!result) return { hasMore: false, users: [] };

  return {
    hasMore: result.hasMore ?? false,
    users: (result.users ?? []).map((u: any) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      isFollowing: u.isFollowing ?? false,
      isFollowedBy: false,
    })),
  };
}

export async function getFollowing(
  userId: string,
  cursor?: string
): Promise<FollowingResponse> {
  const query = `
    query GetFollowing($userId: String!, $cursor: String) {
      following(userId: $userId, cursor: $cursor, limit: 20) {
        hasMore
        nextCursor
        users {
          id
          username
          displayName
          avatarUrl
          isFollowing
        }
      }
    }
  `;

  const data = await graphqlRequest(query, { userId, cursor });
  const result = data?.following;

  if (!result) return { hasMore: false, users: [] };

  return {
    hasMore: result.hasMore ?? false,
    users: (result.users ?? []).map((u: any) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      isFollowing: u.isFollowing ?? false,
      isFollowedBy: false,
    })),
  };
}

export async function getFriendsList(
  search?: string
): Promise<FriendsListResponse> {
  const query = `
    query GetFriendsList($search: String) {
      friendsList(search: $search) {
        id
        username
        displayName
        avatarUrl
        fullName
      }
    }
  `;

  const data = await graphqlRequest(query, { search });
  return data?.friendsList ?? [];
}

export async function getSuggestedCreators(limit: number = 10): Promise<SuggestedCreatorsResponse> {
  const query = `
    query GetSuggestedCreators($limit: Int) {
      suggestedCreators(limit: $limit) {
        id
        username
        displayName
        avatarUrl
        bio
      }
    }
  `;

  const data = await graphqlRequest(query, { limit });
  return data?.suggestedCreators ?? [];
}

export async function searchUsers(query: string): Promise<SearchUsersResponse> {
  const gql = `
    query SearchUsers($search: String!) {
      friendsList(search: $search) {
        id
        username
        displayName
        avatarUrl
        fullName
      }
    }
  `;

  let data: any;
  try {
    data = await graphqlRequest(gql, { search: query });
  } catch (err) {
    console.error("[searchUsers] graphqlRequest threw:", err instanceof Error ? err.message : err, "stack:", err instanceof Error ? err.stack : undefined);
    throw err;
  }

  const results = data?.friendsList ?? [];

  return results;
}

export type MentionSearchUser = {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
};

/**
 * Global user search for @mentions. Uses the backend `searchCreators` (matches
 * username + name across all users, excludes the viewer), so mentions are not
 * limited to the current user's followers/following.
 */
export async function searchCreatorsForMention(
  query: string,
  limit: number = 20,
): Promise<MentionSearchUser[]> {
  const gql = `
    query SearchCreators($query: String!, $pageSize: Int) {
      searchCreators(query: $query, pageSize: $pageSize) {
        creators {
          id
          username
          displayName
          avatarUrl
        }
      }
    }
  `;

  const data = await graphqlRequest(gql, { query, pageSize: limit });
  const creators = data?.searchCreators?.creators ?? [];

  return creators.map((u: any) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
  }));
}
