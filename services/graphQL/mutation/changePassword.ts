import { graphqlRequest } from "@/services/graphQL/graphqlClient";
import { AppError } from "@/utils/error";

const CHANGE_PASSWORD_MUTATION = `
  mutation ChangePassword($currentPassword: String!, $newPassword: String!, $signOutOtherDevices: Boolean, $otpCode: String) {
    changePassword(currentPassword: $currentPassword, newPassword: $newPassword, signOutOtherDevices: $signOutOtherDevices, otpCode: $otpCode) {
      success
      message
      errorCode
      signedOutDevices
      error {
        code
        message
      }
    }
  }
`;

const REQUEST_PASSWORD_CHANGE_OTP_MUTATION = `
  mutation RequestPasswordChangeOtp {
    requestPasswordChangeOtp {
      success
      message
      errorCode
      expiresIn
      resendAfter
      purpose
    }
  }
`;

const ADD_PASSWORD_MUTATION = `
  mutation AddPassword($password: String!) {
    addPassword(password: $password) {
      success
      message
      errorCode
    }
  }
`;

export async function addPassword(password: string): Promise<void> {
  const data = await graphqlRequest(ADD_PASSWORD_MUTATION, { password });
  const result = data?.addPassword;

  if (!result?.success) {
    throw new AppError(
      result?.message || "Failed to add password",
      { code: result?.errorCode },
    );
  }
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
  signOutOtherDevices?: boolean,
  otpCode?: string,
): Promise<void> {
  const data = await graphqlRequest(CHANGE_PASSWORD_MUTATION, {
    currentPassword,
    newPassword,
    signOutOtherDevices: signOutOtherDevices ?? true,
    otpCode,
  });

  const result = data?.changePassword;

  if (!result?.success) {
    const errMsg = result?.error?.message || result?.message || "Failed to change password";
    const errorCode = result?.errorCode || result?.error?.code;
    throw new AppError(errMsg, { code: errorCode });
  }
}

export async function requestPasswordChangeOtp(): Promise<{
  message?: string;
  expiresIn?: number;
  resendAfter?: number;
}> {
  const data = await graphqlRequest(REQUEST_PASSWORD_CHANGE_OTP_MUTATION);
  const result = data?.requestPasswordChangeOtp;

  if (!result?.success) {
    throw new AppError(
      result?.message || "Failed to send verification code",
      { code: result?.errorCode },
    );
  }

  return {
    message: result?.message,
    expiresIn: result?.expiresIn,
    resendAfter: result?.resendAfter,
  };
}
