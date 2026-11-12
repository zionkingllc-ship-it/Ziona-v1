import AnchorHtmlText from "@/components/circles/AnchorHtmlText";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { memo, useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";
import colors from "@/constants/colors";
import { useCountdown } from "@/hooks/useCountdown";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { getAnchorKind, getAnchorPreviewImage } from "@/utils/circles/anchorMedia";
import { markAnchorViewed } from "@/utils/viewedAnchors";

const FALLBACK_IMAGE = require("@/assets/images/anchorBgImage.jpg");
const PREVIEW_IGNORED_TAGS = ["img", "video", "iframe"];

type AnchorCardSmallProps = {
  anchor: {
    id: string;
    anchorType?: string;
    type?: string;
    anchorImage?: string;
    anchorVideo?: string;
    anchorThumbnail?: string;
    anchorText?: string;
    anchorImageText?: string;
    content?: string;
    mediaUrl?: string;
    backgroundColors?: [string, string];
    backgroundImage?: string;
    bibleText?: string;
    bibleReference?: string;
    expiresAt?: string;
    anchorLikedCount?: number;
    viewerState?: { liked: boolean; prayed: boolean };
  };
  circleId: string;
  circleName?: string;
  viewed?: boolean;
};

const AnchorCardSmall = memo(function AnchorCardSmall({ anchor, circleId, circleName, viewed }: AnchorCardSmallProps) {
  const router = useRouter();
  const { requireAuth, AuthModal } = useRequireAuth(
    "Please login to view this anchor",
  );
  const [imageError, setImageError] = useState(false);
  const anchorType = getAnchorKind(anchor);
  const hasExpiry = !!anchor.expiresAt;
  const { formatted, isExpired } = useCountdown(anchor.expiresAt || "");
  const previewUri = useMemo(() => getAnchorPreviewImage(anchor), [anchor]);
  const previewSource = useMemo(
    () => (previewUri ? { uri: previewUri } : null),
    [previewUri],
  );

  useEffect(() => {
    setImageError(false);
  }, [previewUri]);

  const handlePress = () => {
    requireAuth(() => {
      markAnchorViewed(anchor.id);
      const text = anchor.anchorText || anchor.content || "";
      const url = anchor.mediaUrl || "";
      const isVideo = (anchor.anchorType || anchor.type || "") === "video";
      const anchorVideo = anchor.anchorVideo || (isVideo && url ? url : "");
      const anchorImage = !isVideo && url ? url : anchor.anchorImage || "";
      const qs = new URLSearchParams({
        id: anchor.id || "",
        likedCount: anchor.anchorLikedCount?.toString() || "0",
        viewerLiked: anchor.viewerState?.liked ? "1" : "0",
        source: "suggestion",
        ...(circleId ? { circleId } : {}),
        ...(text ? { text } : {}),
        ...(anchorImage ? { anchorImage } : {}),
        ...(anchorVideo ? { video: anchorVideo } : {}),
        ...(anchor.backgroundColors?.length ? { colors: anchor.backgroundColors.join(",") } : {}),
        ...(anchor.bibleReference ? { bibleReference: anchor.bibleReference } : {}),
        ...(anchor.bibleText ? { bibleText: anchor.bibleText } : {}),
        ...(anchor.expiresAt ? { expiresAt: anchor.expiresAt } : {}),
      });
      const path = `/(tabs)/circle/anchorUnifiedView?${qs.toString()}`;
      router.push(path as any);
    });
  };

  const renderTextOverlay = () => (
    <>
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.darkOverlay} />
      </View>
      <AnchorHtmlText
        html={
          anchor.anchorText ||
          anchor.anchorImageText ||
          anchor.content ||
          anchor.bibleText ||
          ""
        }
        contentWidth={CARD_WIDTH - 16}
        ignoredDomTags={PREVIEW_IGNORED_TAGS}
      />
    </>
  );

  const renderContent = () => {
    switch (anchorType) {
      case "image":
        return null;
      case "image_text":
        return renderTextOverlay();
      case "video":
        return (
          <View style={StyleSheet.absoluteFill}>
            <View style={styles.playOverlay}>
              <Ionicons name="play-circle" size={22} color="#FFF" />
            </View>
          </View>
        );
      default:
        return renderTextOverlay();
    }
  };

  return (
    <Pressable onPress={handlePress} style={[styles.card, !viewed && styles.unviewedBorder]}>
      <Image
        source={FALLBACK_IMAGE}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />
      {!imageError && previewSource && (
        <Image
          source={previewSource}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
          recyclingKey={anchor.id}
          onError={() => setImageError(true)}
        />
      )}
      {renderContent()}

      {hasExpiry && (
        <View style={styles.countdownBadge}>
          <Ionicons name="time-outline" size={10} color="#FFF" />
          <Text style={styles.countdownText}>{isExpired ? "Expired" : formatted}</Text>
        </View>
      )}

      {AuthModal}
    </Pressable>
  );
});

const CARD_WIDTH = 84;
const CARD_HEIGHT = 86;

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    marginRight: 10,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#F5F3F7",
  },
  unviewedBorder: {
    borderWidth: 4,
    borderColor: colors.secondary,
  },
  darkOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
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
  textPreviewContent: {
    position: "absolute",
    bottom: 24,
    left: 8,
    right: 8,
    color: "#FFF",
    fontSize: 11,
    lineHeight: 15,
  },
  countdownBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  countdownText: {
    color: "#FFF",
    fontSize: 8,
  },
  circleName: {
    fontSize: 11,
    fontWeight: "600",
    color: "#333",
    padding: 6,
  },
});

export default AnchorCardSmall;
