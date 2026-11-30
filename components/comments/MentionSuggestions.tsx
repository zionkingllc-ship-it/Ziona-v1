import { Text, View } from "tamagui";
import { TouchableOpacity } from "react-native";
import colors from "@/constants/colors";
import { useMemo, useState, useEffect } from "react";
import { FlatList, StyleSheet } from "react-native";
import {
  getFollowers,
  getFollowing,
  searchCreatorsForMention,
} from "@/services/graphQL/queries/follow";
import { useAuthStore } from "@/store/useAuthStore";
import { AvatarWithInitials } from "@/components/ui/AvatarWithInitials";

export interface MentionUser {
  id: string;
  username: string;
  displayName?: string | null;
  fullName?: string | null;
  avatarUrl?: string | null;
}

interface Props {
  searchText: string;
  onSelectUser: (user: MentionUser) => void;
  onViewProfile?: (user: MentionUser) => void;
}

export function MentionSuggestions({ searchText, onSelectUser, onViewProfile }: Props) {
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedAvatarUrls, setFailedAvatarUrls] = useState<string[]>([]);
  const currentUserId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    if (!currentUserId) {
      setUsers([]);
      return;
    }

    const query = searchText.toLowerCase().trim();

    // Empty query: nothing to suggest.
    if (!query) {
      setUsers([]);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);

    // A single character is too broad for the global search (the backend
    // requires 2+ chars to avoid a full-table scan), so for one letter we
    // search the current user's connections locally. Two or more characters use
    // the global `searchCreators` search.
    const loadConnections = async () => {
      const userId = currentUserId;
      const [followersRes, followingRes] = await Promise.all([
        getFollowers(userId),
        getFollowing(userId),
      ]);

      const matches = (u: {
        username?: string | null;
        displayName?: string | null;
        fullName?: string | null;
      }) => {
        const fields = [u.displayName, u.fullName, u.username];
        return fields.some((f) => (f ?? "").toLowerCase().includes(query));
      };

      const merged = new Map<string, MentionUser>();
      for (const u of [...(followersRes.users ?? []), ...(followingRes.users ?? [])]) {
        if (matches(u)) {
          merged.set(u.id, {
            id: u.id,
            username: u.username,
            displayName: u.displayName,
            fullName: (u as any).fullName ?? null,
            avatarUrl: u.avatarUrl,
          });
        }
      }
      return Array.from(merged.values());
    };

    const request =
      query.length === 1
        ? loadConnections()
        : searchCreatorsForMention(query);

    request
      .then((results) => {
        if (active) setUsers(results);
      })
      .catch(() => {
        if (active) setUsers([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchText, currentUserId]);

  const displayUsers = useMemo(() => {
    const sliced = users.slice(0, 8);
    return sliced;
  }, [users]);

  // Full name is the primary identity now; fall back to @username only when
  // no name is available.
  const labelFor = (u: MentionUser) =>
    u.displayName?.trim() || u.fullName?.trim() || `@${u.username}`;

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text fontFamily="$body" fontSize={12} color={colors.gray}>
          Searching...
        </Text>
      </View>
    );
  }

  if (displayUsers.length === 0) {
    if (!searchText.trim()) return null;
    return (
      <View style={styles.container}>
        <Text fontFamily="$body" fontSize={12} color={colors.gray}>
          No users found
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={displayUsers}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.userItem}
            onPress={() => onSelectUser(item)}
            onLongPress={() => onViewProfile?.(item)}
          >
            <AvatarWithInitials
              uri={item.avatarUrl}
              name={item.username}
              size={36}
              failedUris={failedAvatarUrls}
              setFailedUris={setFailedAvatarUrls}
            />
            <Text
              fontFamily="$body"
              fontSize={13}
              fontWeight="500"
              numberOfLines={1}
              style={styles.userName}
            >
              {labelFor(item)}
            </Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.lightGrayBg,
    marginHorizontal: 10,
    marginBottom: 8,
    maxHeight: 220,
  },
  userItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  userName: {
    marginLeft: 12,
    flex: 1,
  },
});