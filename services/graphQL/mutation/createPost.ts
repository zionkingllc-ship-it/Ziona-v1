import { graphqlRequest } from "@/services/graphQL/graphqlClient";
import { AppError } from "@/utils/error";

export async function createMediaPost(variables: {
  category: string;
  caption?: string | null;
  mediaIds?: string[];
  mediaUrls?: string[];
  mediaType?: string;
}) {
  const mutation = `
    mutation CreateNewPost(
      $postType: PostType!
      $category: String!
      $caption: String
      $mediaIds: [String!]
      $mediaUrls: [String!]
      $mediaType: MediaType
    ) {
      createPost(
        postType: $postType
        category: $category
        caption: $caption
        mediaIds: $mediaIds
        mediaUrls: $mediaUrls
        mediaType: $mediaType
      ) {
        success
        post {
          id
          type
          caption
          createdAt
          author {
            id
            username
            displayName
            avatarUrl
          }
          category {
            slug
            textPostBg
            bgColor
            id
            label
          }
          media {
            url
            type
            thumbnailUrl
            width
            height
          }
        }
        error {
          code
          message
          field
        }
      }
    }
  `;

  const data = await graphqlRequest(mutation, {
    ...variables,
    postType: "MEDIA",
  });

  const res = data?.createPost;

  if (!res?.success) {
    throw new AppError(res?.error?.message || "Failed to create media post", { code: res?.error?.code });
  }

  return res;
}

export async function createTextPost(variables: {
  textMessage?: string | null;
  category?: string;
  scriptureBook?: string;
  scriptureChapter?: number;
  scriptureVerseStart?: number;
  scriptureVerseEnd?: number;
  scriptureTranslation?: string;
  bibleMessage?: string;
}) {
  const mutation = `
    mutation CreateNewPost(
      $postType: PostType!
      $textMessage: String
      $category: String
      $scriptureBook: String
      $scriptureChapter: Int
      $scriptureVerseStart: Int
      $scriptureVerseEnd: Int
      $scriptureTranslation: String
      $bibleMessage: String
    ) {
      createPost(
        postType: $postType
        textMessage: $textMessage
        category: $category
        scriptureBook: $scriptureBook
        scriptureChapter: $scriptureChapter
        scriptureVerseStart: $scriptureVerseStart
        scriptureVerseEnd: $scriptureVerseEnd
        scriptureTranslation: $scriptureTranslation
        bibleMessage: $bibleMessage
      ) {
        success
        post {
          id
          type
          textMessage
          createdAt
          author {
            id
            username
            displayName
            avatarUrl
          }
          category {
            slug
            textPostBg
            bgColor
            id
            label
          }
          scripture {
            reference
            text
            translation
          }
        }
        error {
          code
          message
          field
        }
      }
    }
  `;

  const data = await graphqlRequest(mutation, {
    ...variables,
    postType: "TEXT",
  });

  const res = data?.createPost;

  if (!res?.success) {
    throw new AppError(res?.error?.message || "Failed to create text post", { code: res?.error?.code });
  }

  return res;
}

export async function createBiblePost(variables: {
  textMessage?: string | null;
  category: string;
  scriptureBook: string;
  scriptureChapter: number;
  scriptureVerseStart: number;
  scriptureVerseEnd?: number;
  scriptureTranslation: string;
  bibleMessage?: string | null;
}) {
  const mutation = `
    mutation CreateNewPost(
      $postType: PostType!
      $textMessage: String
      $category: String
      $scriptureBook: String
      $scriptureChapter: Int
      $scriptureVerseStart: Int
      $scriptureVerseEnd: Int
      $scriptureTranslation: String
      $bibleMessage: String
    ) {
      createPost(
        postType: $postType
        textMessage: $textMessage
        category: $category
        scriptureBook: $scriptureBook
        scriptureChapter: $scriptureChapter
        scriptureVerseStart: $scriptureVerseStart
        scriptureVerseEnd: $scriptureVerseEnd
        scriptureTranslation: $scriptureTranslation
        bibleMessage: $bibleMessage
      ) {
        success
        post {
          id
          type
          textMessage
          createdAt
          author {
            id
            username
            displayName
            avatarUrl
          }
          category {
            slug
            textPostBg
            bgColor
            id
            label
          }
          scripture {
            reference
            text
            translation
          }
        }
        error {
          code
          message
          field
        }
      }
    }
  `;

  const data = await graphqlRequest(mutation, {
    ...variables,
    postType: "BIBLE",
  });

  const res = data?.createPost;

  if (!res?.success) {
    throw new AppError(res?.error?.message || "Failed to create bible post", { code: res?.error?.code });
  }

  return res;
}
