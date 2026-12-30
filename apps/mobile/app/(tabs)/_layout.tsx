import { Tabs } from "expo-router";
import {
  BarChart3,
  BookOpen,
  MessageSquare,
  Swords,
} from "lucide-react-native";
import React from "react";
import { theme } from "../../src/theme";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: theme.colors.chrome,
          borderBottomColor: theme.colors.border,
          borderBottomWidth: 0.5,
        },
        headerTintColor: theme.colors.textPrimary,
        headerTitleStyle: {
          fontWeight: "700",
          fontSize: 17,
        },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.colors.chrome,
          borderTopColor: theme.colors.border,
          borderTopWidth: 0.5,
          height: 60,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        sceneStyle: {
          backgroundColor: theme.colors.bg,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "实战大厅",
          tabBarLabel: "实战大厅",
          tabBarIcon: ({ color, size }) => <Swords color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: "模拟聊天",
          tabBarLabel: "模拟聊天",
          tabBarIcon: ({ color, size }) => (
            <MessageSquare color={color} size={size - 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: "战绩复盘",
          tabBarLabel: "战绩复盘",
          tabBarIcon: ({ color, size }) => (
            <BarChart3 color={color} size={size - 2} />
          ),
        }}
      />
      <Tabs.Screen
        name="playbook"
        options={{
          title: "话术与设置",
          tabBarLabel: "话术设置",
          tabBarIcon: ({ color, size }) => (
            <BookOpen color={color} size={size - 2} />
          ),
        }}
      />
    </Tabs>
  );
}
