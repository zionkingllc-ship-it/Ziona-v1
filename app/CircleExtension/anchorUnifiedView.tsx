import AnchorBibleVerseCard from "@/components/circles/AnchorBibleVerseCard";
import AnchorActionContent from "@/components/circles/AnchorActionContent";
import AnchorFooter from "@/components/circles/AnchorFooter";
import AnchorImageView from "@/components/circles/AnchorImageView";
import AnchorTextCard from "@/components/circles/AnchorTextCard";
import AnchorVideoPlayer from "@/components/circles/AnchorVideoPlayer";
import CountdownTimer from "@/components/ui/CountdownTimer";
import { getGradientColors } from "@/lib/anchorUtils";
import { chunkHtmlByBlocks, chunkText, isHtml, stripMediaFromHtml } from "@/lib/anchorHtmlChunk";
import { saveAnchorRef, saveAnchorText } from "@/utils/anchorRef";
import { markAnchorViewed } from "@/utils/viewedAnchors";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAnchorById, useCircleMembership } from "@/hooks/useCircles";
import { useRequireCircleMembership } from "@/hooks/useRequireCircleMembership";

const { width, height } = Dimensions.get("window");
const SLIDE_WIDTH = width;

type SlideType = "verse" | "text" | "video" | "image" | "action";

type SlideItem = {
  id: string;
  type: SlideType;
  text?: string;
  bibleReference?: string;
  bibleText?: string;
  label: string;
  image?: string;
  video?: string;
  colors?: string;
  expiresAt?: string;
};

function createSlides(
  text?: string,
  bibleReference?: string,
  bibleText?: string,
  video?: string,
  image?: string,
  colors?: string,
  expiresAt?: string,
): SlideItem[] {
  const slides: SlideItem[] = [];

  if (bibleReference) {
    slides.push({
      id: "verse",
      type: "verse",
      bibleReference,
      bibleText,
      label: "Bible Verse",
    });
  }

  if (text?.trim()) {
    const cleanText = (image || video) ? stripMediaFromHtml(text) : text;
    const chunks = isHtml(cleanText) ? chunkHtmlByBlocks(cleanText) : chunkText(cleanText);
    chunks.forEach((chunk, index) => {
      slides.push({
        id: `text-${index}`,
        type: "text",
        text: chunk,
        label: "Word",
      });
    });
  }

  if (image) {
    slides.push({
      id: "image",
      type: "image",
      image,
      label: "Image",
    });
  }

  if (video) {
    slides.push({
      id: "video",
      type: "video",
      video,
      label: "Video",
    });
  }

  slides.push({
    id: "action",
    type: "action",
    colors,
    expiresAt,
    label: "Action",
  });

  return slides;
}

