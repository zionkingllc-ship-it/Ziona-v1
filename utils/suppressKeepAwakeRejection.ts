/**
 * expo-video / expo-keep-awake can reject with "Unable to activate keep awake"
 * on environments where the native KeepAwakeManager is unavailable (e.g. Expo Go
 * or certain Android builds). The rejection is benign — playback still works —
 * but it surfaces as an uncaught (in promise) error.
 *
 * This installs a rejection-tracking filter that swallows ONLY keep-awake
 * activation/deactivation failures and forwards every other rejection to React
 * Native's default handler unchanged.
 */

let installed = false;

function messageOf(rejection: any): string {
  if (!rejection) return "";
  if (typeof rejection === "string") return rejection;
  if (rejection.message) return String(rejection.message);
  try {
    return JSON.stringify(rejection);
  } catch {
    return String(rejection);
  }
}

export function installKeepAwakeRejectionFilter(): void {
  if (installed) return;
  installed = true;

  // 1) React Native's `promise` polyfill rejection tracker (the "id: N" path).
  try {
    const tracking = require("promise/setimmediate/rejection-tracking");
    let defaultOptions: any;
    try {
      defaultOptions = require("react-native/Libraries/promiseRejectionTrackingOptions")
        .default;
    } catch {
      defaultOptions = undefined;
    }

    tracking.enable({
      allRejections: true,
      onUnhandled: (id: any, rejection?: any) => {
        if (/keep\s*awake/i.test(messageOf(rejection))) return; // benign
        if (defaultOptions?.onUnhandled) defaultOptions.onUnhandled(id, rejection);
      },
      onHandled: (id: any) => {
        if (defaultOptions?.onHandled) defaultOptions.onHandled(id);
      },
    });
  } catch {
    // Promise tracking unavailable — nothing to do.
  }

  // 2) EventTarget-style `unhandledrejection` (Hermes / other runtimes).
  try {
    const g: any = globalThis as any;
    if (typeof g?.addEventListener === "function") {
      g.addEventListener("unhandledrejection", (event: any) => {
        const reason = event?.reason;
        if (/keep\s*awake/i.test(messageOf(reason))) {
          event?.preventDefault?.();
        }
      });
    }
  } catch {
    // No EventTarget support — ignore.
  }
}