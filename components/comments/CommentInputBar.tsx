import colors from "@/constants/colors";
import React, { memo, forwardRef } from "react";
import { Pressable, TextInput, TouchableOpacity } from "react-native";
import { Image, Text, View, XStack } from "tamagui";

type CommentInputBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  replyName: string | null;
  onCancelReply: () => void;
  isFocused: boolean;
  onFocus: () => void;
  onBlur: () => void;
};

/**
 * Memoized comment input + send button.
 * Lives outside the comments FlatList so list re-renders (new pages, likes)
 * never remount the TextInput and drop keyboard focus. Focus is owned here
 * via the forwarded ref; sending never blurs so the keyboard stays up.
 */
const CommentInputBar = memo(
  forwardRef<TextInput, CommentInputBarProps>(function CommentInputBar(
    {
      value,
      onChangeText,
      onSend,
      sending,
      replyName,
      onCancelReply,
      isFocused,
      onFocus,
      onBlur,
    },
    ref,
  ) {
    const disabled = sending || !value.trim();
    return (
      <View>
        {replyName && (
          <XStack paddingHorizontal="$3" paddingVertical="$2" backgroundColor="#f5f5f5" gap="$2" alignItems="center">
            <Text fontSize={12} color={colors.gray}>Replying to {replyName}</Text>
            <TouchableOpacity onPress={onCancelReply}>
              <Text fontSize={12} color={colors.primary}>Cancel</Text>
            </TouchableOpacity>
          </XStack>
        )}
        <View style={{ marginHorizontal: 10, marginTop: 10, marginBottom: isFocused ? 10 : 20 }}>
          <XStack
            padding="$1"
            gap="$2"
            alignItems="center"
            backgroundColor="#FAF9FA"
            borderWidth={1}
            borderColor="#EEEBEF"
            paddingHorizontal={14}
            borderRadius={8}
            minHeight={43}
          >
            <TextInput
              ref={ref}
              multiline
              placeholder={replyName ? `Reply to ${replyName}...` : "Join the conversation..."}
              placeholderTextColor="#836F8B"
              value={value}
              onChangeText={onChangeText}
              onFocus={onFocus}
              onBlur={onBlur}
              maxLength={500}
              blurOnSubmit={false}
              returnKeyType="send"
              style={{ flex: 1, fontFamily: "$body" }}
            />
            {/*
              Plain RN Pressable: RNGH gestures do not receive touches inside a
              react-native Modal on Android (the modal lives in its own window
              and has no GestureHandlerRootView). The first-tap-dismisses-IME
              problem was the host FlatList eating the tap; with
              keyboardShouldPersistTaps="always" on it, this Pressable receives
              the tap and the keyboard stays up.
            */}
            <Pressable
              onPress={onSend}
              disabled={disabled}
              style={{ padding: 8 }}
              hitSlop={12}
            >
              <Image
                source={require("@/assets/images/sendIcon.png")}
                width={30}
                height={30}
                opacity={disabled ? 0.5 : 1}
              />
            </Pressable>
          </XStack>
        </View>
      </View>
    );
  }),
);

export default CommentInputBar;
