import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppSettingsProvider } from "../src/context/AppSettingsContext";
import { useAppTheme } from "../src/theme";

function RootNavigator() {
  const theme = useAppTheme();
  return (
    <>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.chrome },
          headerTintColor: theme.colors.textPrimary,
          headerTitleStyle: { fontWeight: "700", fontSize: 16 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: theme.colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="chat/[id]"
          options={{ headerShown: false, animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="report/[sessionId]"
          options={{
            title: "战后深度复盘",
            headerBackTitle: "返回",
          }}
        />
        <Stack.Screen
          name="screenshot-import"
          options={{
            title: "微信截图实战导入",
            headerBackTitle: "大厅",
          }}
        />
        <Stack.Screen
          name="scenario-builder"
          options={{
            title: "对话定制场景",
            headerBackTitle: "大厅",
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppSettingsProvider>
        <RootNavigator />
      </AppSettingsProvider>
    </SafeAreaProvider>
  );
}
