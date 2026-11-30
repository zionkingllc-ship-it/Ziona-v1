import { Category } from "@/types/category";
import { BibleVerse, CreatePostDraft, MediaItem } from "@/types/createPost";
import { DISCOVER_CATEGORIES } from "@/constants/discoverCategories";
import { TEXT_MAX_LENGTH, effectiveLength } from "@/utils/textMeasure";

import { create } from "zustand";

type StartDraftType = "TEXT" | "MEDIA" | "BIBLE";

/**
 * Default tag ("All") for new drafts so the user never has to pick a category
 * before posting. They can still change it via the tag selector.
 * Uses the slug rather than the id: the id comes from the backend and differs
 * per environment, while the local "All" category always has slug "all".
 */
const DEFAULT_CATEGORY =
  DISCOVER_CATEGORIES.find((c) => c.slug === "all") ?? DISCOVER_CATEGORIES[0];

interface CreatePostState {
  draft: CreatePostDraft | null;

  mediaError: string;

  startDraft: (type: StartDraftType, mediaType?: "IMAGE" | "VIDEO") => void;

  setText: (text: string) => void;

  setMedia: (items: MediaItem[]) => void;

  setCategory: (category: Category) => void;

  setBibleVerse: (bible: BibleVerse) => void;

  setCaption: (caption: string) => void;

  setMediaError: (message: string) => void;

  resetDraft: () => void;
}

const MAX_LENGTH = TEXT_MAX_LENGTH;

export const useCreatePostStore = create<CreatePostState>((set) => ({
  draft: null,

  mediaError: "",

  /* =========================
     START DRAFT
  ========================= */

  startDraft: (type, mediaType) =>
    set((state) => {
      const prevText =
        state.draft?.type === "TEXT"
          ? state.draft.text ?? ""
          : "";

      const prevCategory = state.draft?.category;

      if (type === "TEXT") {
        return {
          draft: {
            type: "TEXT",
            text: prevText,
            category: prevCategory?.id ? prevCategory : DEFAULT_CATEGORY,
          },
        };
      }

      if (type === "MEDIA") {
        if (!mediaType) throw new Error("mediaType required");

        return {
          draft: {
            type: "MEDIA",
            mediaType,
            media: { items: [] },
            category: prevCategory?.id ? prevCategory : DEFAULT_CATEGORY,
          },
        };
      }

      if (type === "BIBLE") {
        return {
          draft: {
            type: "BIBLE",
            bibleVerse:
              state.draft?.type === "BIBLE"
                ? state.draft.bibleVerse
                : ({} as BibleVerse),

            //  NO TEXT IN BIBLE POSTS
            category: state.draft?.category?.id
              ? state.draft.category
              : DEFAULT_CATEGORY,
          },
        };
      }

      return { draft: state.draft };
    }),

  /* =========================
     TEXT
  ========================= */

  setText: (text) =>
    set((state) => {
      if (!state.draft) return state;

      // Weight newlines as full visual lines so Enter-spam counts against the budget.
      const verseLen =
        state.draft.type === "TEXT" ? (state.draft.bibleVerse?.text ?? "") : "";
      if (effectiveLength(text) + effectiveLength(verseLen) > MAX_LENGTH)
        return state;

      if (state.draft.type === "TEXT") {
        return {
          draft: { ...state.draft, text },
        };
      }

      // BIBLE should NOT accept text
      return state;
    }),

  /* =========================
     MEDIA
  ========================= */

  setMedia: (items) =>
    set((state) => {
      if (!state.draft || state.draft.type !== "MEDIA") return state;

      return {
        draft: {
          ...state.draft,
          media: { items },
        },
      };
    }),

  /* =========================
     CATEGORY
  ========================= */

  setCategory: (category) =>
    set((state) => {
      if (!state.draft) return state;

      return {
        draft: {
          ...state.draft,
          category,
        },
      };
    }),

  /* =========================
     BIBLE
  ========================= */

  setBibleVerse: (bible) =>
    set((state) => {
      if (!state.draft) return state;

      /* ================= TEXT ================= */
      if (state.draft.type === "TEXT") {
        return {
          draft: {
            ...state.draft,
            bibleVerse: bible, // ✅ ADD, DO NOT SWITCH TYPE
          },
        };
      }

      /* ================= BIBLE ================= */
      if (state.draft.type === "BIBLE") {
        return {
          draft: {
            ...state.draft,
            bibleVerse: bible,
          },
        };
      }

      return state;
    }),

  /* =========================
     CAPTION (MEDIA ONLY)
  ========================= */

  setCaption: (caption: string) =>
    set((state) => {
      if (!state.draft || state.draft.type !== "MEDIA") return state;

      return {
        draft: {
          ...state.draft,
          caption,
        },
      };
    }),

  /* =========================
     MEDIA ERROR
  ========================= */

  setMediaError: (message) => set({ mediaError: message }),

  /* =========================
     RESET
  ========================= */

  resetDraft: () => set({ draft: null, mediaError: "" }),
}));