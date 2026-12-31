import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Appearance,
  Platform,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sanitizeAIConfig, setActiveAIConfig } from "../engine/aiEngine";
import { localStore } from "../engine/localStore";
import {
  sanitizeNetworkProxy,
  setActiveNetworkProxy,
} from "../engine/nativeHttp";
import {
  DARK_THEME,
  LIGHT_THEME,
  ThemeContext,
  type AppTheme,
  type ThemeModePreference,
} from "../theme";
import {
  DEFAULT_AI_CONFIG,
  DEFAULT_NETWORK_PROXY,
  type AIConfig,
  type LocalStorageCounts,
  type NetworkProxySettings,
  type SellerProfile,
} from "../types";

const STORAGE_KEYS = {
  aiConfig: "@tactai/ai_config",
  networkProxy: "@tactai/network_proxy",
  sellerProfile: "@tactai/seller_profile",
  themeMode: "@tactai/theme_mode",
};

const LEGACY_STORAGE_KEYS = {
  aiConfig: "@dealforge/ai_config",
  networkProxy: "@dealforge/network_proxy",
  sellerProfile: "@dealforge/seller_profile",
};

export const DEFAULT_SELLER_PROFILE: SellerProfile = {
  name: "林总",
  city: "深圳",
  company: "星途跨境科技",
  category: "亚马逊美亚家居小家电",
  monthlyVolume: "核心链接月销3000多台",
};

const EMPTY_COUNTS: LocalStorageCounts = {
  scenarios: 0,
  sessions: 0,
  activeSessions: 0,
  reports: 0,
  playbook: 0,
};

interface ToastState {
  message: string;
  tone: "success" | "warning" | "error" | "info";
}

interface AppSettingsValue {
  aiConfig: AIConfig;
  networkProxy: NetworkProxySettings;
  sellerProfile: SellerProfile;
  themePreference: ThemeModePreference;
  resolvedThemeMode: "light" | "dark";
  storageStats: LocalStorageCounts;
  loaded: boolean;
  setAIConfig: (cfg: AIConfig) => Promise<void>;
  setNetworkProxy: (proxy: NetworkProxySettings) => Promise<void>;
  setSellerProfile: (profile: SellerProfile) => Promise<void>;
  setThemePreference: (pref: ThemeModePreference) => Promise<void>;
  refreshStorageStats: () => Promise<void>;
  showToast: (message: string, tone?: ToastState["tone"]) => void;
}

const AppSettingsContext = createContext<AppSettingsValue | null>(null);

async function readWithLegacy(
  key: string,
  legacyKey: string
): Promise<string | null> {
  const val = await AsyncStorage.getItem(key);
  if (val) return val;
  const legacy = await AsyncStorage.getItem(legacyKey);
  if (legacy) {
    AsyncStorage.setItem(key, legacy).catch(() => {});
    return legacy;
  }
  return null;
}

