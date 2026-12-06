import { QueryClient } from "@tanstack/react-query";

import { publishMediaPost } from "@/services/graphQL/drafts/mediaDraft";
import { publishDraftPost } from "@/services/graphQL/publishDraftPost";
import { invalidateFeed, movePostToFeedTop } from "@/services/feed/invalidateFeed";
import { useCreatePostStore } from "@/store/createPostStore";
import { useUploadStore } from "@/store/uploadStore";
import { notifyUploadComplete } from "@/utils/uploadEvents";
import { getNetworkModalCopy } from "@/utils/network/getNetworkModalCopy";
import { normalizePost } from "@/utils/feed/normalizePost";

// Tracks the draft whose upload is currently in flight, so a fresh submission
// for the same draft (double tap / effect re-run) is ignored, while a
// submission for a different draft is allowed to supersede the in-flight one.
let inFlightDraft: unknown = null;

export async function runPostUpload(queryClient: QueryClient) {
  const store = useUploadStore.getState();
  const draft = useCreatePostStore.getState().draft;

  const isBusy = store.status === "uploading" || store.status === "publishing";
  if (isBusy && draft != null && draft === inFlightDraft) return;

  // Starting a new upload supersedes any in-flight one: startUpload bumps
  // uploadId, so the previous controller's isCurrent() checks fail and it
  // stops touching the store (and no longer publishes).
  const uploadId = store.startUpload();
  inFlightDraft = draft;
  const isCurrent = () => useUploadStore.getState().uploadId === uploadId;
  const assertActive = () => {
    if (!isCurrent() || useUploadStore.getState().cancelRequested) {
      throw new Error("Upload cancelled");
    }
  };
  const beforePublish = () => {
    assertActive();
    // Once the create request starts, the server may commit it even if we disconnect.
    useUploadStore.getState().setStatus("publishing");
  };

  if (!draft) {
    useUploadStore.getState().setStatus("failed");
    useUploadStore.getState().setError({
      title: "Upload failed",
      message: "No post content selected.",
    });
    return;
  }

  let progressTimer: ReturnType<typeof setInterval> | null = null;

  const onProgress = (percent: number) => {
    if (!isCurrent() || useUploadStore.getState().cancelRequested) return;
    useUploadStore.getState().setProgress(percent);
  };

  // Non-media posts publish without a progress callback, so simulate one.
  if (draft.type !== "MEDIA") {
    progressTimer = setInterval(() => {
      if (!isCurrent()) return;
      const current = useUploadStore.getState().progress;
      if (current < 90) useUploadStore.getState().setProgress(current + 5);
    }, 300);
  }

  const stopProgress = () => {
    if (progressTimer) clearInterval(progressTimer);
  };

  try {
    if (draft.type !== "MEDIA") beforePublish();
    const result =
      draft.type === "MEDIA"
        ? await publishMediaPost(draft, queryClient, onProgress, undefined, { assertActive, beforePublish })
        : await publishDraftPost(draft, queryClient);

    stopProgress();

    if (!isCurrent()) return;

    if (useUploadStore.getState().cancelRequested) {
      useUploadStore.getState().setStatus("cancelled");
      return;
    }

    const refreshFeed = async () => {
      try {
        await invalidateFeed(queryClient);

        if (result?.post?.id) {
          await queryClient.refetchQueries({ queryKey: ["forYouFeed"], exact: true });
          movePostToFeedTop(queryClient, result.post.id, result.post);
        }
        await queryClient.refetchQueries({ queryKey: ["userPosts"] });
      } catch (err) {
        console.warn("[postUpload] background feed refresh failed:", err);
      }
    };

    useUploadStore.getState().setProgress(100);

    if (result?.post?.id) {
      useUploadStore.getState().setPostId(result.post.id);

      const normalized = normalizePost(result.post);
      if (normalized) {
        queryClient.setQueryData(["post", result.post.id], normalized);
      }

      movePostToFeedTop(queryClient, result.post.id, result.post);
    }

    await refreshFeed();

    useUploadStore.getState().setStatus("completed");

    if (useUploadStore.getState().exited) {
      // Only clear the draft that belonged to this upload; a newer post may
      // have replaced it while this one finished in the background.
      if (useCreatePostStore.getState().draft === draft) {
        useCreatePostStore.getState().resetDraft();
      }
      notifyUploadComplete();
    }
  } catch (error: any) {
    stopProgress();

    if (!isCurrent()) return;

    if (useUploadStore.getState().cancelRequested) {
      useUploadStore.getState().setStatus("cancelled");
      return;
    }

    const feedback = getNetworkModalCopy(
      error,
      error?.message || "Upload failed",
    );

    if (useUploadStore.getState().exited) {
      notifyUploadComplete("Upload failed", feedback.message);
    }

    useUploadStore.getState().setError({
      title: feedback.title,
      message: feedback.message,
    });
    useUploadStore.getState().setStatus("failed");
  }
}
