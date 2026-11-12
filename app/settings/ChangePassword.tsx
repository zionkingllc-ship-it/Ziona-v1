import Header from "@/components/layout/header";
import { KeyboardAvoidingWrapper } from "@/components/layout/KeyboardAvoidingWrapper";
import { SimpleButton } from "@/components/ui/centerTextButton";
import SuccessModal from "@/components/ui/modals/successModal";
import { TextInputWithIcon } from "@/components/ui/TextInputWithIcon";
import OtpContainer from "@/components/auth/OtpContainer";
import colors from "@/constants/colors";
import {
  useChangePassword,
  useRequestPasswordChangeOtp,
} from "@/hooks/useAccountSettings";
import { useAuthStore } from "@/store/useAuthStore";
import { getNetworkModalCopy } from "@/utils/network/getNetworkModalCopy";
import { AppError, getErrorMessage } from "@/utils/error";
import { Eye, EyeClosed } from "@tamagui/lucide-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, XStack, YStack, View } from "tamagui";
import { SafeAreaView } from "react-native-safe-area-context";

const OTP_LENGTH = 6;
const OTP_ERROR_CODES = new Set([
  "INVALID_OTP",
  "OTP_EXPIRED",
  "OTP_VALIDATION_FAILED",
  "MAX_ATTEMPTS_REACHED",
]);

export default function ChangePasswordScreen() {
  const changePassword = useChangePassword();
  const requestOtp = useRequestPasswordChangeOtp();
  const clearSession = useAuthStore((state) => state.clearSession);
  const router = useRouter();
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

  const [otpRequired, setOtpRequired] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [otpNotice, setOtpNotice] = useState("");

  const hasLength = newPassword.length >= 8 && newPassword.length <= 20;
  const hasLetterAndNumber = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const hasSpecial = /[!@#$%^&*()_+\-=\[\]{}|;:,.<>?]/.test(newPassword);
  const passwordsMatch = newPassword === confirmPassword;
  const otpComplete = otpDigits.every((digit) => digit !== "");

  const isValid =
    currentPassword.length > 0 &&
    hasLength &&
    hasLetterAndNumber &&
    hasSpecial &&
    passwordsMatch;
  const canSubmit = isValid && (!otpRequired || otpComplete);

  const showErrorModal = (title: string, message: string) => {
    setErrorModalTitle(title);
    setErrorModalMessage(message);
    setErrorModalVisible(true);
  };

  const handleSubmit = async () => {
    if (!canSubmit || changePassword.isPending) return;

    setError("");

    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
        otpCode: otpRequired ? otpDigits.join("") : undefined,
      });

      setModalVisible(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtpDigits(Array(OTP_LENGTH).fill(""));
    } catch (e: any) {
      const errorCode = e instanceof AppError ? e.code : undefined;

      if (errorCode === "OTP_REQUIRED") {
        try {
          const result = await requestOtp.mutateAsync();
          setOtpRequired(true);
          setOtpDigits(Array(OTP_LENGTH).fill(""));
          setOtpNotice(
            result?.message || "Enter the verification code sent to your email.",
          );
          setError("");
        } catch (otpError: any) {
          const feedback = getNetworkModalCopy(
            otpError,
            getErrorMessage(otpError) || "Failed to send verification code",
          );
          showErrorModal(
            feedback.title || "Error",
            feedback.message || "An error occurred. Please try again.",
          );
        }
        return;
      }

      if (errorCode && OTP_ERROR_CODES.has(errorCode)) {
        setError(getErrorMessage(e) || "The verification code is invalid or expired.");
        setOtpDigits(Array(OTP_LENGTH).fill(""));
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
    await clearSession();
    router.replace("/(auth)");
  };

  const resendCode = async () => {
    if (requestOtp.isPending) return;
    try {
      const result = await requestOtp.mutateAsync();
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setOtpNotice(
        result?.message || "A new verification code was sent to your email.",
      );
      setError("");
    } catch (e: any) {
      setError(getErrorMessage(e) || "Failed to resend verification code.");
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }}>
      <KeyboardAvoidingWrapper>
        <Header heading="Change password" />

        <YStack padding="$4" gap="$4" marginTop="$4">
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

          {otpRequired ? (
            <YStack gap="$2" marginTop="$3">
              <Text fontFamily="$body" fontWeight="500" color={colors.black} textAlign="center">
                Enter verification code
              </Text>
              <Text
                fontFamily="$body"
                fontWeight="400"
                fontSize={12}
                color={colors.gray}
                textAlign="center"
              >
                {otpNotice}
              </Text>
              <OtpContainer
                length={OTP_LENGTH}
                value={otpDigits}
                onChange={(value) => {
                  setOtpDigits(value);
                  setError("");
                }}
              />
              <Text
                onPress={resendCode}
                fontFamily="$body"
                fontWeight="500"
                fontSize={13}
                color={colors.primary}
                textAlign="center"
                marginTop="$2"
              >
                {requestOtp.isPending ? "Sending..." : "Resend code"}
              </Text>
            </YStack>
          ) : null}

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

          <SimpleButton
            text="Change password"
            loading={changePassword.isPending || requestOtp.isPending}
            disabled={!canSubmit || requestOtp.isPending}
            color={canSubmit ? colors.primary : colors.inactiveButton}
            textColor={colors.white}
            onPress={handleSubmit}
          />
        </YStack>

        <SuccessModal
          visible={modalVisible}
          onClose={handleSuccessClose}
          title="Password updated"
          message="Your password has been changed. Sign in again with your new password."
          type="success"
          withButton
          buttonText="Sign in"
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