export function AppSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const [aiConfig, setAIConfigState] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [networkProxy, setNetworkProxyState] = useState<NetworkProxySettings>(
    DEFAULT_NETWORK_PROXY
  );
  const [sellerProfile, setSellerProfileState] = useState<SellerProfile>(
    DEFAULT_SELLER_PROFILE
  );
  const [themePreference, setThemePreferenceState] =
    useState<ThemeModePreference>("system");
  const [storageStats, setStorageStats] =
    useState<LocalStorageCounts>(EMPTY_COUNTS);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedDark =
    themePreference === "dark"
      ? true
      : themePreference === "light"
        ? false
        : (systemScheme ?? Appearance.getColorScheme()) === "dark";
  const activeTheme = resolvedDark ? DARK_THEME : LIGHT_THEME;
  const styles = useMemo(() => createStyles(activeTheme), [activeTheme]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.style.colorScheme = activeTheme.mode;
    document.body.style.backgroundColor = activeTheme.colors.bg;
  }, [activeTheme]);

  const refreshStorageStats = useCallback(async () => {
    try {
      const counts = await localStore.getCounts();
      setStorageStats(counts);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [savedAi, savedProxy, savedProfile, savedTheme, counts] =
          await Promise.all([
            readWithLegacy(STORAGE_KEYS.aiConfig, LEGACY_STORAGE_KEYS.aiConfig),
            readWithLegacy(
              STORAGE_KEYS.networkProxy,
              LEGACY_STORAGE_KEYS.networkProxy
            ),
            readWithLegacy(
              STORAGE_KEYS.sellerProfile,
              LEGACY_STORAGE_KEYS.sellerProfile
            ),
            AsyncStorage.getItem(STORAGE_KEYS.themeMode),
            localStore.getCounts(),
          ]);
        if (savedAi) {
          const parsed = sanitizeAIConfig(JSON.parse(savedAi));
          setAIConfigState(parsed);
          setActiveAIConfig(parsed);
        } else {
          setActiveAIConfig(DEFAULT_AI_CONFIG);
        }
        if (savedProxy) {
          const parsed = sanitizeNetworkProxy(JSON.parse(savedProxy));
          setNetworkProxyState(parsed);
          setActiveNetworkProxy(parsed);
        } else {
          setActiveNetworkProxy(DEFAULT_NETWORK_PROXY);
        }
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile) as Partial<SellerProfile>;
          setSellerProfileState({ ...DEFAULT_SELLER_PROFILE, ...parsed });
        }
        if (
          savedTheme === "system" ||
          savedTheme === "light" ||
          savedTheme === "dark"
        ) {
          setThemePreferenceState(savedTheme);
        }
        setStorageStats(counts);
      } catch {
        setActiveAIConfig(DEFAULT_AI_CONFIG);
        setActiveNetworkProxy(DEFAULT_NETWORK_PROXY);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const setAIConfig = useCallback(async (cfg: AIConfig) => {
    const clean = sanitizeAIConfig(cfg);
    setAIConfigState(clean);
    setActiveAIConfig(clean);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(clean));
    } catch {
      // ignore
    }
  }, []);

  const setNetworkProxy = useCallback(async (proxy: NetworkProxySettings) => {
    const clean = sanitizeNetworkProxy(proxy);
    setNetworkProxyState(clean);
    setActiveNetworkProxy(clean);
    try {
      await AsyncStorage.setItem(
        STORAGE_KEYS.networkProxy,
        JSON.stringify(clean)
      );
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

  const setThemePreference = useCallback(async (pref: ThemeModePreference) => {
    setThemePreferenceState(pref);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.themeMode, pref);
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
      ? activeTheme.colors.danger
      : toast?.tone === "warning"
        ? activeTheme.colors.gold
        : toast?.tone === "info"
          ? activeTheme.colors.info
          : activeTheme.colors.primary;

  return (
    <ThemeContext.Provider value={activeTheme}>
      <AppSettingsContext.Provider
        value={{
          aiConfig,
          networkProxy,
          sellerProfile,
          themePreference,
          resolvedThemeMode: activeTheme.mode,
          storageStats,
          loaded,
          setAIConfig,
          setNetworkProxy,
          setSellerProfile,
          setThemePreference,
          refreshStorageStats,
          showToast,
        }}
      >
        {children}
        {toast ? (
          <View
            pointerEvents="none"
            style={[styles.toastWrap, { top: Math.max(insets.top, 12) + 8 }]}
          >
            <View style={[styles.toastBox, { borderColor: toastColor }]}>
              <View style={[styles.toastDot, { backgroundColor: toastColor }]} />
              <Text style={styles.toastText}>{toast.message}</Text>
            </View>
          </View>
        ) : null}
      </AppSettingsContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useAppSettings(): AppSettingsValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error("useAppSettings must be used inside AppSettingsProvider");
  }
  return ctx;
}

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    toastWrap: {
      position: "absolute",
      left: 20,
      right: 20,
      alignItems: "center",
      zIndex: 9999,
    },
    toastBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: theme.colors.toastBg,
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
