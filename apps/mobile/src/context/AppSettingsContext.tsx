import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";
import type { SellerProfile } from "../types";

const STORAGE_KEYS = {
  apiBaseUrl: "@dealforge/api_base_url",
  sellerProfile: "@dealforge/seller_profile",
};

function getDefaultApiBaseUrl(): string {
  if (Platform.OS === "web") {
    return "http://localhost:3001";
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:3001`;
    }
  }
  return "http://localhost:3001";
}

export const DEFAULT_SELLER_PROFILE: SellerProfile = {
  name: "林总",
  city: "深圳",
  company: "星途跨境科技",
  category: "亚马逊美亚家居小家电",
  monthlyVolume: "核心链接月销3000+台",
};

interface ToastState {
  message: string;
  tone: "success" | "warning" | "error" | "info";
}

interface AppSettingsValue {
  apiBaseUrl: string;
  sellerProfile: SellerProfile;
  loaded: boolean;
  setApiBaseUrl: (url: string) => Promise<void>;
  setSellerProfile: (profile: SellerProfile) => Promise<void>;
  showToast: (message: string, tone?: ToastState["tone"]) => void;
}

const AppSettingsContext = createContext<AppSettingsValue | null>(null);

export function AppSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [apiBaseUrl, setApiBaseUrlState] = useState<string>(
    getDefaultApiBaseUrl()
  );
  const [sellerProfile, setSellerProfileState] = useState<SellerProfile>(
    DEFAULT_SELLER_PROFILE
  );
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [savedUrl, savedProfile] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.apiBaseUrl),
          AsyncStorage.getItem(STORAGE_KEYS.sellerProfile),
        ]);
        if (savedUrl && savedUrl.trim()) {
          setApiBaseUrlState(savedUrl.trim().replace(/\/+$/, ""));
        }
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile) as Partial<SellerProfile>;
          setSellerProfileState({ ...DEFAULT_SELLER_PROFILE, ...parsed });
        }
      } catch {
        // Use defaults if storage is unavailable
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const setApiBaseUrl = useCallback(async (url: string) => {
    const cleaned = url.trim().replace(/\/+$/, "") || getDefaultApiBaseUrl();
    setApiBaseUrlState(cleaned);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.apiBaseUrl, cleaned);
    } catch {
      // ignore
    }
  }, []);

  const setSellerProfile = useCallback(async (profile: SellerProfile) => {
    setSellerProfileState(profile);
    try {
      await AsyncStorage.setItem(
        STORAGE_KEYS.sellerProfile,
        JSON.stringify(profile)
      );
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastState["tone"] = "success") => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
      setToast({ message, tone });
      toastTimer.current = setTimeout(() => {
        setToast(null);
      }, 2400);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const toastColor =
    toast?.tone === "error"
      ? theme.colors.danger
      : toast?.tone === "warning"
        ? theme.colors.gold
        : toast?.tone === "info"
          ? theme.colors.info
          : theme.colors.primary;

  return (
    <AppSettingsContext.Provider
      value={{
        apiBaseUrl,
        sellerProfile,
        loaded,
        setApiBaseUrl,
        setSellerProfile,
        showToast,
      }}
    >
      {children}
      {toast ? (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View style={[styles.toastBox, { borderColor: toastColor }]}>
            <View style={[styles.toastDot, { backgroundColor: toastColor }]} />
            <Text style={styles.toastText}>{toast.message}</Text>
          </View>
        </View>
      ) : null}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error("useAppSettings must be used inside AppSettingsProvider");
  }
  return ctx;
}

const styles = StyleSheet.create({
  toastWrap: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 24,
    left: 20,
    right: 20,
    alignItems: "center",
    zIndex: 9999,
  },
  toastBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#222222",
    borderWidth: 1,
    borderRadius: theme.radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: "100%",
  },
  toastDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  toastText: {
    color: theme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
});
