import React from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import CircleCommentComposer from "./CircleCommentComposer";

export default function AnchorResponseScreen() {
  const router = useRouter();
  const {
    action,
    text,
    anchorImage,
    video,
    anchorVideo,
    anchorColors,
    anchorBackgroundImage,
    bibleReference,
    bibleText,
  } = useLocalSearchParams<{
    action?: string;
    text?: string;
    anchorImage?: string;
    video?: string;
    anchorVideo?: string;
    anchorColors?: string;
    anchorBackgroundImage?: string;
    bibleReference?: string;
    bibleText?: string;
  }>();

  const prompt =
    action === "pray"
      ? "How can we pray for you?"
      : action === "encouraged"
        ? "What encouraged you?"
        : "What's on your mind?";

  return (
    <CircleCommentComposer
      mode="action"
      anchorPreview={text}
      anchorImage={anchorImage}
      anchorVideo={anchorVideo || video}
      anchorColors={anchorColors}
      anchorBackgroundImage={anchorBackgroundImage}
      bibleReference={bibleReference}
      bibleText={bibleText}
      prompt={prompt}
      onClose={() => router.back()}
    />
  );
}
