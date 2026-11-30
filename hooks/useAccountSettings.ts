import { useMutation } from "@tanstack/react-query";
import { useAuthStore } from "@/store/useAuthStore";
import { authApi } from "@/services/api/authApi";
import {
  addPassword as addPasswordMutation,
  changePassword as changePasswordMutation,
  requestPasswordChangeOtp as requestPasswordChangeOtpMutation,
} from "@/services/graphQL/mutation/changePassword";
/* =========================
   CHANGE PASSWORD
 ========================= */

export function useChangePassword() {
  return useMutation({
    mutationFn: async (payload: {
      currentPassword: string;
      newPassword: string;
      signOutOtherDevices?: boolean;
      otpCode?: string;
    }) => {
      return await changePasswordMutation(
        payload.currentPassword,
        payload.newPassword,
        payload.signOutOtherDevices ?? true,
        payload.otpCode,
      );
    },
  });
}

export function useRequestPasswordChangeOtp() {
  return useMutation({
    mutationFn: requestPasswordChangeOtpMutation,
  });
}

/* =========================
   ADD PASSWORD (OAuth-only accounts)
   ========================= */

export function useAddPassword() {
  return useMutation({
    mutationFn: async (password: string) => {
      return await addPasswordMutation(password);
    },
    onSuccess: () => {
      // The account now has a password; reflect it so the UI switches to
      // "change password" mode and the settings entry updates.
      useAuthStore.setState((s) =>
        s.user ? { user: { ...s.user, hasPassword: true } } : s,
      );
    },
  });
}

/* =========================
   DEACTIVATE ACCOUNT
 ========================= */

export function useDeactivateAccount() {
  const { clearSession } = useAuthStore();

  return useMutation({
    mutationFn: async () => {
      return await authApi.deactivateAccount();
    },
    onSuccess: async () => {
      await clearSession();
    },
  });
}

/* =========================
   DELETE ACCOUNT
 ========================= */

export function useDeleteAccount() {
  const { clearSession } = useAuthStore();

  return useMutation({
    mutationFn: async (payload: { reason: string; detail?: string; acknowledgePermanentDeletion: boolean; password: string }) => {
      return await authApi.deleteAccount(payload);
    },
    onSuccess: async () => {
      await clearSession();
    },
  });
}

/* =========================
   LOGOUT
 ========================= */

export function useLogout() {
  const { logout } = useAuthStore();

  return useMutation({
    mutationFn: logout,
  });
}
