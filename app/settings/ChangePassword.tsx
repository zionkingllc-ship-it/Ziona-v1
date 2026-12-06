import Header from "@/components/layout/header";
import { KeyboardAvoidingWrapper } from "@/components/layout/KeyboardAvoidingWrapper";
import { SimpleButton } from "@/components/ui/centerTextButton";
import SuccessModal from "@/components/ui/modals/successModal";
import { TextInputWithIcon } from "@/components/ui/TextInputWithIcon";
import colors from "@/constants/colors";
import {
  useAddPassword,
  useChangePassword,
  useRequestPasswordChangeOtp,
} from "@/hooks/useAccountSettings";
import { useAuthStore } from "@/store/useAuthStore";
import { usePasswordChangeStore } from "@/store/usePasswordChangeStore";
import { getNetworkModalCopy } from "@/utils/network/getNetworkModalCopy";
import { AppError, getErrorMessage } from "@/utils/error";
import { Eye, EyeClosed } from "@tamagui/lucide-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, XStack, YStack, View } from "tamagui";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ChangePasswordScreen() {
  const changePassword = useChangePassword();
  const addPassword = useAddPassword();
  const requestOtp = useRequestPasswordChangeOtp();
  const clearSession = useAuthStore((state) => state.clearSession);
  const hasPassword = useAuthStore((state) => state.user?.hasPassword);
  // OAuth-only accounts (Google sign-in) have no password yet: don't ask for a
  // current password — they're setting their first one here.
  const isAddMode = hasPassword === false;
  const currentRequired = !isAddMode;
  const router = useRouter();
  const setPendingChange = usePasswordChangeStore((s) => s.set);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState("");
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [errorModalTitle, setErrorModalTitle] = useState("Error");
  const [errorModalMessage, setErrorModalMessage] = useState("An error occurred. Please try again.");

  const [modalVisible, setModalVisible] = useState(false);
  // Capture the mode at submit time. A successful add flips `hasPassword` to
  // true (so the screen becomes "change password" for next time), but the
  // success modal must keep the add-mode copy/behavior.
  const [successIsAdd, setSuccessIsAdd] = useState(false);

  const hasLength = newPassword.length >= 8 && newPassword.length <= 20;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(newPassword);
  const passwordsMatch = newPassword === confirmPassword;

  const isValid =
    (!currentRequired || currentPassword.length > 0) &&
    hasLength &&
    hasLetterAndNumber &&
    hasSpecial &&
    passwordsMatch;
  const canSubmit = isValid;

  const showErrorModal = (title: string, message: string) => {
    setErrorModalTitle(title);
    setErrorModalMessage(message);
    setErrorModalVisible(true);
  };

  const resetFields = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async () => {
    if (!canSubmit || changePassword.isPending) return;

    setError("");

    // Add-first-password (OAuth-only): no OTP, no current password.
    if (isAddMode) {
      try {
        setSuccessIsAdd(true);
        await addPassword.mutateAsync(newPassword);
        setModalVisible(true);
        resetFields();
      } catch (e: any) {
        const feedback = getNetworkModalCopy(
          e,
          getErrorMessage(e) || "Failed to add password",
        );
        showErrorModal(
          feedback.title || "Error",
          feedback.message || "An error occurred. Please try again.",
        );
      }
      return;
    }

    // Change password: try first without a code. If the backend requires an
    // email OTP, move to the dedicated verification screen (the code is NOT
    // collected on this page).
    try {
      setSuccessIsAdd(false);
      await changePassword.mutateAsync({ currentPassword, newPassword });
      setModalVisible(true);
      resetFields();
    } catch (e: any) {
      const errorCode = e instanceof AppError ? e.code : undefined;

      if (errorCode === "OTP_REQUIRED") {
        setPendingChange({ currentPassword, newPassword });
        // Send the code; the verification page can also resend if needed.
        try {
          await requestOtp.mutateAsync();
        } catch {
          // Non-fatal — the verify page offers "Resend code".
        }
        router.push("/settings/VerifyPasswordOtp");
        return;
      }

      const feedback = getNetworkModalCopy(
        e,
        getErrorMessage(e) || "Failed to change password",
      );
      showErrorModal(
        feedback.title || "Error",
        feedback.message || "An error occurred. Please try again.",
      );
    }
  };

  const handleSuccessClose = async () => {
    setModalVisible(false);
    // Adding a first password does not sign the user out; just go back.
    if (successIsAdd) {
      router.back();
      return;
    }
    await clearSession();
    router.replace("/(auth)");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
      <KeyboardAvoidingWrapper>
        <Header heading={isAddMode ? "Add a password" : "Change password"} />

        <YStack padding="$4" gap="$4" marginTop="$4">
          {currentRequired ? (
            <TextInputWithIcon
              value={currentPassword}
              placeholder="Enter current password"
              headingText="Current Password"
              secureTextEntry={!showCurrent}
              isValid={error ? false : undefined}
              onChangeText={(t) => {
                setCurrentPassword(t);
                setError("");
              }}
              endIcon={showCurrent ? <Eye size={20} /> : <EyeClosed size={20} />}
              endIconVisible={currentPassword.length > 0}
              onEndIconPress={() => setShowCurrent((p) => !p)}
            />
          ) : null}

          {error ? (
            <Text fontFamily="$body" fontWeight="400" color={colors.DEBIT_RED} fontSize={12}>
              {error}
            </Text>
          ) : null}

          <TextInputWithIcon
            value={newPassword}
            placeholder="Enter new password"
            headingText="New Password"
            secureTextEntry={!showNew}
            onChangeText={(t) => {
              setNewPassword(t);
              setError("");
            }}
            endIcon={showNew ? <Eye size={20} /> : <EyeClosed size={20} />}
            endIconVisible={newPassword.length > 0}
            onEndIconPress={() => setShowNew((p) => !p)}
          />

          <TextInputWithIcon
            value={confirmPassword}
            placeholder="Retype new password"
            headingText="Retype new password"
            secureTextEntry={!showConfirm}
            onChangeText={(t) => {
              setConfirmPassword(t);
              setError("");
            }}
            endIcon={showConfirm ? <Eye size={20} /> : <EyeClosed size={20} />}
            endIconVisible={confirmPassword.length > 0}
            onEndIconPress={() => setShowConfirm((p) => !p)}
          />

          {confirmPassword.length > 0 && !passwordsMatch ? (
            <Text fontFamily="$body" fontWeight="400" color={colors.DEBIT_RED} fontSize={12}>
              Passwords do not match.
            </Text>
          ) : null}

          <YStack gap="$2" marginTop="$2">
            <Text fontFamily="$body" fontWeight="500" color={colors.black}>
              Your password must have at least:
            </Text>

            <Rule ok={hasLength} text="8 characters (20 max)" />
            <Rule ok={hasLetterAndNumber} text="1 letter and 1 number" />
            <Rule
              ok={hasSpecial}
              text="1 special character (Example: ?! @ &)"
            />
          </YStack>

          {!isAddMode && (
            <XStack alignItems="center" gap="$2" marginTop="$3">
              <View
                width={18}
                height={18}
                borderRadius={4}
                backgroundColor={colors.SUCCESS_GREEN}
                justifyContent="center"
                alignItems="center"
              >
                <Text fontFamily="$body" fontWeight="400" color={colors.white} fontSize={12}>
                  ✓
                </Text>
              </View>

              <Text fontFamily="$body" fontSize={13} fontWeight="400" color={colors.secondaryGray} flex={1}>
                All devices will be signed out for security after the password changes.
              </Text>
            </XStack>
          )}

          <SimpleButton
            text={isAddMode ? "Add a password" : "Change password"}
            loading={isAddMode ? addPassword.isPending : changePassword.isPending}
            disabled={!canSubmit}
            color={canSubmit ? colors.primary : colors.inactiveButton}
            textColor={colors.white}
            onPress={handleSubmit}
          />
        </YStack>

        <SuccessModal
          visible={modalVisible}
          onClose={handleSuccessClose}
          title={successIsAdd ? "Password added" : "Password updated"}
          message={
            successIsAdd
              ? "You can now sign in with your email and password."
              : "Your password has been changed. Sign in again with your new password."
          }
          type="success"
          withButton
          buttonText={successIsAdd ? "Done" : "Sign in"}
          onButtonPress={handleSuccessClose}
        />

        <SuccessModal
          visible={errorModalVisible}
          onClose={() => setErrorModalVisible(false)}
          title={errorModalTitle}
          message={errorModalMessage}
          type="failed"
        />
      </KeyboardAvoidingWrapper>
    </SafeAreaView>
  );
}

function Rule({ ok, text }: { ok: boolean; text: string }) {
  return (
    <Text fontFamily="$body" fontWeight="400" color={ok ? colors.SUCCESS_GREEN : colors.gray} fontSize={13}>
      ✓ {text}
    </Text>
  );
}