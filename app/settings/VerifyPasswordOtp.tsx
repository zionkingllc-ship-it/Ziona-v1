import OtpContainer from "@/components/auth/OtpContainer";
import { KeyboardAvoidingWrapper } from "@/components/layout/KeyboardAvoidingWrapper";
import Header from "@/components/layout/header";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import SuccessModal from "@/components/ui/modals/successModal";
import colors from "@/constants/colors";
import {
  useChangePassword,
  useRequestPasswordChangeOtp,
} from "@/hooks/useAccountSettings";
import { useAuthStore } from "@/store/useAuthStore";
import { usePasswordChangeStore } from "@/store/usePasswordChangeStore";
import { getNetworkModalCopy } from "@/utils/network/getNetworkModalCopy";
import { AppError, getErrorMessage } from "@/utils/error";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { Image, Text, YStack } from "tamagui";

const OTP_LENGTH = 6;

export default function VerifyPasswordOtpScreen() {
  const changePassword = useChangePassword();
  const requestOtp = useRequestPasswordChangeOtp();
  const clearSession = useAuthStore((state) => state.clearSession);
  const email = useAuthStore((state) => state.user?.email);

  const currentPassword = usePasswordChangeStore((s) => s.currentPassword);
  const newPassword = usePasswordChangeStore((s) => s.newPassword);
  const clearPendingChange = usePasswordChangeStore((s) => s.clear);

  const [timer, setTimer] = useState(50);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));

  const [errorVisible, setErrorVisible] = useState(false);
  const [errorTitle, setErrorTitle] = useState("Unable to continue");
  const [errorMessage, setErrorMessage] = useState("Please check the code and try again");

  const [successVisible, setSuccessVisible] = useState(false);

  /* ---------------- TIMER ---------------- */

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = (seconds: number) => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTimer(seconds);
    intervalRef.current = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          intervalRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    startTimer(50);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // No pending change (e.g. deep link / app reload): nothing to verify.
  useEffect(() => {
    if (!currentPassword && !newPassword) {
      router.replace("/settings/ChangePassword");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- SUBMIT OTP ---------------- */

  const submitOtp = async (code: string) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    Keyboard.dismiss();

    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
        otpCode: code,
      });
      clearPendingChange();
      setIsSubmitting(false);
      setSuccessVisible(true);
    } catch (error: any) {
      const errorCode = error instanceof AppError ? error.code : undefined;
      const feedback = getNetworkModalCopy(
        error,
        getErrorMessage(error) || "Unable to verify the code",
      );

      // Invalid/expired codes clear the inputs so the user can retype.
      if (
        errorCode &&
        ["INVALID_OTP", "OTP_EXPIRED", "OTP_VALIDATION_FAILED", "MAX_ATTEMPTS_REACHED"].includes(
          errorCode,
        )
      ) {
        setOtpDigits(Array(OTP_LENGTH).fill(""));
      }

      setErrorTitle(feedback.title || "Unable to continue");
      setErrorMessage(feedback.message || "Please check the code and try again");
      setErrorVisible(true);
      setIsSubmitting(false);
    }
  };

  /* ---------------- RESEND OTP ---------------- */

  const resendCode = async () => {
    if (isResending) return;

    setErrorVisible(false);
    setIsResending(true);
    startTimer(50);

    try {
      await requestOtp.mutateAsync();
    } catch (error: any) {
      setErrorTitle(getErrorMessage(error) || "Unable to resend code");
      setErrorMessage(getErrorMessage(error) || "Please try again");
      setErrorVisible(true);
    } finally {
      setIsResending(false);
    }
  };

  /* ---------------- SUCCESS ---------------- */

  const handleSuccessClose = async () => {
    setSuccessVisible(false);
    clearPendingChange();
    await clearSession();
    router.replace("/(auth)");
  };

  /* ---------------- RENDER ---------------- */

  return (
    <KeyboardAvoidingWrapper>
      <Header />
      <YStack flex={1} padding="$4" gap="$4" marginTop="$10">
        <Image
          source={require("@/assets/images/messageIcon.png")}
          width="$7"
          height="$7"
          borderRadius="$6"
          alignSelf="center"
        />

        <YStack alignItems="center" gap="$2.5">
          <Text fontFamily="$body" fontSize="$4" fontWeight="600">
            Enter your OTP
          </Text>

          <Text
            fontFamily="$body"
            fontSize="$3"
            color={colors.subHeader}
            textAlign="center"
          >
            Please enter the 6-digit code sent to{"\n"}
            <Text fontFamily="$body" fontWeight="600" color={colors.black}>
              {email || "your email"}
            </Text>
          </Text>
        </YStack>

        {/* OTP INPUTS */}

        <OtpContainer
          length={OTP_LENGTH}
          value={otpDigits}
          onChange={setOtpDigits}
        />

        {/* RESEND */}

        <YStack alignItems="center" marginTop="$6">
          <Text fontSize={16} fontFamily="$body" color={colors.subHeader}>
            Didn’t receive a code?
          </Text>

          {timer > 0 ? (
            <Text
              fontSize={16}
              fontFamily="$body"
              color={colors.headerText}
              textDecorationLine="underline"
            >
              You can request a new code in 0:
              {timer.toString().padStart(2, "0")}s
            </Text>
          ) : (
            <Text
              onPress={resendCode}
              style={{ marginTop: 10 }}
              fontFamily="$body"
              fontSize={16}
              color={colors.black}
              textDecorationLine="underline"
            >
              {isResending ? "Resending..." : "Resend code"}
            </Text>
          )}
        </YStack>

        {/* SUBMIT */}

        <PrimaryButton
          onPress={() => {
            if (otpDigits.every((digit) => digit !== "")) {
              submitOtp(otpDigits.join(""));
            }
          }}
          disabled={!otpDigits.every((digit) => digit !== "") || isSubmitting}
          loading={isSubmitting}
          style={{ marginTop: 8 }}
          text="Submit OTP"
          textColor={colors.white}
          color={colors.primary}
        />
      </YStack>

      {/* ERROR MODAL */}

      <SuccessModal
        visible={errorVisible}
        type="failed"
        autoClose
        duration={3000}
        onClose={() => setErrorVisible(false)}
        title={errorTitle}
        message={errorMessage}
      />

      {/* SUCCESS MODAL */}

      <SuccessModal
        visible={successVisible}
        onClose={handleSuccessClose}
        title="Password updated"
        message="Your password has been changed. Sign in again with your new password."
        type="success"
        withButton
        buttonText="Sign in"
        onButtonPress={handleSuccessClose}
      />
    </KeyboardAvoidingWrapper>
  );
}