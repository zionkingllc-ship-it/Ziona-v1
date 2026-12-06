import React from "react";
import { Dimensions, ScrollView, StyleSheet, View } from "react-native";
import { Text, YStack } from "tamagui";
import AnchorHtmlText from "@/components/circles/AnchorHtmlText";

const { width, height } = Dimensions.get("window");
const SLIDE_WIDTH = width - 32;
const CARD_MAX_HEIGHT = 512;
// Label (~30px) + label margin (12) + card padding (32) reserves ~74px,
// leaving ~438px for HTML before the card clips. Scroll within that budget
// so preserved blank lines stay reachable instead of pushing content out.
const HTML_SCROLL_MAX_HEIGHT = CARD_MAX_HEIGHT - 74;

type AnchorTextCardProps = {
  text?: string;
  label: string;
};

export default function AnchorTextCard({
  text,
  label,
}: AnchorTextCardProps) {
  return (
    <View style={styles.textSlide}>
      <View style={styles.slideCard}>
        <View style={styles.labelBadge}>
          <Text style={styles.labelText}>{label}</Text>
        </View>
        {text && (
          <ScrollView
            style={styles.htmlScroll}
            contentContainerStyle={styles.htmlScrollContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            <AnchorHtmlText html={text} contentWidth={SLIDE_WIDTH - 32} />
          </ScrollView>
        )}
      </View>
      <YStack
        style={{
          marginTop: -30,
          width: SLIDE_WIDTH - 18,
          height: 50,
          borderRadius: 24,
          backgroundColor: "rgb(255, 255, 255)",
        }}
      />
      <YStack
        style={{
          marginTop: -40,
          width: SLIDE_WIDTH - 30,
          height: 50,
          borderRadius: 24,
          backgroundColor: "rgb(255, 255, 255)",
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  textSlide: { width: SLIDE_WIDTH, alignItems: "center" },
  slideCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 16,
    alignItems: "center",
    minHeight: 318,
    maxHeight: CARD_MAX_HEIGHT,
    width: "100%",
    zIndex: 999,
    overflow: "hidden",
  },
  htmlScroll: {
    width: "100%",
    maxHeight: HTML_SCROLL_MAX_HEIGHT,
  },
  htmlScrollContent: {
    alignItems: "center",
  },
  labelBadge: {
    borderWidth: 1,
    borderColor: "#69586E",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 12,
  },
  labelText: { fontSize: 12, color: "#333" },
  referenceText: {
    fontSize: 16,
    lineHeight: 26,
    color: "#333",
    fontFamily: "$body",
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 16,
  },
});
