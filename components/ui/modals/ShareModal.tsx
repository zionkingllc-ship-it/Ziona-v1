import {
  buildPostUrl,
  buildProfileUrl,
  copyLink,
  openNativeShare,
  shareToMail,
  shareToMessages,
  shareToWhatsApp,
  withHaptic,
} from "@/services/share/services";
import { mapFeedPostToShare } from "@/services/share/adapter";
import { FeedPost } from "@/types/feedTypes";
import React, { useMemo } from "react";
import { FlatList, Modal, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image, Text, View, YStack } from "tamagui";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Share a post (renders the post preview text). */
  post?: FeedPost;
  /** Share a user profile (renders a "profile" message + profile link). */
  userId?: string;
  /** Optional override for the absolute URL to share (e.g. a backend shareUrl). */
  url?: string;
};

export default function ShareModal({ visible, onClose, post, userId, url }: Props) {
  const insets = useSafeAreaInsets();

  const shareUrl = useMemo(() => {
    if (url) return url;
    if (userId) return buildProfileUrl(userId);
    if (post) return buildPostUrl(post.id);
    return "";
  }, [url, userId, post]);

  const payload = useMemo(() => {
    if (post) return mapFeedPostToShare(post);
    return {
      id: userId || "profile",
      text: "Check out this profile on Ziona",
      postUrl: shareUrl,
    };
  }, [post, userId, shareUrl]);

  const shareTargets = useMemo(
    () => [
      {
        id: "whatsapp",
        label: "WhatsApp",
        icon: require("@/assets/images/whatsappIcon.png"),
        action: () => shareToWhatsApp(shareUrl),
      },
      {
        id: "copy",
        label: "Copy",
        icon: require("@/assets/images/copyIcon.png"),
        action: () => copyLink(shareUrl),
      },
      {
        id: "messages",
        label: "Messages",
        icon: require("@/assets/images/messagesIcon.png"),
        action: () => shareToMessages(shareUrl),
      },
      {
        id: "mail",
        label: "Mail",
        icon: require("@/assets/images/gmailIcon.png"),
        action: () => shareToMail(shareUrl),
      },
      {
        id: "more",
        label: "More",
        icon: require("@/assets/images/moreIcon.png"),
        action: () => openNativeShare(payload),
      },
    ],
    [shareUrl, payload]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.root}>
        {/* BACKDROP */}
        <Pressable style={styles.backdrop} onPress={onClose} />

        {/* CONTENT */}
        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: insets.bottom || 16 },
          ]}
          pointerEvents="box-none"
        >
          <View style={styles.sheet} onStartShouldSetResponder={() => true}>
            <YStack
              backgroundColor="white"
              borderTopLeftRadius={24}
              borderTopRightRadius={24}
              padding="$4"
            >
              <Text fontSize={18} fontWeight="600" alignSelf="center">
                Share
              </Text>

              <FlatList
                data={shareTargets}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
                renderItem={({ item }) => (
                  <Pressable
                    style={{ alignItems: "center", marginRight: 20 }}
                    onPress={() =>
                      withHaptic(async () => {
                        await item.action();
                        onClose();
                      })
                    }
                  >
                    <Image source={item.icon} width={45} height={45} />
                    <Text fontSize={12} marginTop={6}>
                      {item.label}
                    </Text>
                  </Pressable>
                )}
              />
            </YStack>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheetContainer: {
    justifyContent: "flex-end",
  },
  sheet: {
    width: "100%",
  },
});