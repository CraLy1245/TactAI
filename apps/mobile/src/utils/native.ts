import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

export async function triggerHaptic(
  type: "light" | "warning" | "success" = "light"
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (type === "warning") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (type === "success") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic failures on simulators/unsupported devices
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      navigator.clipboard?.writeText
    ) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export interface PickedScreenshot {
  uri: string;
  base64: string;
  mimeType: string;
}

export async function pickWeChatScreenshots(
  maxCount = 5
): Promise<PickedScreenshot[]> {
  if (Platform.OS !== "web") {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error("请在系统设置中允许访问相册以选择微信截图");
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: maxCount,
    base64: true,
    quality: 0.72,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  const picked: PickedScreenshot[] = [];
  for (const asset of result.assets.slice(0, maxCount)) {
    let base64 = asset.base64 || "";
    let mimeType = asset.mimeType || "image/jpeg";

    // On web, asset.base64 may occasionally be absent for blob URIs; handle data URI cleanly
    if (!base64 && asset.uri.startsWith("data:")) {
      const commaIdx = asset.uri.indexOf(",");
      if (commaIdx > 0) {
        const header = asset.uri.slice(5, commaIdx);
        mimeType = header.split(";")[0] || mimeType;
        base64 = asset.uri.slice(commaIdx + 1);
      }
    }

    if (base64) {
      picked.push({
        uri: asset.uri,
        base64,
        mimeType,
      });
    }
  }

  return picked;
}

export function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const isToday =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();

    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    if (isToday) return `${hh}:${mm}`;
    return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
  } catch {
    return "";
  }
}
