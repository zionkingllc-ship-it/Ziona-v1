import { graphqlRequest } from "@/services/graphQL/graphqlClient";
import { AppError } from "@/utils/error";

export type ShareProfileResult = {
  success: boolean;
  shareUrl: string | null;
  shareId?: string | null;
  shareType?: string | null;
  message?: string | null;
};

/**
 * Generate a public share link for a user profile (backend `shareProfileExternal`).
 * Returns the absolute share URL to hand to the native share sheet / copy action.
 */
export async function shareProfileExternal(userId: string): Promise<ShareProfileResult> {
  const query = `
    mutation ShareProfileExternal($userId: String!) {
      shareProfileExternal(userId: $userId) {
        success
        shareUrl
        shareId
        shareType
        message
        error {
          code
          message
        }
      }
    }
  `;

  const data = await graphqlRequest(query, { userId });
  const res = data?.shareProfileExternal;

  if (!res?.success) {
    throw new AppError(res?.error?.message || "Failed to create share link", {
      code: res?.error?.code,
    });
  }

  return {
    success: res.success,
    shareUrl: res.shareUrl ?? null,
    shareId: res.shareId ?? null,
    shareType: res.shareType ?? null,
    message: res.message ?? null,
  };
}