export default function AnchorUnifiedView() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    text?: string;
    colors?: string;
    bibleReference?: string;
    bibleText?: string;
    expiresAt?: string;
    circleId?: string;
    id?: string;
    anchorImage?: string;
    image?: string;
    video?: string;
    backgroundImage?: string;
    expired?: string;
    likedCount?: string;
    viewerLiked?: string;
    source?: string;
    from?: string;
  }>();

  const text = params.text;
  const bibleReference = params.bibleReference;
  const bibleText = params.bibleText;
  const video = params.video;
  const anchorImage = params.anchorImage || params.image;
  const backgroundImage = params.backgroundImage;
  const colors = params.colors;
  const expiresAt = params.expiresAt;
  const circleId = params.circleId;
  const id = params.id;
  const expired = params.expired;
  const source = params.source || "suggestion";
  const initialLiked = params.viewerLiked === "1";
  const initialCount = parseInt(params.likedCount || "0", 10);

  const { data: anchorData, isLoading: isAnchorLoading } = useAnchorById(id || "");
  const resolvedText = text || anchorData?.anchorText || anchorData?.content || undefined;
  const resolvedBibleReference = bibleReference || anchorData?.bibleReference || undefined;
  const resolvedBibleText = bibleText || anchorData?.bibleText || undefined;
  const resolvedVideo = video || anchorData?.anchorVideo || undefined;
  const resolvedImage =
    anchorImage || anchorData?.anchorImage || anchorData?.mediaUrl || undefined;
  const resolvedBackgroundImage =
    backgroundImage || anchorData?.backgroundImage || undefined;
  const resolvedColors =
    colors || anchorData?.backgroundColors?.join(",") || undefined;
  const resolvedExpiresAt = expiresAt || anchorData?.expiresAt || undefined;
  const isExpired =
    expired === "1" ||
    (!!resolvedExpiresAt && new Date(resolvedExpiresAt).getTime() <= Date.now());

  const gradientColors = getGradientColors(resolvedColors);
  const slides = createSlides(
    resolvedText,
    resolvedBibleReference,
    resolvedBibleText,
    resolvedVideo,
    resolvedImage,
    resolvedColors,
    resolvedExpiresAt,
  );
  const { isJoined } = useCircleMembership(circleId || "");
  const { requireMembership, MembershipModal } = useRequireCircleMembership(
    circleId || "",
    isJoined,
  );
  const scrollRef = useRef<ScrollView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (id) markAnchorViewed(id);
  }, [id]);

  const fromNotifications = params.from === "notifications";
  const handleClose = useCallback(() => {
    // Opened from the in-app Notifications screen: the anchor lives inside the
    // (tabs)/circle navigator, so a plain back would pop to the circle feed.
    // Dismiss to the root notifications route so back lands where the user came
    // from, regardless of the nested navigator.
    if (fromNotifications) {
      router.dismissTo("/notifications");
      return;
    }
    if ((source === "feed" || source === "notification") && circleId) {
      router.dismissTo({ pathname: "/circleFeed", params: { id: circleId } });
    } else {
      router.dismissTo("/(tabs)/circle");
    }
  }, [fromNotifications, source, circleId, router]);

  // Hardware/device back should go one step back like a normal back button,
  // not jump to the feed. Fall back to the close target only when there is
  // no navigation history (e.g. cold-start deep link).
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (fromNotifications) {
        handleClose();
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      handleClose();
      return true;
    });
    return () => sub.remove();
  }, [router, handleClose, fromNotifications]);

  const handleActionSelected = (action: string, anchorText?: string) => {
    requireMembership(() => {
      void doActionSelected(action, anchorText);
    });
  };

  const handleScroll = useCallback(
    (event: any) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const index = Math.round(offsetX / SLIDE_WIDTH);
      if (index >= 0 && index < slides.length && index !== currentIndex) {
        setCurrentIndex(index);
      }
    },
    [currentIndex, slides.length],
  );

  if (id && isAnchorLoading && !text && !anchorImage && !video && !bibleReference) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#742092" />
      </View>
    );
  }

  const doActionSelected = async (action: string, anchorText?: string) => {
    const tempId = `tempAnchor_${Date.now()}`;
    await saveAnchorRef(tempId, {
      type: resolvedImage ? "image" : "text",
      title: "Anchor",
      content: resolvedText || "",
      mediaUrl: resolvedImage || undefined,
      anchorId: id,
      circleId,
      expiresAt: resolvedExpiresAt || undefined,
      bibleReference: resolvedBibleReference || undefined,
      bibleText: resolvedBibleText || undefined,
      anchorImage: resolvedImage || undefined,
      anchorVideo: resolvedVideo || undefined,
      backgroundColors: resolvedColors || undefined,
      backgroundImage: resolvedBackgroundImage || undefined,
    });
    await saveAnchorText(tempId, resolvedText || "");

    const qs = new URLSearchParams({
      action,
      text: anchorText || resolvedBibleText || resolvedBibleReference || "",
      anchorRefId: tempId,
      fromScreen: "circleFeed",
      anchorType: resolvedVideo ? "video" : resolvedImage ? "image" : "text",
      anchorImage: resolvedImage || "",
      video: resolvedVideo || "",
      anchorVideo: resolvedVideo || "",
      bibleReference: resolvedBibleReference || "",
      bibleText: resolvedBibleText || "",
      anchorBackgroundImage: resolvedBackgroundImage || "",
      anchorColors: resolvedColors || "",
      ...(circleId ? { circleId } : {}),
      source: "suggestion",
    });
    const path = `/(tabs)/circle/anchorResponse?${qs.toString()}`;
    router.push(path as any);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={gradientColors}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <View style={styles.closeContainer}>
        <Pressable onPress={handleClose} style={styles.closeButton}>
          <Text style={styles.closeText}>Cancel</Text>
        </Pressable>
      </View>

      <View style={styles.timerContainer}>
        <CountdownTimer
          expiresAt={resolvedExpiresAt || ""}
          style={styles.timerText}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {slides.map((item, index) => (
          <View key={item.id} style={styles.slide}>
            {item.type === "verse" ? (
              <View style={styles.textWrapper}>
                <AnchorBibleVerseCard bibleReference={item.bibleReference} bibleText={item.bibleText} />
              </View>
            ) : item.type === "text" ? (
              <View style={styles.textWrapper}>
                <AnchorTextCard text={item.text} label={item.label} />
              </View>
            ) : item.type === "video" ? (
              <AnchorVideoPlayer
                video={item.video!}
                isActive={currentIndex === index}
              />
            ) : item.type === "image" ? (
              <AnchorImageView image={item.image!} />
            ) : (
              <View style={styles.actionSlide}>
                <AnchorActionContent
                  colors={item.colors || gradientColors.join(",")}
                  expiresAt={item.expiresAt}
                  text={resolvedText}
                  fullScreen
                  anchorType={resolvedImage ? "image" : "text"}
                  anchorImage={resolvedImage}
                  anchorColors={resolvedColors}
                  onActionSelected={handleActionSelected}
                  isExpired={isExpired}
                />
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      {slides.length > 1 && (
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                {
                  backgroundColor:
                    i === currentIndex ? "#742092" : "#D9C7F5",
                },
              ]}
            />
          ))}
        </View>
      )}

      {currentIndex < slides.length - 1 && (
        <View style={styles.footerContainer}>
          <AnchorFooter
            bottomOffset={20}
            anchorId={id}
            circleId={circleId}
            expired={isExpired}
            source="suggestion"
            anchorText={resolvedText}
            bibleReference={resolvedBibleReference}
            bibleText={resolvedBibleText}
            expiresAt={resolvedExpiresAt}
            anchorColors={resolvedColors}
            anchorImage={resolvedImage}
            anchorVideo={resolvedVideo}
            anchorBackgroundImage={anchorData?.backgroundImage}
            initialLiked={initialLiked}
            initialCount={initialCount}
          />
        </View>
      )}
      {MembershipModal}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  slide: {
    width: SLIDE_WIDTH,
  },
  textWrapper: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 70,
    paddingBottom: 130,
  },
  actionSlide: {
    width: SLIDE_WIDTH,
    height: height - 200,
    justifyContent: "center",
  },
  closeContainer: {
    position: "absolute",
    top: 60,
    left: 16,
    zIndex: 1000,
  },
  closeButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  closeText: {
    color: "#FFF",
    fontSize: 14,
    fontWeight: "600",
  },
  timerContainer: {
    position: "absolute",
    top: 60,
    right: 16,
    zIndex: 1000,
  },
  timerText: { color: "#333", fontSize: 14 },
  dots: {
    position: "absolute",
    bottom: 150,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    zIndex: 1000,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  footerContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
});
