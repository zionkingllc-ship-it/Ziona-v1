const messages: Record<string, string> = {
  INVALID_CREDENTIALS: "The email or password is incorrect. Check both and try again.",
  ACCOUNT_SUSPENDED: "Your account is suspended. Contact support@ziona.app for help.",
  ACCOUNT_DEACTIVATED: "Your account is deactivated. Contact support@ziona.app for help restoring access.",
  ACCOUNT_PENDING_DELETION: "Your account is scheduled for deletion. Contact support@ziona.app for help.",
  EMAIL_ALREADY_REGISTERED: "This email is already registered. Sign in or reset your password.",
  USERNAME_TAKEN: "That username is taken. Please choose another.",
  USERNAME_INVALID: "Use only letters, numbers, and underscores for your username.",
  USERNAME_LENGTH_INVALID: "Check the username length and try again.",
  PASSWORD_WEAK: "Choose a stronger password using the requirements shown below.",
  EMAIL_NOT_VERIFIED: "Verify your email before signing in. Check your inbox for a verification code.",
  INVALID_OTP: "That code is incorrect. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Request a new code.",
  OTP_NOT_FOUND: "Request a new verification code and try again.",
  INVALID_RESET_TOKEN: "Your reset session has expired. Request a new password reset code.",
  AGE_RESTRICTION: "You do not meet the minimum age requirement to create an account.",
  INVALID_DATE_FORMAT: "Enter a valid date of birth.",
  MISSING_FIELDS: "Complete all required fields and try again.",
  USER_NOT_FOUND: "We couldn't complete this request. Check your account details and try again.",
  NETWORK_ERROR: "Unable to connect. Check your internet connection and try again.",
  TIMEOUT: "The request took too long. Please try again.",
  EMAIL_REGISTERED_WITH_PASSWORD: "Use your email and password to sign in to this account.",
  EMAIL_REGISTERED_WITH_DIFFERENT_PROVIDER: "Use the sign-in method you originally used for this account.",
};
export function getAuthErrorMessage(error: unknown): string {
  const e = error as { code?: string; errorCode?: string; status?: number; response?: { status?: number; data?: { errorCode?: string; code?: string; error?: { code?: string } } } } | null;
  const data = e?.response?.data;
  const code = data?.errorCode || data?.error?.code || data?.code || e?.errorCode || e?.code || "";
  const status = e?.response?.status ?? e?.status;
  if (["RATE_LIMIT_EXCEEDED", "MAX_ATTEMPTS_REACHED", "RESEND_COOLDOWN"].includes(code) || status === 429) return "Too many attempts. Please wait a few minutes before trying again.";
  if (messages[code]) return messages[code];
  if (status && status >= 500) return "We're having trouble connecting to our service. Please try again shortly.";
  if (status === 401) return "We couldn't verify your sign-in. Check your details and try again.";
  if (status === 403) return "We couldn't complete this request for your account. Contact support@ziona.app for help.";
  if (status === 400 || status === 422) return "Check the details you entered and try again.";
  return "We couldn't complete your request. Please try again. If this continues, contact support@ziona.app.";
}
