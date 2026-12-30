import { Link, Stack } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "../src/theme";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "页面未找到" }} />
      <View style={styles.container}>
        <Text style={styles.title}>该页面不存在</Text>
        <Link href="/(tabs)" style={styles.link}>
          返回实战大厅
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.bg,
    gap: 12,
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  link: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: "600",
  },
});
