import {
  requestUploadSession,
  uploadWithStrategy,
  confirmMediaUpload,
  waitForMediaProcessing,
} from "../mutation/media/mediaUpload";
import { createMediaPost } from "../mutation/createPost";

import { MediaDraft } from "@/types/createPost";
import { invalidateFeed } from "@/services/feed/invalidateFeed";
import * as FileSystem from "expo-file-system/legacy";

import { QueryClient } from "@tanstack/react-query";

import { getMimeType } from "@/services/utils/mime";
import { compressImage, convertToSupportedFormat } from "@/services/utils/imageConversion";
import { compressVideo } from "@/services/utils/videoCompression";

/* =========================
   MAIN FUNCTION
========================= */

export async function preUploadMedia(
  items: { uri: string; type: string }[],
  onProgress?: (percent: number) => void,
): Promise<{ mediaIds: string[]; mediaUrls: string[] }> {
  const itemWeight = 100 / items.length;
  let completedItems = 0;

  const uploads = items.map(async (item, index: number) => {
    try {
      let fileUri = item.uri;

      if (item.type === "IMAGE") {
        fileUri = await convertToSupportedFormat(fileUri, getMimeType(fileUri, "IMAGE"));
        fileUri = await compressImage(fileUri);
      } else if (item.type === "VIDEO") {
        fileUri = await compressVideo(fileUri);
      }

      const fileName =
        fileUri?.split("/").pop() || `file-${Date.now()}-${index}`;

      const fileType = getMimeType(fileUri, item.type as "IMAGE" | "VIDEO");

      const fileInfo = await FileSystem.getInfoAsync(fileUri);

      if (!fileInfo.exists) throw new Error("File does not exist");
      if (!fileInfo.size || fileInfo.size <= 0)
        throw new Error("Invalid file size");

      const upload = await requestUploadSession(
        fileName,
        fileType,
        fileInfo.size,
      );

      const itemProgress = (pct: number) => {
        const overall = Math.round((completedItems * itemWeight) + (pct * itemWeight / 100));
        onProgress?.(overall);
      };

      await uploadWithStrategy(upload, fileUri, fileType, fileInfo.size, itemProgress);

      const { mediaUrl } = await confirmMediaUpload(upload.mediaId);

      completedItems++;
      onProgress?.(Math.round(completedItems * itemWeight));

      return { mediaId: upload.mediaId, mediaUrl };
    } catch (err) {
      console.error(`[preUpload] failed at index ${index}`, err);
      throw err;
    }
  });

  const mediaResults = await Promise.all(uploads);

  const mediaIds = mediaResults.map((r) => r.mediaId);
  const mediaUrls = mediaResults.map((r) => r.mediaUrl);

  await waitForMediaProcessing(mediaIds);

  return { mediaIds, mediaUrls };
}

export async function publishMediaPost(
  draft: MediaDraft,
  queryClient: QueryClient,
  onProgress?: (percent: number) => void,
  preUploaded?: { mediaIds: string[]; mediaUrls: string[] },
  lifecycle?: { assertActive: () => void; beforePublish: () => void },
) {
  if (!draft) throw new Error("Draft is missing");
  if (!draft.category?.id) throw new Error("Category is required");
  if (!draft.media?.items?.length) throw new Error("Media is required");
  lifecycle?.assertActive();

  const firstItem = draft.media.items[0];

  if (!firstItem?.type) {
    throw new Error("Invalid media item: missing type");
  }

  const derivedMediaType: "IMAGE" | "VIDEO" =
    firstItem.type === "VIDEO" ? "VIDEO" : "IMAGE";

  /* =========================
     MEDIA UPLOAD (skip if pre-uploaded)
  ========================= */

  let mediaIds: string[];
  let mediaUrls: string[];

  if (preUploaded) {
    mediaIds = preUploaded.mediaIds;
    mediaUrls = preUploaded.mediaUrls;
  } else {
    const items = draft.media.items;
    const itemWeight = 100 / items.length;
    let completedItems = 0;

    const uploads = items.map(async (item, index: number) => {
      try {
        lifecycle?.assertActive();
        let fileUri = item.uri;

        if (item.type === "IMAGE") {
          fileUri = await convertToSupportedFormat(fileUri, getMimeType(fileUri, "IMAGE"));
          fileUri = await compressImage(fileUri);
        } else if (item.type === "VIDEO") {
          fileUri = await compressVideo(fileUri);
        }

        const fileName =
          fileUri?.split("/").pop() || `file-${Date.now()}-${index}`;

        const fileType = getMimeType(fileUri, item.type as "IMAGE" | "VIDEO");

        const fileInfo = await FileSystem.getInfoAsync(fileUri);
        lifecycle?.assertActive();

        if (!fileInfo.exists) throw new Error("File does not exist");
        if (!fileInfo.size || fileInfo.size <= 0)
          throw new Error("Invalid file size");

        const upload = await requestUploadSession(
          fileName,
          fileType,
          fileInfo.size,
        );
        lifecycle?.assertActive();

        const itemProgress = (pct: number) => {
          const overall = Math.round((completedItems * itemWeight) + (pct * itemWeight / 100));
          onProgress?.(overall);
        };

        await uploadWithStrategy(upload, fileUri, fileType, fileInfo.size, itemProgress);
        lifecycle?.assertActive();

        const { mediaUrl } = await confirmMediaUpload(upload.mediaId);
        lifecycle?.assertActive();

        completedItems++;
        onProgress?.(Math.round(completedItems * itemWeight));

        return { mediaId: upload.mediaId, mediaUrl };
      } catch (err) {
        console.error(`Media upload failed at index ${index}`, err);
        throw err;
      }
    });

    const mediaResults = await Promise.all(uploads);
    lifecycle?.assertActive();

    mediaIds = mediaResults.map((r) => r.mediaId);
    mediaUrls = mediaResults.map((r) => r.mediaUrl);

    await waitForMediaProcessing(mediaIds);
    lifecycle?.assertActive();
  }

  /* =========================
     FINAL PAYLOAD (FIXED)
  ========================= */

  const input: any = {
    postType: "MEDIA",
    mediaType: derivedMediaType,
    category: String(draft.category.id),
    mediaIds,
    mediaUrls,
  };

  if (draft.caption?.trim()) {
    input.caption = draft.caption;
  }

  /* =========================
     CREATE POST
  ========================= */

  try {
    lifecycle?.beforePublish();

    // The backend can briefly report the freshly uploaded media as "still
    // processing" right after upload. Retry with backoff instead of failing
    // the whole post (mirrors the circle composer).
    let response: Awaited<ReturnType<typeof createMediaPost>> | undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        response = await createMediaPost(input);
        break;
      } catch (err: any) {
        const message = String(err?.message ?? "").toLowerCase();
        const stillProcessing =
          message.includes("still processing") ||
          (err?.code === "VALIDATION_ERROR" && message.includes("processing"));

        if (!stillProcessing || attempt === 3) throw err;

        lifecycle?.assertActive();
        await new Promise((r) => setTimeout(r, Math.min(2000 * 2 ** attempt, 8000)));
      }
    }

    await invalidateFeed(queryClient);

    return response;
  } catch (err) {
    console.error("CreateMediaPost failed with input:", input);
    console.error("Error:", err);
    throw err;
  }
}
