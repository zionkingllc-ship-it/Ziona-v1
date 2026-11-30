import { create } from "zustand";

/**
 * Holds the pending current/new password while the user completes the
 * email OTP on a separate verification screen. In-memory only (never
 * persisted, never placed in the route/URL) so the passwords don't leak
 * to disk or logs.
 */
type PasswordChangeState = {
  currentPassword: string;
  newPassword: string;
  set: (payload: { currentPassword: string; newPassword: string }) => void;
  clear: () => void;
};

export const usePasswordChangeStore = create<PasswordChangeState>((set) => ({
  currentPassword: "",
  newPassword: "",
  set: ({ currentPassword, newPassword }) =>
    set({ currentPassword, newPassword }),
  clear: () => set({ currentPassword: "", newPassword: "" }),
}));