import { graphqlRequest } from "@/services/graphQL/graphqlClient";
import {
  extractPublicUrl,
  requestMediaUpload,
  uploadFileToStorage,
} from "@/services/graphQL/mutation/media/mediaUpload";
import { cleanAvatarUrl } from "@/services/utils/cleanAvatarUrl";
import { getMimeType } from "@/services/utils/mime";
import { compressImage, convertToSupportedFormat } from "@/services/utils/imageConversion";
import * as FileSystem from "expo-file-system/legacy";
import { AppError } from "@/utils/error";

/* =========================
   UPDATE PROFILE
========================= */

export async function updateProfile(input: {
  fullName?: string;
  bio?: string;
  bioLink?: string;
  avatarUrl?: string;
  location?: string;
  hideLikeCount?: boolean;
}) {
  const cleanedAvatarUrl = cleanAvatarUrl(input.avatarUrl);

  const query = `
mutation UpdateProfile(
  $bio: String
  $bioLink: String
  $fullName: String
  $avatarUrl: String
  $location: String
  $hideLikeCount: Boolean
) {
  updateProfile(
    bio: $bio
    bioLink: $bioLink
    fullName: $fullName
    avatarUrl: $avatarUrl
    location: $location
    hideLikeCount: $hideLikeCount
  ) {
    success
    profile {
      id
      bio
      bioLink
      displayName
      fullName
      username
      avatarUrl
      location
      hideLikeCount
    }
    error { code message }
  }
}
  `;

  const data = await graphqlRequest(query, {
    ...input,
    avatarUrl: cleanedAvatarUrl,
  });

  const res = data?.updateProfile;

  if (!res?.success) {
    const error = res?.error;
    if (
      error?.code === "VALIDATION_ERROR" ||
      error?.code === "RATE_LIMIT_EXCEEDED"
    ) {
      const dateMatch = error?.message?.match(/Next change on ([\w\s\d,]+)\./);
      throw Object.assign(
        new AppError(error?.message || "Failed to update profile", { code: error?.code }),
        {
          rateLimitDate: dateMatch ? dateMatch[1] : null,
        },
      );
    }
    throw new AppError(res?.error?.message || "Failed to update profile");
  }

  return res.profile;
}

/* =========================
   UPDATE USERNAME
========================= */

export type UpdateUsernameResponse = {
  success: boolean;
  username?: string;
  message?: string;
  errorCode?: string;
};

export async function updateUsername(
  username: string,
): Promise<UpdateUsernameResponse> {
  const mutation = `
    mutation ChangeMyUsername($username: String!) {
      updateUsername(username: $username) {
        success
        username
        message
        errorCode
      }
    }
  `;

  const data = await graphqlRequest(mutation, { username });

  const res = data?.updateUsername;

  if (!res?.success) {
    const dateMatch = res?.message?.match(/Next change on ([\w\s\d,]+)\./);
    throw Object.assign(
      new AppError(res?.message || "Failed to update username", { code: res?.errorCode }),
      {
        errorCode: res?.errorCode,
        rateLimitDate: dateMatch ? dateMatch[1] : null,
      },
    );
  }

  return res;
}

/* =========================
   UPDATE AVATAR
========================= */

export async function updateAvatar(file: { uri: string }) {
  const fileName = file.uri?.split("/").pop() || `avatar-${Date.now()}`;
  const fileType = getMimeType(file.uri, "IMAGE");
  const fileInfo = await FileSystem.getInfoAsync(file.uri);

  if (!fileInfo.exists) throw new Error("Avatar file does not exist");

  const convertedUri = await convertToSupportedFormat(file.uri, fileType);
  const compressedUri = await compressImage(convertedUri);

  const upload = await requestMediaUpload(
    fileName,
    fileType,
    fileInfo.size || 0,
  );
  await uploadFileToStorage(upload.uploadUrl, compressedUri, fileType);
  const avatarUrl = cleanAvatarUrl(extractPublicUrl(upload.uploadUrl));

  const query = `
mutation UpdateProfile( 
  $avatarUrl: String 
) {
  updateProfile( 
    avatarUrl: $avatarUrl 
  ) {
    success
    profile { 
      avatarUrl 
    }
    error { code message }
  }
}
  `;

  const data = await graphqlRequest(query, { avatarUrl });

  const res = data?.updateProfile;

  if (!res?.success) {
    throw new AppError(res?.error?.message || "Failed to update avatar");
  }

  return cleanAvatarUrl(res.profile?.avatarUrl) ?? null;
}
