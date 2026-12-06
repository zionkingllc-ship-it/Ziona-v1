import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, useWindowDimensions } from "react-native";
import type { ActiveAnchor } from "@/constants/circleTypes";
import { YStack } from "tamagui";
import React, { useCallback, useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { markAnchorViewed } from "@/utils/viewedAnchors";
import AnchorHtmlText from "@/components/circles/AnchorHtmlText";
import { getAnchorPreviewImage } from "@/utils/circles/anchorMedia";

interface AnchorCardProps {
  anchor?: ActiveAnchor;
  disabled?: boolean;
  circleId?: string;
  expired?: boolean;
  isEmpty?: boolean;
}

const FALLBACK_IMAGE = require("@/assets/images/anchorBgImage.jpg");

const CARD_HEIGHT = 190;

export default function AnchorCard({ anchor, disabled = false, circleId, expired = false, isEmpty = false }: AnchorCardProps) {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  // Card fills the padded feed container (16pt each side); the text area adds
  // 24pt insets each side, so the preview width tracks the real card width.
  const previewContentWidth = Math.max(0, windowWidth - 32 - 48);
  const [loading, setLoading] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
    setLoading(false);
  }, [anchor?.id]);

  const handlePress = useCallback(() => {
    if (!anchor || disabled || loading || isEmpty) return;

    if (expired && anchor.expiresAt) {
      const daysSinceExpiry =
        (Date.now() - new Date(anchor.expiresAt).getTime()) /
        (1000 * 60 * 60 * 24);
      if (daysSinceExpiry > 5) return;
    }

    if (anchor.id) markAnchorViewed(anchor.id);

    setLoading(true);

    const baseParams: Record<string, string> = {
      id: anchor.id || "",
      likedCount: anchor.anchorLikedCount?.toString() || "0",
      viewerLiked: anchor.viewerState?.liked ? "1" : "0",
      expired: expired ? "1" : "0",
      source: "feed",
      ...(circleId ? { circleId } : {}),
      ...(anchor.expiresAt ? { expiresAt: anchor.expiresAt } : {}),
    };

    const url = anchor.mediaUrl || "";
    const anchorVideo = anchor.anchorVideo || (anchor.type === "video" && url ? url : "");
    const anchorImage = anchor.type !== "video" && url ? url : anchor.anchorImage || "";
    const text = anchor.anchorText || anchor.content || "";
    const colors = anchor.backgroundColors?.join(",") || "";

    const qs = new URLSearchParams({
      ...baseParams,
      ...(text ? { text } : {}),
      ...(anchorImage ? { anchorImage } : {}),
      ...(anchorVideo ? { video: anchorVideo } : {}),
      ...(colors ? { colors } : {}),
      ...(anchor.bibleReference ? { bibleReference: anchor.bibleReference } : {}),
      ...(anchor.bibleText ? { bibleText: anchor.bibleText } : {}),
    });
    router.push(`/(tabs)/circle/anchorUnifiedView?${qs.toString()}` as any);

    setTimeout(() => setLoading(false), 500);
  }, [disabled, loading, anchor, router, circleId, isEmpty, expired]);

  if (isEmpty) {
    return (
      <View style={styles.container}>
        <View
          style={[
            styles.imageWrapper,
            {
              backgroundColor: "#E5E5E5",
              justifyContent: "center",
              alignItems: "center",
              borderRadius: 10,
            },
          ]}
        >
          <Text style={{ fontSize: 14, color: "#999", fontWeight: "500" }}>No anchor</Text>
        </View>
      </View>
    );
  }

  const hasText = !!(anchor!.anchorText || anchor!.content || anchor!.bibleText || anchor!.bibleReference);
  const hasVideo = !!(anchor!.anchorVideo || anchor!.type === "video");

  const previewText = anchor!.anchorText || anchor!.content || anchor!.bibleText || anchor!.bibleReference || "";
  const strippedPreview = previewText.replace(/<[^>]+>/g, "").trim();
  const truncatedPreview = strippedPreview.length > 90 ? strippedPreview.slice(0, 90) + "..." : strippedPreview;

  const remoteImageUri = getAnchorPreviewImage(anchor);

  const showTextPreview = hasText;
  const showVideoOverlay = !hasText && hasVideo;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handlePress}
      disabled={disabled || loading}
      activeOpacity={0.7}
    >
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#6C2BD9" />
        </View>
      ) : (
        <View style={styles.imageWrapper}>
          <Image
            source={FALLBACK_IMAGE}
            style={styles.image}
            contentFit="cover"
          />
          {!imageError && remoteImageUri && (
            <Image
              source={{ uri: remoteImageUri }}
              style={styles.image}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={150}
              recyclingKey={anchor!.id}
              onError={() => setImageError(true)}
            />
          )}

          <View style={styles.darkOverlay} />

          {expired && (
            <View style={styles.expiredBadge}>
              <Text style={styles.expiredText}>Expired</Text>
            </View>
          )}

          <View style={styles.topRow}>
            <Text style={styles.label}>Anchor of the day</Text>
          </View>

          {showVideoOverlay && (
            <View style={styles.playOverlay}>
              <Ionicons name="play-circle" size={32} color="#FFF" />
            </View>
          )}

          {showTextPreview && (
            <View style={styles.textArea}>
              <AnchorHtmlText
                html={truncatedPreview}
                contentWidth={previewContentWidth}
                baseStyle={styles.previewText}
              />
            </View>
          )}

          <View style={styles.bottomRow}>
            <YStack style={styles.statsRow}>
              <Image
                source={require("@/assets/images/AnchorPrayingHandLight.png")}
                style={{ width: 18, height: 18 }}
              />
              <Text style={styles.count}>{anchor!.anchorLikedCount ?? 0}</Text>
            </YStack>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    width: "100%",
    height: CARD_HEIGHT,
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
    alignSelf: "stretch",
  },
  loadingContainer: {
    height: CARD_HEIGHT,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.05)",
  },
  imageWrapper: {
    position: "relative",
    height: CARD_HEIGHT,
    width: "100%",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  darkOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  expiredBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    zIndex: 10,
  },
  expiredText: {
    color: "#FF6B6B",
    fontSize: 10,
    fontWeight: "600",
  },
  topRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    padding: 10,
  },
  playOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  textArea: {
    position: "absolute",
    top: 30,
    left: 24,
    right: 24,
    bottom: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  previewText: {
    fontSize: 15,
    fontWeight: "400",
    color: "#FFF",
    lineHeight: 22,
    textAlign: "center",
  },
  bottomRow: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    padding: 10,
    zIndex: 5,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.9)",
  },
  statsRow: {
    alignItems: "center",
    gap: 4,
  },
  count: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.9)",
  },
});