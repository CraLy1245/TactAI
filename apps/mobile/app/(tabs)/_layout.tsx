import { Tabs } from "expo-router";
import React from "react";
import { CustomTabBar } from "../../src/components/CustomTabBar";
import { useAppTheme } from "../../src/theme";

export default function TabLayout() {
  const theme = useAppTheme();
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: {
          backgroundColor: theme.colors.bg,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "实战大厅" }} />
      <Tabs.Screen name="chats" options={{ title: "模拟聊天" }} />
      <Tabs.Screen name="reports" options={{ title: "战绩复盘" }} />
      <Tabs.Screen name="playbook" options={{ title: "话术设置" }} />
    </Tabs>
  );
}
